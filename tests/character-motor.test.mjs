import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load, compile } from '@veyra-lang/veyra'
import { node, scene, ordered } from '../packages/engine/scene.mjs'
import { sampleScene } from '../packages/engine/templates.mjs'
import {
  bindCharacter,
  createCharacter,
  characterSource,
  readCharacter,
  sampleCharacter,
  toStudio,
  readRecording,
  replayCharacter,
  standaloneCharacter,
  characterHz,
  poses,
} from '../packages/engine/character/index.mjs'

const basic = (more = [], ground = {}) =>
  scene({
    nodes: [
      node('player', { id: 'courier', x: 0, y: 0, z: 0 }),
      node('floor', { id: 'ground', width: 15, depth: 20, ...ground }),
      ...more,
    ],
  })
const near = (x, y, eps = 1e-4) => assert.ok(Math.abs(x - y) < eps, 'Expected ' + y + ', got ' + x)
const route = (s, glide = true, run = false) => ({
  forward: 1,
  crouch: s.pz < 2.1 && s.pz > -0.7,
  glide,
  run,
})
const follow = (rig, glide = true, run = false) => {
  const observed = new Set()
  let hits = 0,
    shortest = 100,
    clipped = 0
  const { s, api: e } = rig
  for (let k = 0; k < 1050 && !s.victory && !s.deaths; k++) {
    rig.step(route(s, glide, run))
    observed.add(rig.pose)
    if (s.lensHit >= 0) hits++
    shortest = Math.min(shortest, s.lensTravel)
    if (e.visibility(s.aimX, s.aimY, s.aimZ, s.lensX, s.lensY, s.lensZ, 0) < 0.999) clipped++
  }
  return { observed, hits, shortest, clipped }
}
test('a courier posts three letters, crouches, takes flight and lands on the far ridge', () => {
  const rig = createCharacter()
  assert.equal(characterHz, 120)
  assert.equal(rig.s.goalCount, 3)
  assert.equal(rig.memory, 196608)
  assert.equal(rig.pose, 'idle')
  const { observed, hits, shortest, clipped } = follow(rig)
  assert.deepEqual([...observed], ['walk', 'low', 'rise', 'glide', 'land'])
  assert.ok(hits > 65 && shortest < 1.17)
  assert.equal(clipped, 0)
  assert.equal(rig.s.collected, 3)
  assert.equal(rig.s.deaths, 0)
  assert.equal(rig.s.victory, 883)
  const fast = rig.restart()
  assert.ok(follow(fast, true, true).observed.has('run'))
  assert.equal(fast.s.victory, 708)
  const barefoot = rig.restart()
  follow(barefoot, false)
  assert.equal(barefoot.s.victory, 0)
  assert.equal(barefoot.s.collected, 2)
  assert.equal(barefoot.s.deaths, 1)
  assert.equal(barefoot.nodes[barefoot.s.checkpoint].id, 'save')
  near(barefoot.s.pz, -8.6)
})
test('raw inputs, replays and a standalone Veyra program reach the same tick and pose', () => {
  const a = createCharacter()
  follow(a)
  const take = JSON.parse(JSON.stringify(a.recording()))
  assert.equal(take.segments.length, 3)
  const b = replayCharacter(take)
  const source = standaloneCharacter(take)
  for (const optimize of [false, true]) {
    const vm = load(source, { optimize, simd: optimize })
    assert.equal(vm.call('performTake'), 883)
    for (const key of [
      'px',
      'py',
      'pz',
      'collected',
      'victory',
      'birdX',
      'birdY',
      'lensX',
      'lensY',
      'poseCode',
    ]) {
      assert.equal(vm.exports[key].value, a.s[key], key)
      assert.equal(b.s[key], a.s[key], key)
    }
  }
  const first = replayCharacter(take, { until: 690 })
  assert.equal(first.pose, 'glide')
  const original = first.point()
  const prediction = first.preview({ forward: 1, glide: true }, 150, 1)
  const projected = replayCharacter(take, { until: 690 })
  for (const point of prediction) {
    assert.deepEqual(point, projected.point(), 'preview at ' + projected.s.tick)
    projected.step({ forward: 1, glide: true })
  }
  const landing = prediction.findIndex(point => point.grounded)
  assert.equal(690 + landing, 831)
  assert.deepEqual(prediction[landing], replayCharacter(take, { until: 831 }).point())
  assert.equal(first.s.tick, 690)
  assert.deepEqual(first.point(), original)
})
test('a low gate prevents standing until the back of the capsule clears it', () => {
  const original = createCharacter()
  for (let n = 0; n < 280; n++) original.step({ forward: 1 })
  assert.ok(original.s.pz > 1.09)
  assert.equal(original.s.crouched, false)
  while (original.s.pz > 0.71 && original.s.tick < 400) original.step({ forward: 1, crouch: true })
  assert.ok(original.s.squeezed)
  for (let n = 0; n < 15; n++) original.step({ forward: 1 })
  assert.ok(original.s.crouched)
  for (let n = 0; n < 94; n++) original.step({ forward: 1 })
  assert.equal(original.s.crouched, false)
  assert.equal(original.s.squeezed, false)
  assert.ok(original.s.pz < -0.6)
})
test('capsules climb a 26 cm step, stop at a 47 cm wall and slide along its side', () => {
  const testCourse = basic([
    node('floor', { id: 'step', x: 0, y: 0.26, z: -2, width: 6, height: 0.4, depth: 2 }),
    node('wall', { id: 'block', x: 0, y: 0.26, z: -3.24, width: 3, height: 0.47, depth: 0.48 }),
  ])
  const a = createCharacter(testCourse)
  for (let j = 0; j < 90; j++) a.step({ forward: 1 })
  near(a.s.py, 0.26)
  assert.ok(a.s.pz > -2.72)
  const z = a.s.pz
  for (let j = 0; j < 54; j++) a.step({ right: 1, forward: 1 })
  assert.ok(a.s.px > 1 && a.s.pz <= z + 0.01)
  assert.ok(a.api.room(a.s.px, a.s.py, a.s.pz, a.s.bodyHeight))
})
test('the spring arm clears a rear wall and eases back without crossing the wall', () => {
  const course = sampleCharacter('yard')
  const safe = createCharacter(course)
  assert.equal(safe.camera().obstacle, 'start')
  assert.ok(safe.s.lensSafe < 1.3 && safe.s.lensTravel > 4.5)
  const fixed = createCharacter(course, { avoid: false })
  assert.ok(fixed.s.lensTravel < 1.3)
  const start = fixed.s.lensTravel
  const frames = []
  for (let j = 0; j < 240; j++) {
    const s = fixed.step({ turn: j < 60 ? 0.025 : 0 })
    frames.push(s.lensTravel)
    near(fixed.api.visibility(s.aimX, s.aimY, s.aimZ, s.lensX, s.lensY, s.lensZ, 0), 1)
  }
  assert.ok(frames.at(-1) > start + 2.9)
  assert.ok(Math.max(...frames.slice(1).map((x, i) => x - frames[i])) < 0.3)
})
test('a flying companion prefers a clear detour, then takes a shortcut once the door opens', () => {
  const level = basic([
    node('door', { id: 'door', x: 0, z: -3, width: 2, height: 4, depth: 0.62, channel: 3 }),
    node('switch', { id: 'lever', x: 0, z: -1.6, width: 1, channel: 3 }),
    node('portal', { id: 'goal', x: 0, z: -6 }),
  ])
  const rig = createCharacter(level),
    { api: e, s } = rig
  assert.equal(rig.nodes[s.destination].id, 'lever')
  assert.ok(e.plotRoute(0, 1.3, 0, 0, 1.3, -6) > 1)
  assert.ok(s.routeLength > 6)
  let prev = { x: 0, y: 1.3, z: 0 }
  for (const p of rig.route()) {
    near(e.visibility(prev.x, prev.y, prev.z, p.x, p.y, p.z, 0.125), 1)
    prev = p
  }
  for (let k = 0; k < 70; k++) rig.step({ forward: 1 })
  assert.equal(rig.nodes[s.destination].id, 'goal')
  assert.equal(e.plotRoute(0, 1.3, 0, 0, 1.3, -6), 1)
  near(s.routeLength, 6)
})
test('Studio import reads parent transforms, channels and embedded data, without executing the scene script', () => {
  for (const id of ['empty', 'orchard', 'crossing']) {
    const source = sampleScene(id)
    source.script = 'this would fail if executed'
    const content = readCharacter(JSON.stringify(source)),
      rig = createCharacter(content)
    assert.equal(rig.s.nodeCount, ordered(source).length)
    assert.deepEqual(toStudio(content).nodes, source.nodes)
    if (id === 'orchard') {
      const i = rig.nodes.findIndex(n => n.id === 'second')
      near(rig.a.item.x[i], 1.25)
      near(rig.a.item.y[i], 0.68)
      assert.equal(rig.s.goalCount, 3)
    }
  }
  assert.throws(() => readCharacter(sampleScene('midnight')), /3D/)
  const corrupt = sampleScene('empty')
  corrupt.nodes[0].parent = 'missing'
  assert.throws(() => readCharacter(corrupt), /parent/)
})
test('a passenger rides a moving parent, including an explicit pingpong path', () => {
  const parent = node('group', {
    id: 'rail',
    track: {
      mode: 'pingpong',
      keys: [
        { frame: 0, x: 0 },
        { frame: 120, x: 2, ease: 'smooth' },
      ],
    },
  })
  const platform = node('floor', {
    id: 'platform',
    parent: 'rail',
    width: 4,
    height: 0.4,
    depth: 4,
  })
  const person = node('player', { id: 'passenger' })
  const rig = createCharacter(scene({ nodes: [person, platform, parent] }))
  for (const x of [1, 2, 1, 0]) {
    for (let i = 0; i < 60; i++) rig.step()
    near(rig.s.px, x)
    assert.ok(rig.s.grounded)
    assert.equal(rig.nodes[rig.s.support].id, 'platform')
  }
})
test('skeleton geometry, scarf constraints and scripted jump strength are visible without a renderer', () => {
  const source = characterSource('fn onControl() { impulse = 11.0 }')
  const higher = bindCharacter(load(source), basic())
  const ordinary = createCharacter(basic())
  for (let n = 0; n < 61; n++) {
    higher.step({ jump: n === 0 })
    ordinary.step({ jump: n === 0 })
  }
  assert.ok(higher.s.py > ordinary.s.py + 0.93)
  for (const values of Object.values(higher.a.leg)) assert.ok(values.every(Number.isFinite))
  const r = higher.a.ribbon
  for (let j = 1; j < 9; j++) {
    const span = Math.hypot(r.x[j] - r.x[j - 1], r.y[j] - r.y[j - 1], r.z[j] - r.z[j - 1])
    assert.ok(span > 0 && span < higher.s.stature * 0.14)
  }
  assert.ok(poses.includes(higher.pose))
})
test('the default adapter ignores imported source text and rejects invalid commands and dimensions', () => {
  const scene = sampleCharacter()
  scene.program = 'fn onControl() { impulse = 0.0 }'
  const rig = createCharacter(scene)
  assert.equal(rig.step({ jump: true }).jumps, 1)
  assert.throws(() => rig.step({ forward: Infinity }), /finite/)
  assert.throws(() => createCharacter(scene, { height: -1 }))
  assert.throws(() => readRecording({ ...rig.recording(), segments: [[99999, 0, 0, 0, 0, 0]] }))
  const corrupt = readCharacter(scene)
  corrupt.extras.left.riseX = 4
  assert.throws(() => readCharacter(corrupt))
  const reduced = compile(characterSource(), { metadata: false })
  assert.throws(() => bindCharacter(reduced.bytes), /metadata/)
})

