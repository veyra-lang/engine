import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as R from '@veyra-lang/engine/render'
import { wheelEffects } from '../web/wheel/wheel-effects.mjs'
import { rounds } from '../web/wheel/skins.mjs'
import { roadway } from '../web/wheel/road.mjs'
import { library } from '../web/wheel/kit.mjs'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'

const source = new WebAssembly.Module(compileWheel())
const near = (x, y, tol = 2e-6) => assert.ok(Math.abs(x - y) < tol, 'Expected ' + y + ', got ' + x)
const effects = rounds.flatMap(recipe => (recipe.effect ? [recipe.effect] : []))

function fixture() {
  const machineState = machine(source)
  machineState.start(1)
  machineState.e.idle(0.72)
  // Vary the presentation snapshot without writing simulation globals.
  const vm = { ...machineState, s: { ...machineState.s } }
  const root = new R.Group(),
    wheel = new R.Group(),
    actor = new R.Group()
  root.add(wheel, actor)
  actor.scale.setScalar(vm.s.actorScale)
  const hardware = wheelEffects(wheel, vm)
  const part = name => {
    const mesh = root.getObjectByName(name)
    assert.ok(mesh, 'Missing fitting ' + name)
    return mesh
  }
  function draw(clock = 0, config = {}, pressure = 0, distance = 4) {
    root.position.set(vm.s.cx, vm.s.cy, -vm.s.cs)
    root.rotation.set(0, Math.PI - vm.s.yaw, vm.s.lean, 'YXZ')
    wheel.rotation.x = vm.s.rolling
    hardware.frame(clock, config)
    hardware.update(actor, pressure, distance)
    root.updateWorldMatrix(true, true)
  }
  function close() {
    hardware.dispose()
    assert.equal(wheel.children.length, 0)
    assert.equal(actor.children.length, 0)
    assert.equal(root.children.length, 2)
  }
  return { vm, hardware, root, wheel, actor, draw, part, close }
}

function complexity(root) {
  let submissions = 0,
    triangles = 0,
    bytes = 0
  root.traverseVisible(node => {
    if (!node.geometry) return
    submissions++
    assert.ok(node.matrixWorld.elements.every(Number.isFinite))
    const { attributes, index } = node.geometry
    assert.ok(index.array.every(i => i < attributes.position.count))
    triangles += (index.array.length / 3) * (node.count ?? 1)
    bytes += index.array.byteLength
    for (const a of [...Object.values(attributes), node.instanceColor, node.instanceMatrix]) {
      if (!a) continue
      assert.ok(a.array.every(Number.isFinite))
      bytes += a.array.byteLength
    }
  })
  return { submissions, triangles, bytes }
}

test('each fitting is a single assembly with bounded high and fast geometry', () => {
  const { hardware, root, draw, close } = fixture()
  assert.equal(new Set(effects).size, effects.length)
  assert.ok(effects.includes('festoon') && effects.includes('garland'))
  for (const key of effects) {
    hardware.style(key)
    draw(0.8)
    const high = complexity(root)
    assert.ok(high.submissions > 0 && high.submissions <= 4, key)
    assert.ok(high.triangles < 12000, key + ' high ' + high.triangles)
    assert.ok(high.bytes < 680000, key + ' high ' + high.bytes)
    draw(0.82, {}, 5)
    const low = complexity(root)
    assert.ok(low.submissions <= high.submissions)
    assert.ok(low.triangles < high.triangles, key)
    assert.ok(low.triangles < 4800, key + ' low ' + low.triangles)
    assert.ok(low.bytes < high.bytes, key)
  }
  assert.throws(() => hardware.style('unknown'), RangeError)
  close()
})

