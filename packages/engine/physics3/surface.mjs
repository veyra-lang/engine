// Static triangle collision, independent of the rigid-body pair and joint
// tables. An analytic sweep covers the face, three edges and three points.
import { buildTree, traverse } from '../render/hierarchy.mjs'
import { triangles, point } from '../render/triangles.mjs'

function radiusOf(radius) {
  if (!Number.isFinite(radius) || radius < 1e-6 || radius > 1e5)
    throw RangeError('Use a positive radius from 0.000001 to 100000.')
  return radius
}
function surfaceData(positions, indices) {
  const { xyz, corners, faces } = triangles(positions, indices)
  const boxes = new Float64Array(6 * faces),
    normals = new Float64Array(3 * faces)
  let valid = 0
  for (let f = 0; f < faces; f++) {
    const i = 3 * f,
      a = 3 * corners[i],
      b = 3 * corners[i + 1],
      c = 3 * corners[i + 2]
    for (let j = 0; j < 3; j++) {
      boxes[6 * f + j] = Math.min(xyz[a + j], xyz[b + j], xyz[c + j])
      boxes[6 * f + j + 3] = Math.max(xyz[a + j], xyz[b + j], xyz[c + j])
    }
    const u = xyz[b] - xyz[a],
      v = xyz[b + 1] - xyz[a + 1],
      w = xyz[b + 2] - xyz[a + 2]
    const p = xyz[c] - xyz[a],
      q = xyz[c + 1] - xyz[a + 1],
      r = xyz[c + 2] - xyz[a + 2]
    const x = v * r - w * q,
      y = w * p - u * r,
      z = u * q - v * p
    const n = Math.hypot(x, y, z)
    if (n < 1e-14) continue
    normals[i] = x / n
    normals[i + 1] = y / n
    normals[i + 2] = z / n
    valid++
  }
  if (!valid) throw RangeError('A surface needs a non-degenerate triangle.')
  const tree = buildTree(boxes, faces, 8, 2 ** Math.ceil(Math.log2(Math.max(1, faces / 8))))
  return { tree, xyz, corners, faces, normals }
}

// Project onto the velocity first. This avoids a subtraction of squared
// world-scale distances when a fast, tiny ball approaches a vertex.
function enter(x, y, z, u, v, w, r, probe) {
  const d = x * x + y * y + z * z
  const speed = u * u + v * v + w * w
  const along = x * u + y * v + z * w
  const c = d - r * r
  const epsilon = r * r * 1e-12
  if (c <= epsilon) return c < -epsilon || along < 0 || probe ? 0 : Infinity
  if (along >= 0 || speed === 0) return Infinity
  const t = -along / speed
  x += t * u
  y += t * v
  z += t * w
  const remainder = r * r - (x * x + y * y + z * z)
  if (remainder < -epsilon) return Infinity
  return c / (Math.sqrt(speed * Math.max(0, remainder)) - along)
}

function sweep(data, origin, delta, radius) {
  const { tree, xyz, corners, normals } = data
  const [x, y, z] = origin,
    [u, v, w] = delta
  const probe = u === 0 && v === 0 && w === 0
  let time = Infinity,
    hit = null,
    depth = -1
  let nx, ny, nz, face, sign
  function accept(t, px, py, pz, feature) {
    if (t > 1 || t < 0 || t > time) return
    const sx = x + t * u,
      sy = y + t * v,
      sz = z + t * w
    const dx = sx - px,
      dy = sy - py,
      dz = sz - pz
    const length = Math.hypot(dx, dy, dz)
    const overlap = t === 0 ? Math.max(0, radius - length) : 0
    if (t === time && (overlap < depth || (overlap === depth && face >= hit.face))) return
    time = t
    depth = overlap
    const normal =
      length > 1e-12 && feature !== 'face'
        ? [dx / length, dy / length, dz / length]
        : [sign * nx, sign * ny, sign * nz]
    hit = {
      face,
      fraction: t,
      distance: t * Math.hypot(u, v, w),
      feature,
      center: [sx, sy, sz],
      point: [px, py, pz],
      normal,
      depth: overlap,
    }
  }
  function inside(a, b, px, py, pz) {
    const ex = xyz[b] - xyz[a],
      ey = xyz[b + 1] - xyz[a + 1],
      ez = xyz[b + 2] - xyz[a + 2]
    const dx = px - xyz[a],
      dy = py - xyz[a + 1],
      dz = pz - xyz[a + 2]
    return (ey * dz - ez * dy) * nx + (ez * dx - ex * dz) * ny + (ex * dy - ey * dx) * nz >= -1e-12
  }
  function side(a, b) {
    const ax = xyz[a],
      ay = xyz[a + 1],
      az = xyz[a + 2]
    const dx = x - ax,
      dy = y - ay,
      dz = z - az
    const ex = xyz[b] - ax,
      ey = xyz[b + 1] - ay,
      ez = xyz[b + 2] - az
    const denom = ex * ex + ey * ey + ez * ez
    const at = (dx * ex + dy * ey + dz * ez) / denom
    const travel = (u * ex + v * ey + w * ez) / denom
    const t = enter(
      dx - at * ex,
      dy - at * ey,
      dz - at * ez,
      u - travel * ex,
      v - travel * ey,
      w - travel * ez,
      radius,
      probe,
    )
    if (t <= time && t <= 1) {
      const h = at + t * travel
      if (h >= 0 && h <= 1) accept(t, ax + ex * h, ay + ey * h, az + ez * h, 'edge')
    }
    const corner = enter(dx, dy, dz, u, v, w, radius, probe)
    if (corner <= time && corner <= 1) accept(corner, ax, ay, az, 'vertex')
  }
  function visit(f) {
    face = f
    const i = f * 3
    nx = normals[i]
    ny = normals[i + 1]
    nz = normals[i + 2]
    if (nx === 0 && ny === 0 && nz === 0) return
    const a = corners[i] * 3,
      b = corners[i + 1] * 3,
      c = corners[i + 2] * 3
    const offset = (x - xyz[a]) * nx + (y - xyz[a + 1]) * ny + (z - xyz[a + 2]) * nz
    const direction = u * nx + v * ny + w * nz
    sign = offset === 0 ? (direction > 0 ? -1 : 1) : Math.sign(offset)
    const gap = Math.abs(offset) - radius,
      rate = direction * sign
    // If the swept sphere never reaches the plane, the edges are out too.
    if (gap > 0 && gap + Math.min(0, rate) * Math.min(time, 1) > 1e-10) return
    if (gap < -radius * 1e-12 || rate < 0 || (probe && gap <= 0)) {
      const t = Math.max(0, gap > 0 ? -gap / rate : 0)
      if (t <= 1 && t <= time) {
        const dist = t === 0 ? offset : sign * radius
        const px = x + t * u - nx * dist,
          py = y + t * v - ny * dist,
          pz = z + t * w - nz * dist
        if (inside(a, b, px, py, pz) && inside(b, c, px, py, pz) && inside(c, a, px, py, pz)) {
          accept(t, px, py, pz, 'face')
          return
        }
      }
    }
    if (radius > 0) {
      side(a, b)
      side(b, c)
      side(c, a)
    }
  }
  traverse(tree, { origin: { x, y, z }, direction: { x: u, y: v, z: w } }, visit, radius, 1)
  return hit
}

