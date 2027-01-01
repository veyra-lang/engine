// Shorten a triangle corridor in XZ, then restore its height at each shared
// edge so a straight line across the plan still follows ramps and crests.
const area = (a, b, c) => (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
const same = (a, b) => a[0] === b[0] && a[2] === b[2]
export const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
const lerp = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const middle = gate => lerp(gate.left, gate.right, 0.5)

function corners(gates) {
  const end = gates.length - 1
  const points = [{ i: 0, point: gates[0].left }]
  let origin = points[0].point,
    left = origin,
    right = origin,
    l = 0,
    r = 0
  // A repeated fan of collinear portals can force a restart at almost
  // every edge. The midpoint corridor remains a valid linear-time fallback.
  let budget = 8 * gates.length
  for (let i = 1; i <= end; i++) {
    if (--budget === 0) return null
    const a = gates[i].left,
      b = gates[i].right
    if (area(origin, right, b) >= 0) {
      if (same(origin, right) || area(origin, left, b) < 0 || same(left, b)) {
        right = b
        r = i
      } else {
        if (l <= points.at(-1).i) return null
        points.push({ i: l, point: left })
        origin = right = left
        i = r = l
        continue
      }
    }
    if (area(origin, left, a) <= 0) {
      if (same(origin, left) || area(origin, right, a) > 0 || same(right, a)) {
        left = a
        l = i
      } else {
        if (r <= points.at(-1).i) return null
        points.push({ i: r, point: right })
        origin = left = right
        i = l = r
      }
    }
  }
  if (points.at(-1).i !== end) points.push({ i: end, point: gates[end].left })
  return points
}

// Parametric intersection in the walking plane. Handle a collinear gate by
// taking its first reachable point instead of dividing by a near-zero area.
export function cross(a, b, { left: p, right: q }, previous) {
  const x = b[0] - a[0],
    z = b[2] - a[2],
    u = q[0] - p[0],
    v = q[2] - p[2]
  const h = p[0] - a[0],
    k = p[2] - a[2]
  const d = x * v - z * u
  const eps = 1e-9
  let t, s
  if (Math.abs(d) > 1e-14 * (Math.abs(x * v) + Math.abs(z * u))) {
    t = (h * v - k * u) / d
    s = (h * z - k * x) / d
  } else {
    const len = x * x + z * z
    if (len === 0) t = 0
    else {
      const start = (h * x + k * z) / len
      const stop = start + (u * x + v * z) / len
      t = Math.max(previous, Math.min(start, stop))
    }
    s = ((x * t - h) * u + (z * t - k) * v) / (u * u + v * v)
  }
  if (t < previous - eps || t > 1 + eps || s < -eps || s > 1 + eps) return null
  const point = lerp(p, q, Math.max(0, Math.min(1, s)))
  const error = Math.hypot(point[0] - a[0] - t * x, point[2] - a[2] - t * z)
  if (!(error <= eps * Math.max(1, Math.hypot(x, z)))) return null
  return { t, point }
}
function shorten(portals, direct) {
  const way = direct
    ? [
        { i: 0, point: portals[0].left },
        { i: portals.length - 1, point: portals.at(-1).left },
      ]
    : corners(portals)
  if (!way) return null
  const result = [way[0].point]
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1],
      b = way[i]
    let last = 0
    for (let j = a.i + 1; j < b.i; j++) {
      const hit = cross(a.point, b.point, portals[j], last)
      if (!hit) return null
      last = hit.t
      result.push(hit.point)
    }
    result.push(b.point)
  }
  return result
}
export function follow(portals, direct = false) {
  const full = shorten(portals, direct)
  const path = full ?? portals.map(middle)
  const points = []
  let length = 0
  for (const c of path) {
    const b = points.at(-1)
    if (b && distance(b, c) < 1e-10) continue
    if (points.length > 1) {
      const a = points.at(-2)
      const span = distance(a, c)
      if (span > 0) {
        const t = distance(a, b) / span
        if (t <= 1 && distance(b, lerp(a, c, t)) < 1e-9) {
          length -= distance(a, b)
          points.pop()
        }
      }
    }
    if (points.length) length += distance(points.at(-1), c)
    points.push(c)
  }
  return { points, length, smoothed: !!full }
}