test('the wire stays on its bolts and bulb sockets through acceleration and reversal', () => {
  const { vm, hardware, part, draw, close } = fixture()
  for (const key of ['festoon', 'garland'])
    for (const fast of [false, true]) {
      hardware.style(key)
      const lantern = key === 'festoon',
        perFace = lantern ? 6 : 8
      const steps = fast ? 4 : 8,
        sides = fast ? 4 : 6
      function centre(positions, segment, t) {
        const p = new R.Vec3(),
          offset = (segment * (steps + 1) + t) * sides
        for (let j = offset; j < offset + sides; j++)
          p.add(new R.Vec3().fromArray(positions, j * 3))
        return p.multiplyScalar(1 / sides)
      }
      let first
      for (let k = 0; k < 37; k++) {
        vm.s.spin = k < 14 ? 0.1 * k : k < 29 ? 7 : -6
        vm.s.rolling = k * 0.063
        draw(k / 60, {}, fast ? 5 : 0)
        const cord = part('Copper lamp cord')
        const bulbs = part(lantern ? 'Folded garden lanterns' : 'Mint glass bulbs')
        const pos = cord.geometry.attributes.position.array
        if (!k) first = pos.slice()
        for (let i = 0; i < 2 * perFace; i++) {
          const next = i % perFace === perFace - 1 ? i + 1 - perFace : i + 1
          const base = centre(pos, i, 0),
            end = centre(pos, i, steps)
          near(end.distanceTo(centre(pos, next, 0)), 0)
          near(Math.abs(base.x), vm.s.halfWidth + 0.045)
          const socket = new R.Vec3(0, lantern ? 0.083 : 0.063, 0)
          socket.applyMatrix4(bulbs.getMatrixAt(i, new R.Mat4()))
          near(socket.distanceTo(centre(pos, i, steps / 2)), 0)
          assert.ok(Math.hypot(socket.y, socket.z) < vm.s.wheelRadius)
        }
      }
      assert.notDeepEqual(first, part('Copper lamp cord').geometry.attributes.position.array)
    }
  close()
})

test('light follows world translation and the loaded side retracts before landing', () => {
  const { vm, hardware, draw, part, close } = fixture()
  hardware.style('garland')
  draw(0)
  const { centres, colours } = hardware.pools
  const centre = centres.slice()
  assert.ok(colours[3] > 0 && colours[7] > 0)
  assert.ok(centres[1] < vm.s.cy && centres[5] < vm.s.cy)
  vm.s.cx += 3
  vm.s.cy += 1
  vm.s.cs += 7
  draw(0)
  for (const k of [0, 4]) {
    near(centres[k] - centre[k], 3)
    near(centres[k + 1] - centre[k + 1], 1)
    near(centres[k + 2] - centre[k + 2], -7)
  }
  for (const sign of [-1, 1]) {
    vm.s.lean = sign * 1.52
    draw(0.12)
    const root = part('Moonwheel · garland')
    assert.ok(root.scale.x < 0.9)
    assert.ok(root.position.x * sign > 0)
  }
  hardware.style(null)
  draw(0.22)
  assert.ok(centres.every(v => v === 0) && colours.every(v => v === 0))
  assert.equal(hardware.edge.value.length(), 0)
  close()
})

test('a frame gap or a restarted run resets the cord to the same pose as a fresh wheel', () => {
  const { hardware, draw, part, vm, close } = fixture()
  hardware.style('garland')
  const positions = () => part('Copper lamp cord').geometry.attributes.position.array.slice()
  draw(0)
  vm.s.spin = 12
  vm.s.rolling = 1.26
  draw(0.035)
  const lag = positions()
  draw(1)
  const settled = positions()
  assert.notDeepEqual(lag, settled)
  vm.s.spin = 0
  draw(0.88)
  assert.notDeepEqual(positions(), settled)
  vm.s.spin = 12
  vm.runId++
  draw(1)
  assert.deepEqual(positions(), settled)
  hardware.style(null)
  hardware.style('garland')
  draw(1)
  assert.deepEqual(positions(), settled)
  close()
})

