import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as R from '@veyra-lang/engine/render'
import { compileWheel } from '../web/wheel/compile.mjs'
import { machine, controls } from '../web/wheel/runtime.mjs'
import { mouse } from '../web/wheel/mouse.mjs'
import { library } from '../web/wheel/kit.mjs'
import { bakers, rounds } from '../web/wheel/skins.mjs'
import { delivery, perform, tour } from '../tools/wheel-routes.mjs'

const bytes = new WebAssembly.Module(compileWheel())
function setup() {
  const vm = machine(bytes)
  vm.start(1)
  return vm
}
function hold(vm, count, input = 0) {
  for (let i = 0; i < count; i++) vm.e.advance(input)
}

// Ignore all meshes, palettes, props and names. Multiplying an angle by a
// lever arm estimates the movement at the edge of a cheek, ear or wrist.
function pose({ s, a }) {
  const p = a.limb
  return [
    s.actedRoll * 0.3,
    s.actedHead * 0.3,
    s.actedTilt * 0.3,
    s.actedLean * 0.35,
    s.actedPitch * 0.35,
    s.actedKick * 0.16,
    s.actedFlutter * 0.16,
    ...p.elbowX,
    ...p.elbowY,
    ...p.elbowZ,
    ...p.handX,
    ...p.handY,
    ...p.handZ,
    p.wrist[0] * 0.04,
    p.wrist[1] * 0.04,
    a.spline.x.at(-1),
    a.spline.y.at(-1),
    a.spline.z.at(-1),
  ]
}

test('all forty bakers move differently at the shelf, running, in the air, landing and finishing', () => {
  const vm = setup(),
    route = delivery(vm, 1)
  const { s, e } = vm
  const frames = { shelf: [], run: [], takeoff: [], flight: [], touchdown: [], finish: [] }
  for (const id of bakers.keys()) {
    // All actors use identical cloth and cheese inputs. Subtract the initial
    // pose of each scene to reject an offset masquerading as a new motion.
    const trace = Object.fromEntries(Object.keys(frames).map(label => [label, []]))
    function sample(label) {
      e.poseBaker(id, 0, s.time, 0)
      const point = pose(vm)
      assert.ok(point.every(Number.isFinite))
      trace[label].push(point)
    }
    vm.start(1)
    for (let n = 0; n < 36; n++) {
      e.idle(0.72 + n / 12)
      sample('shelf')
    }
    vm.start(1)
    for (let n = 1; n <= 265; n++) {
      e.advance(
        n <= 50 ? controls.forward : n <= 122 ? controls.forward | controls.jump : controls.brake,
      )
      if (n % 2 !== 0) continue
      if (n <= 50) sample('run')
      else if (n <= 122) sample('takeoff')
      else if (!s.grounded) sample('flight')
      else if (s.touchdown) sample('touchdown')
    }
    assert.ok(perform(vm, route).won)
    for (let n = 0; n < 36; n++) {
      hold(vm, 8)
      sample('finish')
    }
    for (const [label, steps] of Object.entries(trace)) {
      assert.ok(steps.length >= 8, label)
      const delta = steps.flatMap(row => row.map((v, k) => v - steps[0][k]))
      assert.ok(
        delta.some(v => Math.abs(v) > 0.02),
        bakers[id].name + ' is static at ' + label,
      )
      frames[label].push(delta)
    }
  }
  for (const [label, traces] of Object.entries(frames)) {
    assert.equal(traces.length, 40)
    for (let i = 1; i < traces.length; i++)
      for (let j = 0; j < i; j++) {
        const left = traces[i],
          right = traces[j]
        assert.equal(left.length, right.length)
        // Compare movement in actor space over the entire scene.
        const distance = Math.sqrt(
          left.reduce((sum, v, k) => sum + (v - right[k]) ** 2, 0) / left.length,
        )
        assert.ok(
          distance > 0.0075,
          label + ' too close for ' + bakers[i].name + ' and ' + bakers[j].name + ' ' + distance,
        )
      }
  }
})

test('the same frame is idempotent and reduced motion holds the portrait while the clock advances', () => {
  const vm = setup(),
    { e, s } = vm
  e.idle(0.72)
  const original = Object.fromEntries(
    [
      'bodyLean',
      'bodyPitch',
      'bodyTurn',
      'headTurn',
      'headRoll',
      'headTilt',
      'cameraFov',
      'cameraX',
      'cameraY',
      'cameraS',
    ].map(k => [k, s[k]]),
  )
  for (const id of bakers.keys()) {
    e.poseBaker(id, 0, 0.72, 0)
    const snapshot = pose(vm)
    e.poseBaker((id + 11) % 40, 19, 3.8, 0)
    e.poseBaker(id, 0, 0.72, 0)
    assert.deepEqual(pose(vm), snapshot)
    e.poseBaker(id, 35, 3.5, 1)
    const reduced = pose(vm)
    e.poseBaker(id, 35, 34.19, 1)
    assert.deepEqual(pose(vm), reduced)
    for (const [k, v] of Object.entries(original)) assert.equal(s[k], v, k)
  }
  e.poseBaker(7, 0, 1.3, 0)
  const ordinary = [...pose(vm), s.actedSmile]
  for (const [round, recipe] of rounds.entries()) {
    if (!recipe.effect) continue
    e.poseBaker(7, round, 1.3, 0)
    assert.notDeepEqual([...pose(vm), s.actedSmile], ordinary, recipe.name)
  }
})

