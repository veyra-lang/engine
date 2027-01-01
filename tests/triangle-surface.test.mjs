import test from 'node:test'
import assert from 'node:assert/strict'
import { createTriangleSurface } from '@veyra-lang/engine/physics3'
import { createNavMesh } from '@veyra-lang/engine/navmesh'

const down = [0, -4, 0],
  still = [0, 0, 0]
const tri = [0, 0, 0, 4, 0, 0, 0, 0, 4]
const near = (x, y, tol = 1e-7) => assert.ok(Math.abs(x - y) <= tol, x + ' vs ' + y)
function vector(a, b, tol = 1e-7) {
  for (let i = 0; i < 3; i++) near(a[i], b[i], tol)
}
const sum = (a, b, t = 1) => a.map((x, k) => x + t * b[k])
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = a => Math.hypot(...a)
function square(y = 0, slope = 0, r = 10) {
  return [
    -r,
    y + r * slope,
    -r,
    r,
    y - r * slope,
    -r,
    r,
    y - r * slope,
    r,
    -r,
    y + r * slope,
    -r,
    r,
    y - r * slope,
    r,
    -r,
    y + r * slope,
    r,
  ]
}

test('two-sided faces, edges, corners and starting overlap have distinct witnesses', () => {
  const floor = createTriangleSurface({ positions: tri })
  const top = floor.sweepSphere([1, 2, 1], down, 0.5)
  assert.equal(top.feature, 'face')
  near(top.fraction, 0.375)
  vector(top.point, [1, 0, 1])
  vector(top.normal, [0, 1, 0])
  const below = floor.sweepSphere([1, -2, 1], [0, 4, 0], 0.5)
  vector(below.normal, [0, -1, 0])
  const edge = floor.sweepSphere([-0.3, 2, 1], down, 0.5)
  assert.equal(edge.feature, 'edge')
  vector(edge.normal, [-0.6, 0.8, 0])
  vector(edge.point, [0, 0, 1])
  near(edge.fraction, 0.4)
  const vertex = floor.sweepSphere([-0.3, 2, -0.4], down, Math.sqrt(0.5))
  assert.equal(vertex.feature, 'vertex')
  vector(vertex.center, [-0.3, 0.5, -0.4])
  vector(vertex.point, [0, 0, 0])
  const inPlane = floor.sweepSphere([-1, 0, 0.75], [2, 0, 0], 0.1)
  near(inPlane.fraction, 0.45)
  assert.equal(inPlane.feature, 'edge')
  assert.equal(floor.sweepSphere([-2, 1, -1], down, 0.5), null)
  const overlap = floor.sweepSphere([1, 0.1, 0.5], still, 0.5)
  near(overlap.depth, 0.4)
  assert.equal(overlap.fraction, 0)
  assert.equal(floor.sweepSphere([1, 0.5, 0.5], [0, 1, 0], 0.5), null)
  assert.equal(floor.ray([1, 2, 1], [0, -1, 0]), null)
  near(floor.ray([1, 2, 1], down).distance, 2)
  const tiny = floor.sweepSphere([-0.000003, 250000, -0.000004], [0, -500000, 0], 0.00001)
  assert.equal(tiny.feature, 'vertex')
  near(tiny.center[1], Math.sqrt(75) * 1e-6, 2e-10)
})