test('the steam piston stays on its slide with a rigid connecting rod', () => {
  const { hardware, vm, part, draw, close } = fixture()
  hardware.style('crank')
  let min = Infinity,
    max = -Infinity
  for (let i = 0; i < 32; i++) {
    vm.s.rolling = (i * Math.PI) / 16
    draw(i / 60)
    const head = part('Polished crosshead').getWorldPosition()
    const crank = part('Connecting rod')
    const end = new R.Vec3(0, 0.379, 0).applyMatrix4(crank.matrixWorld)
    near(head.y, vm.s.cy)
    near(head.distanceTo(end), 0)
    min = Math.min(min, head.z)
    max = Math.max(max, head.z)
  }
  near(max - min, 0.286)
  close()
})

test('axle parts stow under the paws on either side and emerge on recovery', () => {
  const { hardware, draw, part, vm, close } = fixture()
  const options = { gadget: 'flywheel', active: true }
  hardware.style('garland')
  for (const sign of [-1, 1]) {
    vm.s.lean = sign * 0.91
    vm.s.sideStep = 0
    draw(0.08, options)
    for (const key of ['Moonwheel · garland', 'Mimo · flywheel']) {
      const mount = part(key)
      const cheek = mount.scale.x * vm.s.halfWidth + mount.position.x * sign
      assert.ok(cheek <= vm.s.halfWidth + 1e-6, 'Raised attachment pulled free from the cheese')
    }
    vm.s.lean = sign * 1.548
    vm.s.sideStep = 1
    draw(0.1, options)
    assert.equal(part('Moonwheel · garland').visible, false)
    assert.equal(part('Mimo · flywheel').visible, false)
    assert.ok(hardware.pools.colours.every(v => v === 0))
    vm.s.lean = 0
    vm.s.sideStep = 0
    draw(0.2, options)
    assert.equal(part('Moonwheel · garland').visible, true)
    assert.equal(part('Mimo · flywheel').visible, true)
    assert.ok(hardware.pools.colours[3] > 0)
  }
  hardware.style(null)
  vm.s.sideStep = 1
  draw(0.24, options)
  assert.ok(hardware.edge.value.z > 0)
  draw(0.26)
  near(hardware.edge.value.length(), 0)
  close()
})

test('the speedometer reacts to spin in either direction', () => {
  const { vm, hardware, draw, part, close } = fixture()
  hardware.style('dial')
  draw()
  const needle = part('Speed needle')
  const rest = needle.rotation.x
  vm.s.spin = 8
  draw(0.1)
  const speed = needle.rotation.x
  assert.ok(speed > rest)
  vm.s.spin = -8
  draw(0.2)
  near(needle.rotation.x, speed)
  close()
})

test('opening moves the umbrella ribs, magnetic yoke and flywheel mounts', () => {
  const { vm, draw, part, close } = fixture()
  const before = { ...vm.s }
  for (const [gadget, read] of [
    ['parasol', () => part('Ten folded paper panels').scale.x],
    ['magnet', () => part('Hinged yoke').scale.z],
    ['flywheel', () => part('Levelling rings').instanceMatrix.array[28]],
  ]) {
    draw(0, { gadget })
    const start = read()
    draw(0.045, { gadget, active: true, charge: 1 })
    const moving = read()
    draw(0.171, { gadget, active: true, charge: 0.8 })
    const up = read()
    assert.ok(start < moving && moving < up, gadget)
    draw(0.18, { gadget, active: false, reducedMotion: true })
    near(read(), start)
    draw(0.23, { gadget, active: true, reducedMotion: true })
    assert.ok(read() > up)
    vm.runId++
    draw(0.23, { gadget })
    near(read(), start)
  }
  assert.deepEqual(vm.s, before)
  close()
})

