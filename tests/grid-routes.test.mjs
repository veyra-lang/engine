import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { createNav } from '@veyra-lang/engine/nav'
import { routesSource, createRouteGrid, bindRoutes } from '@veyra-lang/engine/routes'
function distances(w, h, map, from) {
  const dist = new Int32Array(w * h).fill(-1),
    work = new Int32Array(w * h)
  if (!map[from]) return dist
  dist[from] = 0
  work[0] = from
  let end = 1
  for (let j = 0; j < end; j++) {
    const i = work[j]
    function add(a) {
      if (map[a] && dist[a] === -1) {
        dist[a] = dist[i] + 1
        work[end++] = a
      }
    }
    if (i % w) add(i - 1)
    if ((i % w) + 1 < w) add(i + 1)
    add(i - w)
    add(i + w)
  }
  return dist
}
function check(grid, map, from, to, distance) {
  const result = grid.cellPath(from, to)
  assert.equal(result?.length ?? 0, distance + 1, [grid.width, grid.depth, from, to].join('/'))
  if (distance < 0) return
  assert.equal(result[0], from)
  assert.equal(result.at(-1), to)
  const n = grid.width
  for (let k = 1; k < result.length; k++) {
    const a = result[k - 1],
      b = result[k]
    assert.ok(
      map[b] && Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n)) === 1,
    )
  }
}
test('every endpoint pair on every 3 by 3 occupancy pattern agrees with BFS', () => {
  const grid = createRouteGrid({ width: 3, depth: 3 })
  for (let layout = 0; layout < 512; layout++) {
    const map = Array.from({ length: 9 }, (_, i) => (layout >>> i) & 1)
    map.forEach((n, i) => grid.set(i, n))
    assert.equal(grid.prepareRoutes(), true)
    for (let start = 0; start < 9; start++) {
      const dist = distances(3, 3, map, start)
      for (let goal = 0; goal < 9; goal++) check(grid, map, start, goal, dist[goal])
    }
  }
})
test('full uncompressed paths stay optimal in corridors, narrow grids and 200 weighted-uniform obstacle layouts', () => {
  let seed = 18
  const pick = n =>
    Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * n)
  const grid = createRouteGrid()
  for (let rep = 0; rep < 205; rep++) {
    const w = rep === 0 ? 1 : pick(43) + 1,
      h = rep === 1 ? 1 : pick(46) + 1
    const plain = 1 + pick(64)
    const probability = pick(50)
    const map = Array.from({ length: w * h }, () => (pick(100) < probability ? 0 : plain))
    grid.reset({ width: w, depth: h, diagonal: 'never' })
    map.forEach((n, k) => grid.set(k, n))
    assert.ok(grid.prepareRoutes())
    for (let j = 0; j < 22; j++) {
      const start = pick(w * h),
        goal = pick(w * h)
      check(grid, map, start, goal, distances(w, h, map, start)[goal])
    }
  }
})
test('map changes suspend shortcuts, restore reinstates the right table and mixed prices use normal A*', () => {
  const r = bindRoutes(load(routesSource('', { cells: 256, fields: 1, points: 16, blockers: 4 })))
  r.draw(['........', '........', '........'], { diagonal: 'never' })
  assert.equal(r.prepareRoutes(), true)
  const before = r.snapshot()
  assert.equal(r.routeBytes, 256 * 20)
  assert.equal(r.cellPath(8, 15).length, 8)
  r.set(11, 24)
  assert.equal(r.routesReady, false)
  assert.equal(r.prepareRoutes(), false)
  assert.equal(r.cellPath(8, 15).length, 10)
  r.restore(before)
  assert.ok(r.routesReady)
  assert.equal(r.cellPath(8, 15).length, 8)
  const id = r.block({ position: [3.5, 1.5], radius: 0.13 })
  assert.equal(r.routesReady, false)
  assert.equal(r.cellPath(8, 15).length, 10)
  assert.equal(r.prepareRoutes(), true)
  assert.equal(r.cellPath(8, 15).length, 10)
  r.unblock(id)
  assert.equal(r.routesReady, false)
  r.cells.floor[10] = 3
  r.changed()
  assert.equal(r.prepareRoutes(), false)
  assert.equal(r.cellPath(8, 15).length, 10)
  r.reset({ width: 8, depth: 3, diagonal: 'always' })
  assert.equal(r.prepareRoutes(), false)
  assert.equal(r.cellPath(0, 9).length, 2)
  assert.throws(() => r.cellPath(0, 25))
})
test('discrete paths do not snap blocked endpoints and invalidate a competing flow once the heap is claimed', () => {
  for (const grid of [createNav({ diagonal: 'never' }), createRouteGrid()]) {
    grid.set(9, 0)
    grid.prepareRoutes?.()
    const pending = grid.planFlow(0, [[2.5, 3.5]])
    pending.step(5)
    assert.equal(grid.cellPath(9, 88), null)
    assert.equal(pending.status, 'pending')
    const first = grid.cellPath(1, 8)
    assert.equal(pending.status, 'stale')
    assert.ok(first instanceof Int32Array)
    grid.cellPath(0, 30)
    assert.deepEqual([...first], [1, 2, 3, 4, 5, 6, 7, 8])
  }
})