const zero = [0, 0, 0],
  gravity = [0, -9.81, 0]
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
function add(a, b, n) {
  for (let i = 0; i < 3; i++) a[i] += n * b[i]
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function advance(
  data,
  { position, velocity = zero, spin = zero, radius },
  seconds,
  { gravity: acc = gravity, restitution = 0, friction = 0.5, maxHits = 8 } = {},
) {
  for (const v of [position, velocity, spin, acc]) point(v)
  radiusOf(radius)
  if (
    !Number.isFinite(seconds) ||
    seconds <= 0 ||
    seconds > 1 ||
    !Number.isInteger(maxHits) ||
    maxHits < 1 ||
    maxHits > 64 ||
    !Number.isFinite(restitution) ||
    restitution < 0 ||
    restitution > 1 ||
    !Number.isFinite(friction) ||
    friction < 0 ||
    friction > 10
  )
    throw RangeError('Check timestep, impact budget, friction and restitution.')
  const p = [...position],
    v = [...velocity],
    omega = [...spin],
    contacts = []
  add(v, acc, seconds)
  let remaining = seconds
  const margin = Math.max(1e-9, radius * 1e-7)
  while (remaining > 0 && contacts.length < maxHits) {
    const delta = [v[0] * remaining, v[1] * remaining, v[2] * remaining]
    const hit = sweep(data, p, delta, radius)
    if (!hit) {
      add(p, delta, 1)
      remaining = 0
      break
    }
    contacts.push(hit)
    const n = hit.normal
    add(p, delta, hit.fraction)
    add(p, n, hit.depth + margin)
    remaining *= 1 - hit.fraction
    const inward = dot(n, v)
    if (inward >= 0) continue
    const impulse = -(1 + restitution) * inward
    add(v, n, impulse)
    // Solid sphere inertia is 2mr²/5. Tangential impulse corrects both
    // translation and spin, with a Coulomb limit at the contact.
    if (friction > 0) {
      const tangent = [...v]
      add(tangent, n, -dot(n, v))
      add(tangent, cross(omega, n), -radius)
      const slip = Math.hypot(...tangent)
      if (slip > 0) {
        const j = -Math.min(1 / 3.5, (friction * impulse) / slip)
        add(v, tangent, j)
        add(omega, cross(n, tangent), (-2.5 * j) / radius)
      }
    }
  }
  return { position: p, velocity: v, spin: omega, radius, contacts, remaining }
}

export function createTriangleSurface({ positions, indices }) {
  const data = surfaceData(positions, indices)
  return {
    faces: data.faces,
    indexBytes: data.tree.bytes,
    sweepSphere(origin, delta, radius) {
      point(origin)
      point(delta)
      return sweep(data, origin, delta, radiusOf(radius))
    },
    ray(origin, delta) {
      point(origin)
      point(delta)
      return sweep(data, origin, delta, 0)
    },
    stepSphere(ball, seconds = 1 / 60, options) {
      return advance(data, ball, seconds, options)
    },
  }
}