test('the arm bend is continuous through every gesture including the rocket backswing', () => {
  const vm = setup(),
    { e, a } = vm
  const p = a.limb
  for (const [id, baker] of bakers.entries()) {
    let last
    for (let n = 0; n < 480; n++) {
      e.idle(n / 120)
      e.poseBaker(id, 0, n / 120, 0)
      const now = [...p.elbowX, ...p.elbowY, ...p.elbowZ, ...p.handX, ...p.handY, ...p.handZ]
      if (last)
        for (let k = 0; k < now.length; k++)
          assert.ok(Math.abs(last[k] - now[k]) < 0.032, baker.name + ' skips at ' + n)
      last = now
    }
  }
})

test('no hat, paw or held object crosses an eye in the moving storefront', () => {
  const vm = setup(),
    { s, e } = vm
  const kit = library(vm),
    scene = new R.Scene(),
    model = mouse(scene, kit, vm)
  const get = label => model.root.getObjectByName('Mimo · ' + label)
  const ray = new R.Raycaster(),
    lens = new R.Vec3(-1.57, s.cy + s.wheelRadius + 1.24, -3.32)
  const eyes = [get('eyeL'), get('eyeR')]
  let tokens = 0,
    live = 0
  try {
    for (const [id, baker] of bakers.entries()) {
      model.style(id, 0)
      assert.equal(live, 0, 'previous prop remained allocated')
      const hat = get(id < 4 ? 'hat' + (id || '') : 'headpiece')
      const parts = [
        hat,
        get('moving trim'),
        get('hand left'),
        get('hand right'),
        get('token'),
        get('reply'),
      ]
      if (get('token')) {
        tokens++
        for (const mesh of [get('token'), get('reply')].filter(Boolean)) {
          assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
          live++
          mesh.geometry.listen(() => live--)
        }
      }
      for (let n = 0; n < 32; n++) {
        const t = 0.72 + n / 8
        e.idle(t)
        model.draw(t, n % 2 ? 2 : 0, 2)
        model.root.updateWorldMatrix(true, true)
        for (const eye of eyes)
          for (const [x, y] of [
            [0, 0],
            [-0.012, 0.013],
            [0.012, 0.013],
            [0, -0.013],
          ]) {
            const corner = new R.Vec3(x, y, 0).applyMatrix4(eye.matrixWorld)
            ray.far = corner.distanceTo(lens)
            ray.set(lens, corner.sub(lens).normalize())
            for (const part of parts) {
              if (!part?.visible || !part.parent.visible) continue
              assert.equal(
                ray.intersectObject(part).length,
                0,
                baker.name + ' ' + part.name + ' hides ' + eye.name + ' at ' + t,
              )
            }
          }
      }
      model.draw(1.7, 0, 2, { reducedMotion: true })
      const still = pose(vm)
      model.draw(7.7, 0, 2, { reducedMotion: true })
      assert.deepEqual(pose(vm), still)
    }
    assert.equal(tokens, 11)
  } finally {
    model.dispose()
    kit.dispose()
    assert.equal(scene.children.length, 0)
    assert.equal(live, 0)
  }
})

test('all costumes keep the original tuck and open parasol grip, and yield fully to a tip or a fall', () => {
  const vm = setup(),
    { a, s, e } = vm
  const palms = () => [...a.limb.handX, ...a.limb.handY, ...a.limb.handZ, ...a.limb.wrist]
  const feet = () => [...a.limb.pawX, ...a.limb.pawY, ...a.limb.pawZ, ...a.limb.ankle]
  function check(bracing) {
    const hands = palms(),
      held = feet()
    for (const i of bakers.keys()) {
      e.poseBaker(i, i, s.time, 0)
      assert.deepEqual(palms(), hands)
      assert.deepEqual(feet(), held)
      assert.equal(s.propScale, 0)
      if (!bracing) {
        assert.equal(s.actedRoll, s.headRoll)
        assert.equal(s.actedPitch, s.bodyPitch)
      }
    }
  }
  e.equip(1)
  hold(vm, 72, controls.jump)
  assert.ok(s.crouch > 0.96)
  check(true)
  hold(vm, 95, controls.brake)
  assert.ok(s.gearActive && !s.grounded)
  check(true)
  for (const steer of [controls.leanLeft, controls.leanRight]) {
    vm.start(1)
    hold(vm, 245, controls.forward | steer)
    assert.ok(s.onFace)
    check(false)
  }
  vm.start(1)
  for (let i = 0; i < 4500 && s.phase !== 1; i++) e.advance(controls.forward)
  assert.equal(s.phase, 1)
  check(false)
})

test('all 71 input tapes retain their results and paw contact through live changes of costume', () => {
  const vm = setup(),
    reference = setup()
  const routes = tour(reference)
  assert.equal(routes.length, 71)
  let frame = 0
  for (const route of routes) {
    const expected = perform(reference, route)
    const played = perform(vm, route, ({ s, e, a }) => {
      frame++
      if (frame % 7) return
      const before = [...a.limb.pawX, ...a.limb.pawY, ...a.limb.pawZ, ...a.limb.ankle]
      e.poseBaker(frame % 40, (frame * 17) % 40, s.time, 0)
      assert.deepEqual([...a.limb.pawX, ...a.limb.pawY, ...a.limb.pawZ, ...a.limb.ankle], before)
      if (frame % 77) return
      const t = a.spline
      for (let i = 0; i < t.radius.length; i++) {
        if (Math.abs(t.x[i]) * s.actorScale < s.halfWidth)
          assert.ok(Math.hypot(t.y[i], t.z[i]) * s.actorScale >= s.wheelRadius - 0.004)
        assert.ok(Math.abs(1 - Math.hypot(t.ux[i], t.uy[i], t.uz[i])) < 0.001)
      }
    })
    assert.deepEqual(played, expected)
    assert.equal(played.awards, 7)
  }
})
