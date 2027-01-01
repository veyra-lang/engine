import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FrameProfiler } from '@veyra-lang/engine/render'
import { Timer } from '../packages/engine/render/webgl-timer.mjs'

test('CPU phase totals, percentiles and delayed GPU times use the original frame ID', () => {
  let now = 0
  const profiler = new FrameProfiler(20, () => now)
  for (let i = 1; i <= 21; i++) {
    assert.equal(profiler.begin(), i)
    now += 1
    profiler.mark('simulation')
    if (i % 2 === 0) profiler.mark('optional')
    now += i
    profiler.mark('draw')
    now += 2
    profiler.mark('simulation')
    assert.equal(profiler.end(), i)
  }
  assert.equal(profiler.count, 20)
  assert.equal(profiler.latest, 21)
  assert.equal(profiler.sample(1), null)
  assert.equal(profiler.recordGPU(1, 99), false)
  assert.equal(profiler.recordGPU(19, 7), true)
  assert.equal(profiler.recordGPU(19, Infinity), false)
  assert.deepEqual(profiler.sample(19), { cpu: 22, simulation: 3, draw: 19, gpu: 7 })
  assert.deepEqual(profiler.summary().gpu, { count: 1, median: 7, p95: 7, max: 7 })
  assert.deepEqual(profiler.summary().draw, { count: 20, median: 11, p95: 20, max: 21 })
  assert.equal(profiler.summary().optional.count, 10)
  assert.equal(profiler.sample().gpu, undefined)
})
test('failed or abandoned draws and late results cannot change another sample', () => {
  let t = 0
  const p = new FrameProfiler(2, () => t++)
  const a = p.begin()
  p.mark('prepare')
  p.end()
  const b = p.begin()
  p.mark('abort')
  const c = p.begin()
  p.end()
  assert.equal(p.latest, c)
  assert.equal(p.recordGPU(b, 6), false)
  assert.equal(p.recordGPU(a, 4), true)
  assert.equal(p.sample(a).gpu, 4)
  assert.deepEqual(p.sample(c), { cpu: 1 })
  p.reset()
  assert.equal(p.recordGPU(a, 7), false)
  assert.equal(p.latest, 0)
  assert.equal(p.count, 0)
  assert.deepEqual(p.summary(), {})
  p.begin()
  p.end()
  assert.ok(p.latest > c)
  assert.equal(p.recordGPU(c, 3), false)
})
test('profile storage is bounded and checks phases before recording', () => {
  for (const n of [-1, 0, 4097, 0.5, NaN]) assert.throws(() => new FrameProfiler(n))
  const p = new FrameProfiler(1)
  assert.throws(() => p.mark('test'))
  assert.throws(() => p.end())
  p.begin()
  for (const label of ['', 'cpu', 'gpu', '__proto__', 'a'.repeat(49)])
    assert.throws(() => p.mark(label))
  for (let i = 0; i < 32; i++) p.mark('step.' + i)
  assert.throws(() => p.mark('overflow'))
  p.end()
  assert.equal(Object.keys(p.summary()).length, 33)
})
test('WebGL timer ignores host work, drops disjoint queries and associates completed GPU samples', () => {
  const p = new FrameProfiler(20)
  let busy = true,
    disjoint = false,
    created = 0,
    deleted = 0,
    result = false
  const gl = {
    getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }),
    getParameter: () => disjoint,
    isContextLost: () => false,
    getQuery: () => busy,
    createQuery: () => ({ id: ++created }),
    beginQuery() {
      busy = true
    },
    endQuery() {
      busy = false
    },
    deleteQuery() {
      deleted++
    },
    QUERY_RESULT_AVAILABLE: 3,
    QUERY_RESULT: 4,
    getQueryParameter(q, what) {
      return what === 3 ? result : 1250000
    },
  }
  const timer = new Timer(gl, p)
  function draw() {
    const id = p.begin()
    timer.begin(id)
    p.end()
    timer.end()
    return id
  }
  const host = draw()
  assert.equal(created, 0)
  busy = false
  const thrown = draw()
  disjoint = true
  draw()
  assert.equal(deleted, 1)
  disjoint = false
  const first = draw()
  result = true
  draw()
  assert.equal(p.sample(first).gpu, 1.25)
  assert.equal(p.sample(thrown).gpu, undefined)
  assert.equal(p.sample(host).gpu, undefined)
  result = false
  for (let i = 0; i < 20; i++) draw()
  assert.equal(created - deleted, 6)
  timer.dispose()
  assert.equal(deleted, created)
})
