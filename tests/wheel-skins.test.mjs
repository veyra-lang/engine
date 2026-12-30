import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as R from '@veyra-lang/engine/render'
import { bakers, rounds } from '../web/wheel/skins.mjs'
import { portrait } from '../web/wheel/files.mjs'
import { mouse } from '../web/wheel/mouse.mjs'
import { library } from '../web/wheel/kit.mjs'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'

const program = new WebAssembly.Module(compileWheel())
function setup() {
  const vm = machine(program)
  vm.start(1)
  vm.e.idle(0.72)
  const scene = new R.Scene(),
    kit = library(vm),
    rig = mouse(scene, kit, vm)
  const get = name => {
    const node = rig.root.getObjectByName(name)
    assert.ok(node, 'Missing articulated part ' + name)
    return node
  }
  return {
    vm,
    rig,
    get,
    rind: get('Moonwheel • aged round'),
    trim: get('Moonwheel · raised garnish'),
    dispose() {
      rig.dispose()
      kit.dispose()
      assert.equal(scene.children.length, 0)
    },
  }
}

function inspect(mesh) {
  const { position, normal } = mesh.attributes
  assert.ok(mesh instanceof R.Geometry && position.count > 0)
  for (const a of Object.values(mesh.attributes)) {
    assert.equal(a.count, position.count)
    assert.ok(a.array.every(Number.isFinite))
  }
  const index = mesh.index.array
  assert.equal(index.length % 3, 0)
  assert.ok(index.every(n => n < position.count))
  const p = position.array
  for (let i = 0; i < index.length; i += 3) {
    const ia = index[i] * 3,
      ib = index[i + 1] * 3,
      ic = index[i + 2] * 3
    const ax = p[ib] - p[ia],
      ay = p[ib + 1] - p[ia + 1],
      az = p[ib + 2] - p[ia + 2]
    const bx = p[ic] - p[ia],
      by = p[ic + 1] - p[ia + 1],
      bz = p[ic + 2] - p[ia + 2]
    if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) <= 1e-14)
      assert.fail('Degenerate surface triangle ' + i / 3)
  }
  for (let i = 0; i < normal.count; i++) {
    const n = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
    if (Math.abs(n - 1) > 0.001) assert.fail('Unusable surface normal at vertex ' + i)
  }
}

function fingerprint(mesh) {
  return createHash('sha256').update(mesh.attributes.position.array).digest('hex')
}