test('reduced motion stops optional sway, glow variation and spinning when stationary', () => {
  const { hardware, draw, root, close } = fixture()
  const snapshot = () => {
    const result = []
    root.traverse(node => {
      result.push(...node.matrixWorld.elements)
      if (node.instanceMatrix) result.push(...node.instanceMatrix.array)
      if (node.name === 'Copper lamp cord') result.push(...node.geometry.attributes.position.array)
      const glow = node.material?.uniforms?.lampPower
      if (glow) result.push(glow.value)
    })
    result.push(...hardware.pools.centres, ...hardware.pools.colours)
    return result
  }
  let index = 0
  for (const key of effects) {
    hardware.style(key)
    const gadget = ['magnet', 'flywheel', 'parasol'][index++ % 3]
    const options = { gadget, active: true, reducedMotion: true, charge: 0.62 }
    draw(0.221, options)
    const frozen = snapshot()
    draw(4.44, options)
    assert.deepEqual(snapshot(), frozen, key)
  }
  close()
})

test('changing fittings releases instance streams, geometry and paint without charging the next skin', () => {
  const { hardware, root, draw, close } = fixture()
  const items = new Set()
  const watch = () => {
    root.traverse(node => {
      for (const value of [node.geometry, node.material, node.instanceMatrix, node.instanceColor]) {
        if (value && !items.has(value)) {
          items.add(value)
          value.listen(() => items.delete(value))
        }
      }
    })
  }
  for (const gadget of ['magnet', 'parasol', 'flywheel']) {
    hardware.style('festoon')
    draw(0, { gadget, active: true })
    watch()
    const high = complexity(root)
    assert.ok(high.submissions <= 9)
    draw(0.1, { gadget, active: true }, 5)
    assert.equal(items.size, 0)
    const low = complexity(root)
    assert.ok(low.triangles < high.triangles && low.bytes < high.bytes)
    watch()
    draw(0.14, { gadget }, 5)
    assert.ok(items.size > 0)
    hardware.style(null)
    draw(0.16)
    assert.equal(items.size, 0)
    assert.equal(complexity(root).submissions, 0)
  }
  close()
})

test('the first coin follows the live magnet pull while other gadgets leave it on the track', () => {
  const vm = machine(source),
    { s, e, a } = vm
  vm.start(1)
  const scene = new R.Scene(),
    kit = library(vm, { low: true })
  const wheel = new R.Group(),
    actor = new R.Group()
  scene.add(wheel, actor)
  const hardware = wheelEffects(wheel, vm)
  const road = roadway(scene, kit, vm, hardware.pools)
  try {
    let checked = 0
    scene.traverse(node => {
      const u = node.material?.uniforms
      if (!u?.wheelLights) return
      assert.equal(u.wheelLights.value, hardware.pools.centres)
      assert.equal(u.wheelTints.value, hardware.pools.colours)
      checked++
    })
    assert.equal(checked, s.pieces)
    for (const id of [0, 1, 2, 3]) {
      vm.start(1)
      assert.ok(e.equip(id))
      assert.ok(s.moneyCount > 0)
      let count = 0
      for (let tick = 0; tick < 390; tick++) {
        e.advance(1)
        const pull = e.pullCoin(0)
        if (id === 2 && pull === 0) continue
        if (id !== 2) assert.equal(pull, 0)
        road.draw(s.time)
        const marker = scene.getObjectByName('Markers · pipe brass')
        const p = new R.Vec3().setFromMatrixPosition(marker.getMatrixAt(0, new R.Mat4()))
        const lift = a.penny.taken[0] ? (s.prizeAge / 120) * 7 : 0.065 * Math.sin(s.time * 3.4)
        near(p.x, e.moneyX(0) * (1 - pull) + s.cx * pull)
        near(
          p.y,
          (e.moneyY(0) + lift) * (1 - pull) + (s.cy + 0.35) * pull + 1.28 * pull * (1 - pull),
        )
        near(p.z, -a.penny.s[0] * (1 - pull) - s.cs * pull, 5e-6)
        count++
        if (id !== 2 || a.penny.taken[0]) break
      }
      assert.ok(count >= (id === 2 ? 3 : 1), 'Missing coin samples for gadget ' + id)
    }
  } finally {
    road.dispose()
    hardware.dispose()
    kit.dispose()
  }
})