test('the camera lesson moves from 5.2 m to 1.62 m and clears the wall again, twice', () => {
  const lesson = createCharacter(sampleCharacter('camera'))
  const { api: e, s } = lesson
  for (let run = 0; run < 2; run++) {
    let close = Infinity,
      blocked = 0
    for (let i = 0; i < 744; i++) {
      lesson.step({ forward: e.cameraInput(s.tick) })
      near(e.visibility(s.aimX, s.aimY, s.aimZ, s.lensX, s.lensY, s.lensZ, 0.19), 1)
      assert.ok(s.lensTravel <= s.lensSafe + 0.00001)
      if (s.lensHit >= 0) blocked++
      if (i === 260) near(s.lensTravel, 1.62033, 0.0001)
      if (i === 406) assert.ok(s.lensTravel + 0.2 < s.lensSafe)
      close = Math.min(close, s.lensTravel)
    }
    assert.ok(blocked > 220)
    near(close, 1.62033, 0.0001)
    near(s.lensTravel, 5.2)
    near(s.pz, -2.61)
  }
  const walk = replayCharacter(lesson.recording())
  near(walk.s.lensTravel, s.lensTravel)
  near(walk.s.pz, s.pz)
})
test('all eight pose samples work with the same bounded program used by the browser editor', () => {
  const rig = bindCharacter(load(characterSource(), { fuel: 1200000 }))
  for (const mode of poses) {
    for (let i = 0; i < 90; i++) rig.showPose(mode)
    assert.equal(rig.pose, mode)
    for (const limb of Object.values(rig.a.leg)) assert.ok(limb.every(Number.isFinite))
  }
})
