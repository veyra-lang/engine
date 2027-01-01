import test from 'node:test'
import assert from 'node:assert/strict'
import { Perspective, Group } from '@veyra-lang/engine/render'
import { positionCue, spatialLevels, createSpatialAudio } from '@veyra-lang/engine/spatial'
import { renderPCM } from '@veyra-lang/engine/audio'
const origin = { x: 0, y: 0, z: 0 }
const at = (x, y, z) => ({ x, y, z })
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, [a, b].join(', '))
test('a camera turning in its scaled parent swaps ears without changing world distance', () => {
  const parent = new Group(),
    cam = new Perspective(),
    target = new Group(),
    base = new Group()
  parent.scale.set(4, 2, 8)
  parent.position.set(2, 1, 3)
  parent.add(cam)
  base.position.set(1, 1, 2)
  base.add(target)
  target.position.set(2, 0, 1)
  const before = spatialLevels(cam, target)
  assert.equal(before.left, 0)
  near(before.right, 1)
  parent.rotation.y = Math.PI
  const after = spatialLevels(cam, target)
  near(after.left, 1)
  near(after.right, 0)
  near(after.distance, before.distance)
  parent.scale.z = 0
  assert.throws(() => spatialLevels(cam, origin), /orientation/)
})
test('power is independent of azimuth and elevation, distance and direction come from world units', () => {
  for (let k = 0; k < 360; k++) {
    const a = (k * Math.PI) / 180
    for (const h of [0, 1, 6]) {
      const p = spatialLevels(origin, at(Math.sin(a) * 3, h, -Math.cos(a) * 3))
      near(p.left ** 2 + p.right ** 2, 1 / (9 + h * h))
      near(p.pan, Math.sin(a))
    }
  }
  const cfg = { cone: { inner: 60, outer: 120, outerGain: 0.2 } }
  const test = f => spatialLevels(at(0, 0, -1), { position: origin, forward: f }, cfg).gain
  near(test(at(0, 0, -1)), 1)
  near(test(at(0, 0, 1)), 0.2)
  near(test(at(1, 0, -1)), 0.6)
  near(spatialLevels(origin, origin).gain, 1)
  near(spatialLevels(origin, at(0, 100, 0)).pan, 0)
  near(spatialLevels(origin, at(2, 0, 0), { referenceDistance: 10 }).gain, 1)
  near(spatialLevels(origin, at(6, 0, 0), { referenceDistance: 2, rolloff: 0.5 }).gain, 0.5)
})
test('a positioned sound event preserves serial, sample frame and gain exactly once', () => {
  const cue = Object.freeze({
    frame: 144,
    event: 'HIT',
    effect: 'click',
    tick: 2,
    serial: 0,
    left: 32768,
    right: 0,
  })
  const next = positionCue(cue, origin, at(2, 0, 0))
  assert.deepEqual(next, { ...cue, left: 0, right: 16384 })
  assert.ok(Object.isFrozen(next))
  const out = renderPCM([next], 1600)
  assert.ok(out.some(n => n !== 0))
  assert.equal(out.findIndex(n => n !== 0) < 288, false)
  assert.equal(
    out.some((v, i) => i % 2 === 0 && v !== 0),
    false,
  )
})
test('server-only use requires no audio globals and validates inputs before allocating voices', async () => {
  for (const options of [
    { limit: 0 },
    { limit: 128 },
    { model: 'none' },
    { volume: NaN },
    { groups: [] },
    { groups: ['v', 'v'] },
    { smoothing: 2 },
  ])
    assert.throws(() => createSpatialAudio(origin, options))
  for (const options of [
    { rolloff: NaN },
    { referenceDistance: 0 },
    { cone: { inner: 120, outer: 110 } },
  ])
    assert.throws(() => spatialLevels(origin, origin, options))
  assert.throws(() => spatialLevels(origin, { x: 0, y: 0, z: NaN }))
  assert.throws(() => spatialLevels({ position: origin, forward: at(0, 1, 0) }, origin))
  const sound = createSpatialAudio(origin)
  assert.equal(await sound.resume(), false)
  assert.throws(() => sound.play('click', origin), /Resume/)
  sound.setVolume('effects', 0.6)
  assert.equal(sound.getVolume('effects'), 0.6)
  assert.throws(() => sound.setVolume('other', 1))
  assert.throws(() => (sound.volume = -0.1))
  await sound.dispose()
  await sound.dispose()
  assert.equal(await sound.resume(), false)
  assert.throws(() => sound.update(), /disposed/)
})
