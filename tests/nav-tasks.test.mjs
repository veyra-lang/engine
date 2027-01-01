import test from 'node:test'
import assert from 'node:assert/strict'
import { createNav, bindNav, navSource } from '@veyra-lang/engine/nav'
import { load } from '@veyra-lang/veyra'
import { dice, dijkstra, randomGrid } from './nav-reference.mjs'

function finish(job, budget) {
  let calls = 0,
    visits = 0
  while (job.status === 'pending') {
    const status = job.step(budget)
    assert.equal(status, job.status)
    assert.ok(job.visited >= visits && job.visited <= visits + budget)
    visits = job.visited
    assert.ok(++calls < 100000)
  }
  assert.equal(job.status, 'done')
  assert.equal(job.step(budget), 'done')
  job.cancel()
  assert.equal(job.status, 'done')
  return visits
}
test('a sliced field agrees with the kernel and reference Dijkstra across weights and budgets', () => {
  const random = dice(3944)
  const nav = createNav()
  const a = nav.vm.arrays
  for (let round = 0; round < 32; round++) {
    const width = 11 + (round % 7),
      depth = 19,
      diagonal = ['never', 'open', 'one', 'always'][round % 4]
    const weight = randomGrid(random, width, depth, 0.22, round % 2 ? 12 : 1)
    const grid = { width, depth, diagonal, weight }
    nav.reset({ width, depth, diagonal })
    weight.forEach((w, i) => nav.set(i, w))
    const targets = weight.flatMap((value, i) => (value && i % 17 === 0 ? [i] : []))
    assert.ok(targets.length)
    const goals = targets.map(nav.centre).reverse()
    goals.push(goals[0])
    const base = nav.snapshot()
    const field = round % 4
    const e = nav.vm.exports
    e.nvFieldClear(field)
    for (const [x, z] of goals) e.nvFieldGoal(field, x, z)
    const count = e.nvFieldFlood(field)
    const hash = nav.hash
    const costs = dijkstra(grid, targets)
    for (const limit of [1, 9, 64, 10000]) {
      nav.restore(base)
      const task = nav.planFlow(field, goals)
      assert.equal(finish(task, limit), count)
      assert.equal(nav.hash, hash)
      for (let i = 0; i < costs.length; i++)
        assert.equal(
          a.nvAway[field * nav.capacity.cells + i],
          costs[i] === Infinity ? -1 : costs[i],
        )
    }
  }
})
test('the previous route stays readable until the new one is complete, including after cancellation', () => {
  const nav = createNav({ width: 48, depth: 32 })
  nav.flow(0, [[47.5, 12.5]])
  const before = nav.steer(0, [12.5, 12.5])
  assert.ok(before.direction[0] > 0.9)
  const job = nav.planFlow(0, [[0.5, 12.5]])
  assert.equal(job.step(24), 'pending')
  assert.deepEqual(nav.steer(0, [12.5, 12.5]), before)
  job.cancel()
  assert.equal(job.step(128), 'cancelled')
  assert.deepEqual(nav.steer(0, [12.5, 12.5]), before)
  const replacement = nav.planFlow(0, [[0.5, 12.5]])
  finish(replacement, 7)
  assert.ok(nav.steer(0, [12.5, 12.5]).direction[0] < -0.9)
  assert.equal(nav.refresh(0), false)
  assert.equal(finish(nav.planFlow(0, []), 1), 0)
  assert.equal(nav.steer(0, [12.5, 12.5]).left, Infinity)
})

test('blocked goal marks survive a refresh and become reachable again', () => {
  const nav = createNav({ width: 18, depth: 18 })
  const target = [15.5, 12.5]
  assert.equal(nav.flow(0, [target]), 324)
  const id = nav.block({ position: target, radius: 0.6 })
  assert.equal(finish(nav.planFlow(0), 9), 0)
  assert.equal(nav.steer(0, [0.5, 0.5]).left, Infinity)
  nav.unblock(id)
  assert.equal(finish(nav.planFlow(0), 13), 324)
  assert.equal(nav.steer(0, target).left, 0)
})
test('map edits, new searches and snapshot restores cannot publish stale results', () => {
  for (const change of [
    n => n.set(60, 0),
    n => n.flow(1, [[3.5, 3.5]]),
    n => n.planFlow(1, []),
    n => n.path([0.5, 0.5], [13.5, 13.5]),
    n => n.restore(n.snapshot()),
    n => n.block({ position: [4.5, 4.5], radius: 1 }),
    n => {
      n.cells.weight[15] = 3
      n.changed()
    },
  ]) {
    const n = createNav({ width: 30, depth: 30 })
    n.flow(0, [[0.5, 0.5]])
    const a = n.vm.arrays.nvAway
    const before = a.slice(0, n.capacity.cells)
    const job = n.planFlow(0, [[29.5, 29.5]])
    job.step(45)
    change(n)
    assert.equal(job.status, 'stale')
    assert.equal(job.step(), 'stale')
    assert.deepEqual(a.subarray(0, n.capacity.cells), before)
  }
})
test('invalid target lists and work budgets leave the live field untouched', () => {
  const nav = createNav()
  nav.flow(0, [[0.5, 0.5]])
  const initial = nav.hash
  for (const goals of [
    null,
    [
      [2, 3],
      [NaN, 5],
    ],
    [[4]],
    [[0, 0], null],
  ]) {
    assert.throws(() => nav.flow(0, goals))
    assert.throws(() => nav.planFlow(0, goals))
    assert.equal(nav.hash, initial)
  }
  const job = nav.planFlow(0)
  const begun = nav.hash
  for (const budget of [NaN, 0, -1, 0.5, 262145]) {
    assert.throws(() => job.step(budget), RangeError)
    assert.equal(nav.hash, begun)
  }
  assert.equal(finish(job, 2048), 4096)
})
test('native rule interface rejects a superseded search or changed grid before touching a field', () => {
  const nav = bindNav(load(navSource('', { cells: 512, fields: 1 })))
  nav.reset({ width: 16, depth: 32 })
  const e = nav.vm.exports
  const token = e.nvFloodBegin(),
    v = nav.version
  e.nvFloodSeed(token, 1)
  assert.equal(e.nvFloodAdvance(token, v, 3), 0)
  assert.equal(e.nvFloodPublish(token, v, 0, 1), -1)
  assert.equal(e.nvFloodAdvance(token, v, 0), -1)
  e.nvChanged()
  assert.equal(e.nvFloodAdvance(token, v, 32), -1)
  assert.equal(e.nvFloodPublish(token, v, 0, 1), -1)
  nav.flow(0, [[4, 2]])
  assert.equal(e.nvFloodAdvance(token, nav.version, 32), -1)
  assert.equal(e.nvFloodPublish(token, nav.version, 0, 1), -1)
})
