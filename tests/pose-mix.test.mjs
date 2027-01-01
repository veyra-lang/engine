import test from 'node:test'
import assert from 'node:assert/strict'
import { createPose, decodeAsset, importAsset } from '@veyra-lang/engine/assets'
import { pennant } from './engine-clips-fixture.mjs'
import { harbourTern } from '../web/studio/artwork-tern.mjs'

const model = () => decodeAsset(importAsset(pennant()))
const vertices = pose => pose.parts.map(part => part.attrs.POSITION.slice())
test('the midpoint keeps bone length instead of linearly interpolating vertex positions', () => {
  const pose = createPose(model())
  pose.seek(0, 0.5)
  const expected = vertices(pose)
  pose.mix(0, 0, 0, 1, 0.5)
  assert.deepEqual(vertices(pose), expected)
  assert.deepEqual(pose.blend, { index: 0, seconds: 1, weight: 0.5 })
  const p = pose.parts[1].attrs.POSITION
  assert.ok(Math.abs(Math.hypot(p[6] - 3, p[7]) - 1) < 1e-6)
  assert.equal(pose.mix(0, 0, 0, 1, 0.5), false)
  assert.equal(pose.seek(0, 0), true)
  assert.equal(pose.blend, null)
})
test('two independently sampled clips have exact endpoints and stable intermediate poses after seeks', () => {
  for (const src of [model(), decodeAsset(importAsset(harbourTern()))]) {
    const a = createPose(src),
      b = createPose(src)
    const storage = a.parts.map(p => p.attrs.POSITION)
    for (const k of [0, 0.125, 0.3, 0.5, 0.9, 1]) {
      a.mix(0, 0.4, 1, 10, k)
      const ref = vertices(a)
      if (k === 0 || k === 1) {
        b.seek(k, k === 0 ? 0.4 : 10)
        assert.deepEqual(ref, vertices(b))
        assert.equal(a.blend, null)
      }
      for (const data of a.parts)
        for (const values of Object.values(data.attrs)) assert.ok(values.every(Number.isFinite))
      a.mix(2, 0.12, 0, 0.54, 0.26)
      a.rest()
      assert.equal(a.blend, null)
      a.mix(0, 0.4, 1, 10, k)
      assert.deepEqual(ref, vertices(a))
      a.parts.forEach((p, i) => assert.equal(p.attrs.POSITION, storage[i]))
    }
  }
})
test('a bad blend request never mutates the previous pose', () => {
  const a = createPose(model())
  a.mix(0, 0.4, 1, 1, 0.3)
  const before = vertices(a)
  for (const args of [
    [0, 0, 1, 0, NaN],
    [0, 0, 1, 0, 1.02],
    [0, 0, -1, 0, 0],
    [999, 0, 1, 0, 1],
    [0, 0, 1, Infinity, 0.1],
  ]) {
    assert.throws(() => a.mix(...args))
    assert.deepEqual(before, vertices(a))
    assert.deepEqual(a.blend, { index: 1, seconds: 1, weight: 0.3 })
  }
})
