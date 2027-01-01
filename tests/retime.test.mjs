import test from 'node:test'
import assert from 'node:assert/strict'
import {
  retimeTrack,
  readTrack,
  trackSource,
  trackFrame,
  maxFrame,
} from '@veyra-lang/engine/motion'
import { load } from '@veyra-lang/veyra'

const sample = times =>
  readTrack({
    mode: 'pingpong',
    keys: times.map((frame, i) => ({
      frame,
      x: i,
      y: -i,
      z: i * 0.25,
      ease: i % 2 ? 'linear' : 'smooth',
    })),
  })
function* choose(n, last, previous = 0) {
  if (n === 0) {
    yield [last]
    return
  }
  for (let k = previous + 1; k <= last - n; k++)
    for (const tail of choose(n - 1, last, k)) yield [k, ...tail]
}
test('every retimed key has a distinct tick and minimum total squared timing error on exhaustively enumerated small clocks', () => {
  let count = 0
  for (let n = 0; n <= 5; n++) {
    for (let last = n + 1; last <= 9; last++) {
      for (const head of choose(n, last)) {
        const input = sample([0, ...head])
        for (let end = n + 1; end <= 10; end++) {
          const result = retimeTrack(input, end)
          const ticks = result.keys.map(k => k.frame)
          const cost = list => list.reduce((sum, x, i) => sum + (x * last - end * head[i]) ** 2, 0)
          assert.equal(ticks[0], 0)
          assert.equal(ticks.at(-1), end)
          assert.ok(ticks.every((v, i) => i === 0 || ticks[i - 1] < v))
          const best = cost(ticks.slice(1))
          for (const candidate of choose(n, end)) assert.ok(best <= cost(candidate))
          count++
        }
      }
    }
  }
  assert.ok(count > 2800)
})
test('retiming leaves the original positions, curves, values and reversal unchanged', () => {
  const original = sample([0, 10, 27, 29, 50, 101])
  const exact = structuredClone(original)
  const next = retimeTrack(original, 303)
  assert.deepEqual(original, exact)
  assert.deepEqual(
    next.keys.map(k => k.frame),
    [0, 30, 81, 87, 150, 303],
  )
  const a = load(trackSource(original)),
    b = load(trackSource(next))
  for (let tick = 0; tick <= 202; tick++) {
    assert.equal(trackFrame(original, tick) * 3, trackFrame(next, tick * 3))
    for (const axis of ['x', 'y', 'z']) {
      const name = 'Motion_' + axis + '_at'
      const delta = Math.abs(a.exports[name](tick / 120) - b.exports[name]((tick * 3) / 120))
      assert.ok(delta < 1e-4, 'posed key drift ' + delta)
    }
  }
  next.keys[1].x = 66
  assert.deepEqual(original, exact)
})
test('the full 64-key budget can fit into 63 ticks and out-of-range data fails before editing', () => {
  const initial = sample([...Array.from({ length: 63 }, (_, i) => i), maxFrame])
  assert.deepEqual(
    retimeTrack(initial, 63).keys.map(v => v.frame),
    Array.from({ length: 64 }, (_, i) => i),
  )
  for (const n of [62, NaN, -1, Infinity, maxFrame + 1, 62.1])
    assert.throws(() => retimeTrack(initial, n))
  assert.throws(() => retimeTrack({ mode: 'loop', keys: [{ frame: 0 }, , { frame: 2 }] }, 120))
})
