import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import * as live from '@veyra-lang/engine/physics3'
import { createRayIndex } from '@veyra-lang/engine/rays'
import { createCompoundWorld } from '@veyra-lang/engine/compound'
import { rayAccuracy } from '../research/scale/ray-cases.mjs'

const down = [0, -1, 0]
const vec = hit =>
  hit
    ? [hit.body, hit.part ?? -1, hit.distance, ...hit.point, ...hit.normal]
    : [-1, -1, 0, 0, 0, 0, 0, 0, 0]
test('Distant round targets retain true misses, tangent hits and the analytic point and normal', () => {
  for (const row of rayAccuracy(live)) {
    assert.equal(row.missed + row.falseHits + row.inaccurate, 0, JSON.stringify(row))
  }
  const w = live.createWorld3()
  const id = w.capsule({ radius: 0.5, height: 5 })
  assert.equal(w.ray([0, -1, 0], [0, 1, 0]), null)
  assert.equal(w.ray([0, 0, 0], [0, 1, 0]), null)
  assert.equal(w.ray([0, 2, 0], [0, 1, 0]), null)
  assert.equal(w.ray([0, 4, 0], down, { reach: 1.5 }), null)
  const cap = w.ray([0.3, 100002, 0], down, { reach: 100010 })
  assert.equal(cap.body, id)
  assert.ok(Math.abs(cap.point[1] - 2.4) < 1e-6)
  w.remove(id)
  const wall = w.box({ size: [0.5, 0.5, 1] })
  const grazing = w.ray([0.251, 0, -100000], [-1e-7, 0, 2], { reach: 200000 })
  assert.equal(grazing.body, wall)
  assert.equal(grazing.point[2], -0.5)
})

test('An indexed query is read-only, follows no implicit tick and refits after manual edits, restore or slot reuse', () => {
  const w = live.createWorld3()
  const id = w.sphere({ position: [0, 3, 0] })
  const ground = w.plane({})
  w.sphere({ position: [0, 7, 0], sensor: true })
  const checkpoint = w.snapshot()
  const hash = w.hash
  const ix = createRayIndex(w)
  const first = () => ix.ray([0, 10, 0], down)
  assert.equal(first().body, id)
  assert.equal(ix.stats.shapes, 1)
  assert.equal(ix.stats.planes, 1)
  assert.equal(ix.ray([0, 10, 0], down, { skip: id }).body, ground)
  assert.equal(w.hash, hash)
  w.place(id, [20, 3, 0])
  assert.equal(first().body, id)
  ix.refresh()
  assert.equal(first().body, ground)
  w.lanes.x[id] = 0
  ix.refresh()
  assert.equal(ix.stats.rebuilds, 1)
  assert.equal(first().body, id)
  w.remove(id)
  ix.refresh()
  assert.equal(first().body, ground)
  assert.throws(() => ix.ray([0, 10, 0], down, { skip: id }))
  const newId = w.box({ position: [0, 5, 0], size: [1, 2, 1] })
  assert.equal(newId, id)
  w.step()
  ix.refresh()
  assert.equal(ix.stats.tick, 1)
  assert.equal(first().body, id)
  const newer = first()
  w.restore(checkpoint)
  assert.deepEqual(first(), newer)
  ix.refresh()
  assert.equal(first().distance, 6.5)
  assert.equal(w.hash, hash)
  w.reset()
  ix.refresh()
  assert.equal(first(), null)
  assert.equal(ix.stats.shapes + ix.stats.planes, 0)
})

test('Ties follow original shape order regardless of plane priority or Morton layout', () => {
  const w = live.createWorld3()
  const id = w.box({ position: [0, -1, 0], size: [3, 2, 2], layer: 1 })
  const ground = w.plane({ layer: 2 })
  w.sphere({ position: [0, -0.5, 0], layer: 4 })
  for (let i = 0; i < 36; i++) w.box({ position: [i - 18, -3, 0] })
  const ix = createRayIndex(w)
  for (const opt of [{}, { skip: id }, { layers: 2 }, { layers: 4 }, { layers: 0 }, { reach: 10 }])
    assert.deepEqual(ix.ray([0, 10, 0], down, opt), w.ray([0, 10, 0], down, opt))
  assert.equal(ix.ray([0, 10, 0], down).body, id)
  assert.equal(ix.ray([0, 10, 0], down, { skip: id }).body, ground)
  assert.equal(ix.ray([0, 10, 0], down, { reach: 10 }), null)
  for (const i of [-1, -0, 0, 1])
    assert.deepEqual(ix.ray([i, 9, 1], [-0, -2, 0]), w.ray([i, 9, 1], [-0, -2, 0]))
})