test('sphere sweeps agree with an independent convex distance search over random triangles', () => {
  let seed = 996
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  const vec = (r = 1) => [rand() * 2 * r - r, rand() * 2 * r - r, rand() * 2 * r - r]
  let hits = 0
  for (let i = 0; i < 400; i++) {
    const a = vec(2),
      b = vec(2),
      c = vec(2)
    const origin = vec(2),
      delivery = vec(2),
      v = sum(delivery, origin, -1)
    const radius = 0.08 + rand() * 0.64
    const result = createTriangleSurface({ positions: [...a, ...b, ...c] }).sweepSphere(
      origin,
      v,
      radius,
    )
    const e = sum(b, a, -1),
      f = sum(c, a, -1)
    const ee = dot(e, e),
      ff = dot(f, f),
      ef = dot(e, f),
      det = ee * ff - ef * ef
    const coords = [
      [a, b],
      [b, c],
      [c, a],
    ]
    const distance = t => {
      const p = sum(origin, v, t),
        r = sum(p, a, -1)
      const x = (ff * dot(e, r) - ef * dot(f, r)) / det
      const y = (ee * dot(f, r) - ef * dot(e, r)) / det
      if (x >= 0 && y >= 0 && x + y <= 1) return norm(sum(sum(r, e, -x), f, -y))
      return Math.min(
        ...coords.map(([l, m]) => {
          const d = sum(m, l, -1),
            relative = sum(p, l, -1)
          const along = Math.max(0, Math.min(1, dot(relative, d) / dot(d, d)))
          return norm(sum(relative, d, -along))
        }),
      )
    }
    let lo = 0,
      hi = 1
    for (let k = 0; k < 62; k++) {
      const a = (lo * 2 + hi) / 3,
        b = (lo + hi * 2) / 3
      if (distance(a) < distance(b)) hi = b
      else lo = a
    }
    if (distance((lo + hi) / 2) > radius + 1e-8) {
      assert.equal(result, null)
      continue
    }
    assert.ok(result, 'miss at ' + i)
    hits++
    lo = 0
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2
      if (distance(mid) < radius) hi = mid
      else lo = mid
    }
    near(result.fraction, hi, 1e-6)
    near(norm(result.normal), 1)
    near(norm(sum(result.center, result.point, -1)), radius - result.depth, 1e-6)
  }
  assert.ok(hits > 75)
})

test('rests on seams, ricochets without tunnelling, and stops at a bounded impact count', () => {
  const positions = [...square(), ...square(3)]
  const s = createTriangleSurface({ positions })
  positions.fill(100)
  const start = { radius: 0.25, velocity: [0, -600, 0], position: [0, 1, 0] }
  const impact = s.stepSphere(start, 1 / 60, { gravity: still })
  near(impact.position[1], 0.25)
  assert.equal(impact.contacts[0].face, 0)
  assert.deepEqual(start.position, [0, 1, 0])
  const bounce = s.stepSphere(start, 1 / 60, { gravity: still, restitution: 1 })
  assert.equal(bounce.contacts.length, 4)
  near(bounce.velocity[1], -600)
  near(bounce.position[1], 1, 2e-7)
  const limited = s.stepSphere(start, 1 / 60, { gravity: still, restitution: 1, maxHits: 2 })
  assert.ok(limited.remaining > 0)
  assert.equal(limited.contacts.length, 2)
  assert.ok(limited.position[1] < 2.75)
  let ball = { position: [-0.7, 1, -0.7], velocity: [1, 0, 1], radius: 0.1 }
  for (let i = 0; i < 240; i++) ball = s.stepSphere(ball, 1 / 120)
  near(ball.position[1], 0.1)
  near(ball.velocity[0], 5 / 7)
  near(ball.velocity[2], 5 / 7)
  near(ball.spin[0], 50 / 7)
  near(ball.spin[2], -50 / 7)
})
test('a solid sphere rolls down a slope with the expected 5/7 acceleration, supported by the same mesh as walkers', () => {
  const positions = square(0, 0.4)
  const data = { positions, indices: Array.from({ length: 6 }, (_, i) => i) }
  const s = createTriangleSurface(data)
  const nav = createNavMesh(data)
  const len = Math.hypot(1, 0.4),
    r = 0.32
  let ball = { position: [(r * 0.4) / len, r / len, 0], radius: r }
  for (let i = 0; i < 120; i++) ball = s.stepSphere(ball, 1 / 120)
  near(norm(ball.velocity), (((9.81 * 0.4) / len) * 5) / 7, 1e-5)
  near(norm(ball.spin) * r, norm(ball.velocity), 1e-5)
  const x = ball.position[0] - (r * 0.4) / len,
    y = ball.position[1] - r / len
  near(y, nav.locate([x, y, 0]).point[1], 1e-6)
})
test('nonfinite vectors and malformed surfaces never return poisoned state', () => {
  assert.throws(() => createTriangleSurface({ positions: tri, indices: [1, 2, 3] }))
  assert.throws(() => createTriangleSurface({ positions: Array(9).fill(7) }))
  const s = createTriangleSurface({ positions: tri })
  for (const bad of [0, -1, Infinity, NaN, 1e-10])
    assert.throws(() => s.sweepSphere(still, down, bad))
  assert.throws(() => s.sweepSphere(still, [0.1, NaN, 1], 0.3))
  for (const opt of [{ friction: -1 }, { maxHits: 65 }, { maxHits: 0.2 }, { restitution: 2 }])
    assert.throws(() => s.stepSphere({ position: still, radius: 0.75 }, 1 / 60, opt))
})
