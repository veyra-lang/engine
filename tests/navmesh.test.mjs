import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { createNavMesh, bindNavMesh, navMeshSource } from '@veyra-lang/engine/navmesh'

function field() {
  const positions = [],
    indices = []
  // Deliberately duplicate seam vertices as in real material splits.
  function deck(x, z, y = 0, h = y, reverse = false) {
    const i = positions.length / 3
    positions.push(x, y, z, x, y, z + 1, x + 1, h, z, x + 1, h, z + 1)
    indices.push(i, i + 1, i + 2, i + 1, reverse ? i + 3 : i + 2, reverse ? i + 2 : i + 3)
  }
  return { deck, positions, indices }
}
function road() {
  const f = field()
  for (let x = 0; x < 8; x++)
    f.deck(x, 2, Math.max(0, Math.min(2, x - 2)), Math.max(0, Math.min(2, x - 1)), (x & 1) !== 0)
  for (let z = 0; z < 6; z++) f.deck(6, z)
  return f
}
const near = (x, y, tol = 1e-7) => assert.ok(Math.abs(x - y) <= tol, x + ' vs ' + y)
const sample = (nav, points) => {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    const count = Math.ceil(Math.hypot(...b.map((x, k) => x - a[k])) * 20)
    for (let j = 0; j <= count; j++) {
      const pos = a.map((v, k) => v + (b[k] - v) * (j / count))
      assert.ok(nav.locate(pos, 1e-6), 'off surface ' + pos)
    }
  }
}
test('the same XZ coordinate can be on the road or bridge, with no jump between floors', () => {
  const { positions, indices } = road()
  const nav = createNavMesh({ positions, indices })
  const low = [6.25, 0, 2.35],
    high = [6.25, 2, 2.35]
  assert.notEqual(nav.locate(low).face, nav.locate(high).face)
  assert.equal(nav.locate([6.25, 1, 2.35]), null)
  assert.equal(nav.path(low, high), null)
  const start = [0.125, 0.12, 2.5],
    end = [7.75, 2.1, 2.5]
  const p = nav.path(start, end)
  assert.equal(p.smoothed, true)
  assert.deepEqual(p.points, [
    [0.125, 0, 2.5],
    [2, 0, 2.5],
    [4, 2, 2.5],
    [7.75, 2, 2.5],
  ])
  near(p.length, 5.625 + Math.sqrt(8))
  sample(nav, p.points)
  assert.deepEqual(nav.path([6.5, 0, 0.5], [6.5, 0, 5.5]).points, [
    [6.5, 0, 0.5],
    [6.5, 0, 5.5],
  ])
  assert.equal(nav.path(start, end, { maxSnap: 0.03 }), null)
  assert.equal(nav.path(start, end, { minWidth: 1.05 }), null)
  assert.equal(createNavMesh({ positions, indices, maxSlope: 44 }).path(start, end), null)
  assert.equal(createNavMesh({ positions, indices, weld: false }).path(start, end), null)
  const original = nav.path(start, end)
  positions.fill(666)
  indices.fill(1)
  assert.deepEqual(nav.path(start, end), original)
})
test('edits update the next route, reopen the original corridor and keep a separate VM independent', () => {
  const data = road(),
    nav = createNavMesh(data)
  const vm = load(navMeshSource('', { faces: 40 })),
    other = bindNavMesh(vm, data)
  const start = [1.1, 0.02, 2.5],
    end = [7.75, 2.1, 2.5]
  const direct = nav.path(start, end)
  assert.deepEqual(other.path(start, end), direct)
  const id = direct.faces[5]
  assert.equal(nav.setCost(id, 0), true)
  assert.equal(nav.setCost(id, 0), false)
  assert.equal(nav.path(start, end), null)
  assert.equal(other.cost(id), 1)
  assert.equal(nav.revision, 1)
  nav.reset()
  const p = nav.path(start, end)
  assert.equal(p.revision, 2)
  assert.deepEqual(p.points, direct.points)
  assert.deepEqual(p.faces, direct.faces)
  const shortest = other.path(start, end, { straight: false })
  vm.exports.nmGeneration.value = 2000000000
  assert.deepEqual(other.path(start, end, { straight: false }), shortest)
  assert.equal(vm.exports.nmGeneration.value, 1)
})
test('shortens a U-shaped corridor without walking over the missing middle', () => {
  const f = field()
  for (let x = 0; x < 6; x++) for (let z = 0; z < 7; z++) if (!z || x === 0 || x === 5) f.deck(x, z)
  const nav = createNavMesh(f)
  const route = nav.path([0.5, 0, 6.5], [5.5, 0, 6.5])
  assert.ok(route.smoothed)
  sample(nav, route.points)
  assert.deepEqual(route.points, [
    [0.5, 0, 6.5],
    [1, 0, 1],
    [5, 0, 1],
    [5.5, 0, 6.5],
  ])
  near(route.length, 2 * Math.hypot(0.5, 5.5) + 4)
})
test('weighted and obstructed routes agree with an independent search, including every returned segment', () => {
  let state = 7
  const random = () => ((state = (Math.imul(1664525, state) + 1013904223) | 0) >>> 0) / 4294967296
  const N = 10,
    f = field()
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) f.deck(x, z, x * 0.031, (x + 1) * 0.031, random() > 0.5)
  const count = N * N * 2
  const centres = Array.from({ length: count }, (_, i) => {
    const x = (Math.floor(i / 2) % N) + (i % 2 ? 2 / 3 : 1 / 3)
    return [x, 0.031 * x, Math.floor(i / 2 / N) + (i % 2 ? 2 / 3 : 1 / 3)]
  })
  const costs = Array.from({ length: count }, () => 1)
  // Build neighbours analytically, independently of the engine's edge map.
  function edges(i) {
    const col = Math.floor(i / 2) % N,
      row = Math.floor(i / (2 * N)),
      out = [i ^ 1]
    if (!(i % 2)) {
      if (col > 0) out.push(i - 1)
      if (row > 0) out.push(i - 2 * N + 1)
    } else {
      if (col < N - 1) out.push(i + 1)
      if (row < N - 1) out.push(i + 2 * N - 1)
    }
    return out
  }
  function shortest(a, b) {
    const d = Array(count).fill(Infinity),
      seen = new Set()
    d[a] = 0
    for (;;) {
      let next = -1
      for (let i = 0; i < count; i++)
        if (!seen.has(i) && d[i] < (next < 0 ? Infinity : d[next])) next = i
      if (next === -1 || next === b) return d[b]
      seen.add(next)
      for (const j of edges(next))
        if (costs[j] && !seen.has(j)) {
          const dx = centres[next][0] - centres[j][0]
          const dz = centres[next][2] - centres[j][2]
          const distance = Math.hypot(dx, 0.031 * dx, dz)
          d[j] = Math.min(d[j], d[next] + (distance * (costs[j] + costs[next])) / 2)
        }
    }
  }
  const nav = createNavMesh({ ...f, costs })
  let reached = 0
  for (let k = 0; k < 125; k++) {
    const a = Math.floor(random() * count),
      b = Math.floor(random() * count)
    for (let i = 0; i < count; i++) {
      costs[i] = i === a || i === b ? 1 : random() < 0.14 ? 0 : 1 + Math.floor(random() * 5)
      nav.setCost(i, costs[i])
    }
    const p = nav.path(centres[a], centres[b])
    const expected = shortest(a, b)
    if (!Number.isFinite(expected)) {
      assert.equal(p, null)
      continue
    }
    reached++
    near(p.cost, expected, 1e-4)
    assert.equal(p.faces[0], a)
    assert.equal(p.faces.at(-1), b)
    assert.ok(p.faces.every(id => costs[id] > 0))
    for (let j = 1; j < p.faces.length; j++) assert.ok(edges(p.faces[j - 1]).includes(p.faces[j]))
    sample(nav, p.points)
  }
  assert.ok(reached > 55)
})
test('rejects bad topology and malformed data. Triangle soup works without explicit indices', () => {
  const flat = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1]
  const nav = createNavMesh({ positions: flat })
  assert.equal(nav.sharedEdges, 1)
  assert.equal(nav.faces, 2)
  const exact = [0.3, 0, 0.25]
  assert.deepEqual(nav.path(exact, exact).points, [exact])
  for (const opts of [
    { positions: [] },
    { positions: [0, 0, 1] },
    { positions: [...flat, 1] },
    { positions: [...flat, NaN, 0, 0] },
    { positions: flat, indices: [0, 1, 4.5] },
    { positions: flat, indices: [0, 1, 6] },
    { positions: flat, costs: [1, NaN] },
    { positions: flat, costs: [1] },
    { positions: flat, maxSlope: 90 },
    { positions: flat, indices: [0, 1, 2, 1, 2, 5, 2, 1, 0] },
    { positions: flat, indices: [0, 1, 2, 0, 1, 2] },
    { positions: new Float32Array(9) },
  ])
    assert.throws(() => createNavMesh(opts))
  for (const bad of [-1, 2, null, NaN]) assert.throws(() => nav.cost(bad))
  for (const bad of [0.2, -1, 65, NaN, Infinity]) assert.throws(() => nav.setCost(0, bad))
  assert.throws(() => nav.path([NaN, 0, 1], [1, 0, 0]))
  assert.throws(() => nav.path([0, 0, 1], [1, 0, 0], { minWidth: -1 }))
  assert.throws(() => navMeshSource('', { faces: 262145 }))
  assert.throws(() => navMeshSource('', { typo: 2 }))
})

test('diagonal travel through 64 shared vertices takes the straight surface path until a gate closes', () => {
  const f = field(),
    n = 64
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) f.deck(i, j)
  const nav = createNavMesh(f)
  const a = [0.125, 0, 0.125],
    b = [n - 0.125, 0, n - 0.125]
  const direct = nav.path(a, b)
  assert.equal(direct.method, 'direct')
  assert.deepEqual(direct.points, [a, b])
  near(direct.length, Math.SQRT2 * (n - 0.25))
  assert.equal(nav.path(a, b, { straight: false }).method, 'astar')
  const id = (32 * n + 32) * 2
  nav.setCost(id, 0)
  const detour = nav.path(a, b)
  assert.equal(detour.method, 'astar')
  assert.ok(!detour.faces.includes(id))
  sample(nav, detour.points)
  nav.setCost(id, 2)
  assert.equal(nav.path(a, b).method, 'astar')
  nav.reset()
  assert.deepEqual(nav.path(b, a).points, [b, a])
})