test('the first four slots remain stable and all previews are distinct WebP renders', () => {
  assert.deepEqual(
    bakers.slice(0, 4).map(x => x.name),
    ['Ginger', 'Biscuit', 'Truffle', 'Honey'],
  )
  assert.deepEqual(
    rounds.slice(0, 4).map(x => x.name),
    ['Alpine Gold', 'Daisy Wax', 'Rosemary', 'Moonberry'],
  )
  for (const entries of [bakers, rounds]) {
    assert.equal(entries.length, 40)
    assert.equal(new Set(entries.map(x => x.name)).size, entries.length)
    for (const entry of entries) {
      assert.ok(entry.collection && entry.name && entry.description)
      assert.ok([1, 2, 3, 4].includes(entry.tier))
      assert.ok(entry.colors.length >= 3 && entry.colors.every(c => /^#[0-9a-f]{6}$/i.test(c)))
    }
  }
  const portraits = [
    ...bakers.map((_, n) => portrait('baker', n)),
    ...rounds.map((_, n) => portrait('cheese', n)),
  ]
  assert.equal(new Set(portraits).size, portraits.length)
  for (const url of portraits) {
    assert.match(url, /^data:image\/webp;base64,[\w+/=]+$/)
    const image = Buffer.from(url.split(',')[1], 'base64')
    assert.equal(image.toString('ascii', 0, 4), 'RIFF')
    assert.equal(image.toString('ascii', 8, 12), 'WEBP')
    assert.equal(image.readUInt32LE(4), image.length - 8)
  }
})

test('every design has an independent silhouette, a seamless tread and finite detail meshes', () => {
  const { vm, rig, get, rind, trim, dispose } = setup()
  const hats = new Set(),
    wheels = new Set(),
    crests = new Set()
  let ornaments = 0
  try {
    for (let id = 0; id < 40; id++) {
      rig.style(id, id)
      const hat = get(id < 4 ? 'Mimo · hat' + (id || '') : 'Mimo · headpiece')
      const detail = get('Mimo · moving trim')
      for (const pressure of [0, 2]) {
        rig.draw(0.72, pressure, 2)
        assert.ok(hat.visible)
        if (id >= 4) {
          inspect(hat.geometry)
          inspect(get('Mimo · apron rosette').geometry)
          if (detail.visible) inspect(detail.geometry)
        }
        inspect(rind.geometry)
        inspect(trim.geometry)
        if (pressure === 0) {
          hats.add(fingerprint(hat.geometry))
          wheels.add(fingerprint(rind.geometry))
          crests.add(fingerprint(trim.geometry))
          const { position, normal } = rind.geometry.attributes
          const width = vm.e.rindWidth()
          const last = width - 1
          for (let index = 0; index < position.count; index += width) {
            for (const attr of [position, normal])
              for (let coordinate = 0; coordinate < 3; coordinate++)
                assert.ok(
                  Math.abs(
                    attr.getComponent(index, coordinate) -
                      attr.getComponent(index + last, coordinate),
                  ) < 1e-5,
                )
          }
          for (let i = 0; i < position.count; i++) {
            if (Math.abs(position.getX(i)) > vm.s.halfWidth * 0.56) continue
            const r = Math.hypot(position.getY(i), position.getZ(i))
            // Deep holes in the original four cheeses are outside the contact strip.
            if (r > vm.s.wheelRadius * 0.9)
              assert.ok(Math.abs(r - vm.s.wheelRadius) < vm.s.wheelRadius * 0.004)
          }
          const texture = rind.material.uniforms.silk.value
          assert.equal(texture.data.length, texture.width * texture.height * 4)
          assert.equal(texture.wrapS, 'repeat')
          if (detail.visible) {
            const before = [detail.rotation.y, detail.rotation.z]
            rig.draw(1.397, 0, 2)
            assert.notDeepEqual([detail.rotation.y, detail.rotation.z], before)
            ornaments++
          }
        }
      }
    }
    assert.equal(hats.size, 40)
    assert.equal(wheels.size, 40)
    assert.equal(crests.size, 40)
    assert.ok(ornaments > 0)
  } finally {
    dispose()
  }
})

test('all 1600 pairings work at runtime and evict old geometry and texture resources', () => {
  const { vm, rig, get, rind, trim, dispose } = setup()
  const retained = new Set()
  function watch(asset) {
    if (!asset || retained.has(asset)) return
    retained.add(asset)
    asset.listen(() => retained.delete(asset))
  }
  const signature = [new Map(), new Map()]
  let pairs = 0
  try {
    for (let wheel = 0; wheel < rounds.length; wheel++) {
      const pressure = wheel % 3
      let surface
      for (let baker = 0; baker < bakers.length; baker++) {
        rig.style(baker, wheel)
        rig.draw(0.72, pressure, 3.8)
        rig.root.updateWorldMatrix(true, true)
        const hat = get(baker < 4 ? 'Mimo · hat' + (baker || '') : 'Mimo · headpiece')
        assert.ok(hat.visible && hat.matrixWorld.elements.every(Number.isFinite))
        const map = signature[pressure === 2 ? 1 : 0]
        const shape = fingerprint(hat.geometry)
        if (!map.has(baker)) map.set(baker, shape)
        assert.equal(shape, map.get(baker))
        assert.ok(get('Mimo · look' + vm.s.coatStyle).visible)
        assert.equal(rind.material.uniforms.recipe.value, wheel)
        if (!baker) surface = rind.geometry
        assert.equal(rind.geometry, surface)
        if (baker >= 4) {
          watch(hat.geometry)
          watch(get('Mimo · apron rosette').geometry)
          if (get('Mimo · moving trim').visible) watch(get('Mimo · moving trim').geometry)
        }
        watch(rind.geometry)
        watch(rind.material.uniforms.silk.value)
        watch(trim.geometry)
        // Four recent garments, each with up to three layers. A wheel caches
        // one texture and up to two sets of surfaces and garnish.
        assert.ok(retained.size <= 4 * 3 + 3 * 5)
        pairs++
      }
    }
    assert.equal(pairs, 1600)
    for (const id of [40, -1, NaN, null, '0', Infinity, 0.1]) {
      assert.throws(() => rig.style(id, 0), RangeError)
      assert.throws(() => rig.style(0, id), RangeError)
      assert.equal(rind.material.uniforms.recipe.value, 39)
    }
  } finally {
    dispose()
  }
  assert.equal(retained.size, 0)
})

test('a moving hat never hides the eyes in the wardrobe portrait', () => {
  const { vm, rig, get, dispose } = setup()
  const lens = new R.Vec3(-1.57, vm.s.cy + vm.s.wheelRadius + 1.24, -3.32)
  const ray = new R.Raycaster()
  const eyes = [get('Mimo · eyeL'), get('Mimo · eyeR')]
  try {
    for (let id = 0; id < bakers.length; id++) {
      rig.style(id, 0)
      const hat = get(id < 4 ? 'Mimo · hat' + (id || '') : 'Mimo · headpiece')
      for (const pressure of [0, 2])
        for (const time of [0.72, 1.34, 2.4]) {
          vm.e.idle(time)
          rig.draw(time, pressure, 2)
          rig.root.updateWorldMatrix(true, true)
          for (const eye of eyes) {
            for (const [x, y] of [
              [0, 0],
              [-0.012, 0.013],
              [0.012, 0.013],
            ]) {
              const corner = new R.Vec3(x, y, 0).applyMatrix4(eye.matrixWorld)
              ray.far = corner.distanceTo(lens)
              ray.set(lens, corner.sub(lens).normalize())
              assert.equal(
                ray.intersectObject(hat).length,
                0,
                bakers[id].name + ' blocks ' + eye.name,
              )
            }
          }
        }
    }
  } finally {
    dispose()
  }
})

test('changing clothes during a control tape leaves the motor and results untouched', () => {
  const { vm, rig, dispose } = setup()
  const reference = machine(program)
  reference.start(1)
  reference.e.idle(0.72)
  try {
    for (let tick = 0; tick < 340; tick++) {
      if (tick % 8 === 0) rig.style((tick / 8) % 40, ((tick / 8) * 17) % 40)
      const input =
        tick < 40
          ? 1
          : tick < 56
            ? 9
            : tick < 65
              ? 5
              : tick < 99
                ? 1
                : tick < 119
                  ? 65
                  : tick < 200
                    ? 1
                    : 2
      vm.e.advance(input)
      reference.e.advance(input)
      if (tick % 8 === 0) rig.draw(vm.s.time, 0, 4)
      for (const field of [
        'cx',
        'cs',
        'cy',
        'lean',
        'vx',
        'vs',
        'rolling',
        'clock',
        'phase',
        'found',
        'result',
      ]) {
        assert.notEqual(vm.s[field], undefined)
        assert.equal(vm.s[field], reference.s[field], field + ' at tick ' + tick)
      }
    }
  } finally {
    dispose()
  }
})