test('A compound is indexed by child without touching its live pose or exposing private slots', () => {
  const w = createCompoundWorld()
  const root = w.compound({
    parts: [-1, 1].map(x => ({ shape: 'sphere', radius: 0.5, offset: [x, 0, 0] })),
    layer: 4,
  })
  w.turn(root, [0, 0, 1, 1])
  w.place(root, [3, 2, 1])
  const hash = w.hash
  const ix = createRayIndex(w)
  const hit = ix.ray([3, 3, 4], [0, 0, -1])
  assert.equal(hit.body, root)
  assert.equal(hit.part, 1)
  assert.equal(ix.stats.shapes, 2)
  assert.equal(ix.ray([3, 1, 4], [0, 0, -1], { skip: root }), null)
  assert.equal(ix.ray([3, 1, 4], [0, 0, -1], { layers: 1 }), null)
  assert.throws(() => ix.ray([3, 1, 4], [0, 0, -1], { skip: root + 1 }))
  assert.equal(w.hash, hash)
  assert.deepEqual(hit, w.ray([3, 3, 4], [0, 0, -1]))
  w.remove(root)
  w.sphere({ position: [3, 3, 1] })
  ix.refresh()
  assert.equal(ix.ray([3, 3, 4], [0, 0, -1]).part, undefined)
})

test('Every hit lane matches the linear kernel for mixed rotated shapes, updates, masks and packet boundaries', () => {
  let seed = 5821
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5
  const w = createCompoundWorld()
  const vec3 = () => [rnd() * 24, rnd() * 16, rnd() * 24]
  const ids = []
  for (let n = 0; n < 285; n++) {
    const o = {
      position: vec3(),
      rotation: [rnd(), rnd(), rnd(), rnd()],
      sensor: n % 19 === 0,
      layer: 1 << (n % 4),
      mass: 0,
    }
    ids.push(
      n % 9 === 1
        ? w.compound({
            ...o,
            parts: [
              { shape: 'capsule', offset: [0, 1, 0], radius: 0.4, height: 2 },
              { shape: 'box', offset: [0, -1, 0], size: [1, 0.1, 2] },
            ],
          })
        : n % 3 === 0
          ? w.box({ ...o, size: [2, 1, 0.4] })
          : n % 3 === 1
            ? w.sphere({ ...o, radius: 0.5 })
            : w.capsule({ ...o, radius: 0.3, height: 2 }),
    )
  }
  w.plane({ position: [0, -10, 0], layer: 2 })
  const ix = createRayIndex(w)
  let hits = 0
  for (let epoch = 0; epoch < 4; epoch++) {
    if (epoch) {
      for (const id of ids) w.place(id, vec3())
      ix.refresh()
    }
    const options = { skip: ids[epoch], layers: epoch === 0 ? 15 : epoch, reach: 24 }
    const rays = Float32Array.from({ length: 1031 * 6 }, (_, i) => rnd() * (i % 6 < 3 ? 28 : 2))
    const out = new Float32Array(1031 * 9).fill(NaN)
    const hash = w.hash
    assert.equal(ix.scan(rays, { ...options, out }), out)
    assert.equal(w.hash, hash)
    for (let i = 0; i < 1031; i++) {
      const p = rays.subarray(i * 6, i * 6 + 3),
        d = rays.subarray(i * 6 + 3, i * 6 + 6)
      const expected = w.ray(p, d, options)
      if (expected) hits++
      assert.deepEqual(ix.ray(p, d, options), expected)
      assert.deepEqual(Array.from(out.subarray(9 * i, 9 * i + 9)), vec(expected))
    }
  }
  assert.ok(hits > 400)
  assert.ok(ix.stats.rebuilds > 1)
})

test('Small and maximum capacities, empty leaves, packet aliasing, invalid input and all-or-nothing writes', () => {
  assert.throws(() => createRayIndex(null))
  for (const bodies of [16, 16384]) {
    const w = live.bindPhysics3(
      load(live.physics3Source('', { bodies, pairs: 16, joints: 1, events: 1 })),
    )
    w.reset()
    const ix = createRayIndex(w)
    assert.equal(ix.ray([1, 1, 1], down), null)
    const id = w.box({})
    ix.refresh()
    assert.equal(ix.ray([0, 1, 0], down).body, id)
    assert.equal(ix.scan(new Float32Array()).length, 0)
    assert.equal(ix.ray([0, 1, 0], [0, 0, 0]), null)
    assert.throws(() => ix.ray([0, 1, 0], [0, Infinity, 0]))
    assert.throws(() => ix.ray([0, 1, 0], down, { layers: -1 }))
    assert.throws(() => ix.ray([0, 1, 0], down, { reach: 1000001 }))
    const batch = new Float32Array(6 * 300)
    const out = new Float32Array(9 * 300).fill(19)
    assert.throws(() => ix.scan(batch.subarray(1)))
    assert.throws(() => ix.scan(batch, { out: out.subarray(1) }))
    assert.throws(() => ix.scan(out.subarray(0, 1800), { out }))
    batch[batch.length - 1] = NaN
    assert.throws(() => ix.scan(batch, { out }))
    assert.ok(out.every(v => v === 19))
  }
})
