import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as R from '@veyra-lang/engine/render'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { library } from '../web/wheel/kit.mjs'
import { mouse } from '../web/wheel/mouse.mjs'
import { cheeseGeometry } from '../web/wheel/cheese.mjs'
import { carveRind } from '../web/wheel/relief.mjs'
import { pawGeometry } from '../web/wheel/loft.mjs'
import { habitat } from '../web/wheel/habitat.mjs'
import { rehearsals, perform } from '../tools/wheel-routes.mjs'

const code = compileWheel()
const world = () => {
  const vm = machine(code)
  vm.start(1)
  return vm
}
const near = (x, y, tol = 1e-4) => assert.ok(Math.abs(x - y) < tol, 'Expected ' + y + ', saw ' + x)
function geometry(g) {
  assert.ok(g instanceof R.Geometry)
  const { position, normal } = g.attributes
  assert.ok(position.count > 0)
  assert.equal(normal.count, position.count)
  for (const attr of Object.values(g.attributes)) {
    assert.equal(attr.count, position.count)
    if (!attr.array.every(Number.isFinite)) assert.fail('Mesh data must be finite')
  }
  if (g.index) {
    const ids = g.index.array
    assert.equal(ids.length % 3, 0)
    if (!ids.every(n => n < position.count)) assert.fail('An index points beyond the vertex buffer')
    return ids.length / 3
  }
  return Math.min(g.drawRange.count, position.count) / 3
}
test('all four rounds have continuous shoulders, carved faces and the same rolling contact', () => {
  const vm = world()
  const fingerprints = []
  for (let id = 0; id < 4; id++) {
    const round = cheeseGeometry(vm, id)
    assert.ok(geometry(round) > 40000)
    const p = round.attributes.position.array
    const c = round.attributes.color.array
    const width = vm.e.rindWidth(),
      height = p.length / (3 * width)
    let pits = 0,
      ink = 0,
      min = Infinity,
      max = 0
    for (let i = 0; i < p.length; i += 3) {
      const x = Math.abs(p[i]),
        r = Math.hypot(p[i + 1], p[i + 2])
      if (x < 0.097 && r < 0.312) pits++
      if (x < 0.026) {
        min = Math.min(min, r)
        max = Math.max(max, r)
      }
      ink += c[i] * 0.31 + c[i + 1] * 0.47 + c[i + 2] * 0.73
    }
    for (let j = 0; j < height; j++)
      for (let k = 0; k < 3; k++) {
        const a = 3 * j * width + k,
          b = a + 3 * (width - 1)
        near(p[a], p[b], 1e-5)
      }
    assert.ok(pits > 180)
    near(min, vm.s.wheelRadius, 0.003)
    near(max, vm.s.wheelRadius, 0.003)
    fingerprints.push(Math.round(ink))
    const carving = carveRind(vm, id)
    if (id === 0) assert.equal(carving, null)
    else {
      assert.ok(geometry(carving) > 600)
      carving.dispose()
    }
    round.dispose()
  }
  assert.equal(new Set(fingerprints).size, 4)
})
test('both hands and feet are single closed solids at full and reduced detail', () => {
  const vm = world()
  for (const hand of [false, true])
    for (const fast of [false, true]) {
      const mesh = pawGeometry(vm, hand, fast)
      assert.ok(geometry(mesh) > 400)
      const edgeCounts = new Map(),
        edges = mesh.index.array
      for (let i = 0; i < edges.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const a = edges[i + k],
            b = edges[i + ((k + 1) % 3)]
          const key = Math.min(a, b) * 65536 + Math.max(a, b)
          edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1)
        }
      assert.ok([...edgeCounts.values()].every(count => count === 2))
      mesh.dispose()
    }
})
test('the exporter sees the entire live rig across skins, blinking and three quality tiers', () => {
  const vm = world(),
    kit = library(),
    scene = new R.Scene()
  const rig = mouse(scene, kit, vm)
  const assets = new Set()
  for (let i = 0; i < 4; i++) {
    vm.e.idle(0.72)
    rig.style(i, i)
    const tallies = []
    for (const pressure of [0, 1, 2]) {
      rig.draw(0.72, pressure, 3.8)
      rig.root.updateWorldMatrix(true, true)
      let count = 0
      rig.root.traverse(node => {
        if (!node.geometry || !node.visible) return
        const mesh = node.geometry
        if (!assets.has(mesh)) {
          geometry(mesh)
          assets.add(mesh)
        }
        count += mesh.index
          ? mesh.index.count / 3
          : Math.min(mesh.drawRange.count, mesh.attributes.position.count) / 3
      })
      tallies.push(count)
      assert.equal(vm.s.coatStyle, i)
      const eyes = []
      rig.actor.traverse(node => {
        if (/eye[LR]/.test(node.name)) eyes.push(node)
      })
      assert.equal(eyes.length, 2)
      const point = eyes[0].position.clone()
      const blink = (0.878 - 0.211) / 0.316
      vm.e.idle(blink)
      rig.draw(blink, pressure, 3.8)
      assert.ok(eyes[0].scale.y < 0.075)
      assert.ok(eyes[0].position.distanceTo(point) < 0.008)
      vm.e.idle(0.72)
      rig.draw(0.72, pressure, 3.8)
      near(eyes[0].scale.y, 1)
    }
    assert.ok(tallies[0] > tallies[1] && tallies[1] > tallies[2])
  }
  assert.throws(() => rig.style(4, 0), RangeError)
  assert.throws(() => rig.style(0, 4), RangeError)
  rig.dispose()
  kit.dispose()
  assert.equal(scene.children.length, 0)
})
test('the tail frame remains orthonormal, tapered and clear of the rolling path', () => {
  const vm = world()
  const route = rehearsals(vm)[3]
  let samples = 0
  perform(vm, route, ({ s, e, a }) => {
    if (s.clock % 19) return
    e.smoothTail()
    const b = a.spline
    let r = 1
    for (let i = 0; i < b.radius.length; i++) {
      assert.ok(b.radius[i] > 0 && b.radius[i] <= r)
      r = b.radius[i]
      near(Math.hypot(b.ux[i], b.uy[i], b.uz[i]), 1, 0.001)
      near(Math.hypot(b.vx[i], b.vy[i], b.vz[i]), 1, 0.001)
      near(b.ux[i] * b.vx[i] + b.uy[i] * b.vy[i] + b.uz[i] * b.vz[i], 0, 0.001)
      if (Math.abs(b.x[i]) * s.actorScale < s.halfWidth) {
        assert.ok(Math.hypot(b.y[i], b.z[i]) * s.actorScale >= s.wheelRadius - 0.004)
      }
    }
    samples++
  })
  assert.ok(samples > 130)
})
test('camera-relative culling reduces static geometry on every course', () => {
  const vm = world(),
    kit = library()
  for (let level = 1; level <= 4; level++) {
    vm.start(level)
    const scene = new R.Scene()
    const room = habitat(scene, kit, vm)
    const camera = new R.Perspective(48, 1.67, 0.05, 182)
    camera.position.set(vm.s.cameraX, vm.s.cameraY, -vm.s.cameraS)
    camera.lookAt(vm.s.cameraAimX, vm.s.cameraAimY, -vm.s.cameraAimS)
    camera.updateMatrixWorld()
    let first = Infinity
    for (const pressure of [0, 5]) {
      const q = {
        pressure,
        height: pressure === 0 ? 1024 : 560,
        shadows: pressure === 0 ? 'full' : 'off',
      }
      room.draw(0.36, camera, q)
      let capacity = 0,
        visible = 0
      scene.traverse(node => {
        if (!node.isInstancedMesh) return
        capacity += node.capacity
        visible += node.count
      })
      assert.ok(visible > 30 && visible <= first && visible < capacity * 0.554)
      first = visible
    }
    room.dispose()
    assert.equal(scene.children.length, 0)
  }
  kit.dispose()
})
