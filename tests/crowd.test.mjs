import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { bindCrowd, createCrowd, crowdSource } from '@veyra-lang/engine/crowd'

function validate(c) {
  const { x, z, radius: r, alive } = c.lanes
  for (let i = 0; i < c.count; i++)
    if (alive[i]) {
      assert.ok(c.nav.open(c.nav.cell(x[i], z[i])))
      for (let j = 0; j < i; j++)
        if (alive[j]) {
          const d = Math.hypot(x[i] - x[j], z[i] - z[j])
          assert.ok(d >= r[i] + r[j] - 0.00001, 'overlap at ' + c.tick)
        }
    }
}
function crossing(perSide) {
  const c = createCrowd({ width: 20, depth: 12 })
  c.nav.flow(0, [[18.5, 5.5]])
  c.nav.flow(1, [[1.5, 5.5]])
  for (let i = 0; i < perSide; i++)
    for (let field = 0; field < 2; field++)
      c.add([field ? 17.5 - (i % 4) : 2.5 + (i % 4), 5.5 + Math.floor(i / 4) * 0.68], {
        field,
        radius: 0.26,
        speed: 2,
      })
  return c
}

test('two head-on flows pass without overlapping or swapping bodies, then fan out at the goal', () => {
  for (const perSide of [1, 20]) {
    const c = crossing(perSide)
    for (let t = 0; t < 850; t++) {
      c.step()
      validate(c)
    }
    for (let i = 0; i < c.count; i++) assert.ok(i % 2 ? c.lanes.x[i] < 6 : c.lanes.x[i] > 14)
  }
})

test('walkers handle a narrow doorway, stationary agents and an invalidated field', () => {
  const c = createCrowd()
  c.nav.draw([
    '.......#........',
    '.......#........',
    '.......#........',
    '................',
    '.......#........',
    '.......#........',
    '.......#........',
  ])
  c.nav.flow(0, [[14.5, 3.5]])
  c.add([4.5, 3.5], { speed: 0 })
  c.add([1.5, 3.5], { speed: 2 })
  for (let t = 0; t < 580; t++) {
    c.step()
    validate(c)
  }
  assert.deepEqual(c.position(0), [4.5, 3.5])
  assert.ok(c.position(1)[0] > 13)
  c.nav.set(1, 0)
  const hash = c.nav.hash
  assert.throws(() => c.step(), /Refresh/)
  assert.equal(c.nav.hash, hash)
  c.nav.refresh(0)
  c.step()
  assert.equal(c.tick, 581)
})

test('agent ids, decisions and velocities replay bit for bit from a mid-crossing snapshot', () => {
  const c = crossing(6)
  for (let t = 0; t < 175; t++) c.step()
  const saved = c.nav.snapshot()
  const resume = () => {
    c.route(2, 1, 1.2)
    for (let t = 0; t < 140; t++) c.step()
    return c.nav.hash
  }
  const first = resume()
  c.clear()
  assert.equal(c.count, 0)
  c.nav.restore(saved)
  assert.equal(c.tick, 175)
  assert.equal(c.count, 12)
  assert.equal(resume(), first)
})

test('custom capacities, blocked spawns, duplicate positions and stale handles fail before motion', () => {
  const c = bindCrowd(load(crowdSource('', { cells: 64, agents: 2, fields: 1 })))
  c.nav.reset({ width: 8, depth: 8 })
  c.nav.set(9, 0)
  c.nav.flow(0, [[7.5, 7.5]])
  assert.equal(c.capacity, 2)
  const a = c.add([0.5, 0.5])
  const before = c.nav.hash
  for (const p of [
    [1.5, 1.5],
    [-1, -1],
    [0.51, 0.51],
    [Infinity, 1],
  ])
    assert.throws(() => c.add(p))
  assert.throws(() => c.add([3, 1], { radius: 0.6 }))
  assert.throws(() => c.route(a, 7))
  assert.throws(() => c.route(a, 0, 70))
  assert.equal(c.nav.hash, before)
  c.add([3, 1])
  assert.throws(() => c.add([5, 5]))
  c.remove(a)
  assert.throws(() => c.remove(a))
  assert.equal(c.add([6.5, 5.5]), a)
  c.step()
  assert.throws(() => crowdSource('', { agents: Infinity }))
})

test('neighbour work stays local for a thousand uniformly spaced walkers', () => {
  const c = createCrowd({ width: 96, depth: 64 })
  c.nav.flow(0, [[93.5, 32.5]])
  for (let i = 0; i < 1024; i++) c.add([1 + (i % 32) * 1.25, 2 + Math.floor(i / 32) * 1.25])
  for (let t = 0; t < 6; t++) {
    c.step()
    assert.ok(c.pairs < 5 * c.count)
  }
  validate(c)
})
