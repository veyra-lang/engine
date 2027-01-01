import { Texture } from '../render/paint.mjs'
import { RGB } from '../render/math.mjs'
import { triangles } from '../render/triangles.mjs'
import { createTriangleSurface } from '../physics3/surface.mjs'

const pi = Math.PI,
  tau = 2 * pi
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
function unit(a) {
  const length = Math.hypot(...a)
  if (!(length > 1e-12))
    throw RangeError('Choose a nonzero light direction and complete triangles.')
  return a.map(x => x / length)
}
function triple(a, min, max) {
  if (!a || a.length !== 3) throw RangeError('Expected a three-component vector.')
  const copy = [a[0], a[1], a[2]]
  if (!copy.every(x => Number.isFinite(x) && x >= min && x <= max))
    throw RangeError('Light or vector value outside its range.')
  return copy
}
function integer(v, max, min = 1) {
  if (!Number.isSafeInteger(v) || v < min || v > max)
    throw RangeError('Choose an integer from ' + min + ' through ' + max + '.')
  return v
}
function distance(to, from) {
  return [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
}
function raster(width, height, inputs) {
  const count = width * height
  const ids = new Int32Array(count).fill(-1),
    bary = new Float32Array(count * 2)
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > 256)
    throw RangeError('Use 1–256 surfaces.')
  let faces = 0,
    vertices = 0
  for (const data of inputs) {
    const n = (data?.indices?.length ?? data?.positions?.length / 3) / 3
    vertices += integer(data.positions?.length / 3, 786432, 3)
    if (vertices > 786432) throw RangeError('Keep the scene within 786432 vertices.')
    faces += integer(n, 262144)
    if (faces > 262144) throw RangeError('Keep the scene within 262144 faces.')
  }
  const xyz = new Float64Array(faces * 9),
    owners = new Uint8Array(faces),
    normals = new Float64Array(3 * faces)
  const materials = []
  let f = 0,
    candidates = 0,
    covered = 0
  for (const [id, data] of inputs.entries()) {
    const mesh = triangles(data.positions, data.indices)
    const color = triple(data.color ?? [1, 1, 1], 0, 1),
      emission = triple(data.emission ?? [0, 0, 0], 0, 64)
    materials.push({ color, emission })
    const uv = data.uv
    if (uv != null) {
      if (uv.length !== (mesh.xyz.length / 3) * 2)
        throw RangeError('Expected two lightmap coordinates per vertex.')
      for (let j = 0; j < uv.length; j++)
        if (!Number.isFinite(uv[j]) || uv[j] < 0 || uv[j] > 1)
          throw RangeError('Pack the UVs within the atlas.')
    }
    for (let face = 0; face < mesh.faces; face++, f++) {
      owners[f] = id
      const a = mesh.corners[face * 3],
        b = mesh.corners[face * 3 + 1],
        c = mesh.corners[face * 3 + 2]
      for (let j = 0; j < 3; j++) {
        xyz[9 * f + j] = mesh.xyz[3 * a + j]
        xyz[9 * f + 3 + j] = mesh.xyz[3 * b + j]
        xyz[9 * f + 6 + j] = mesh.xyz[3 * c + j]
      }
      if (uv == null) continue
      const k = 9 * f,
        first = xyz.subarray(k, k + 3)
      const faceNormal = cross(
        distance(xyz.subarray(k + 3, k + 6), first),
        distance(xyz.subarray(k + 6, k + 9), first),
      )
      if (!(Math.hypot(...faceNormal) > 1e-12)) throw RangeError('Receiver triangle is degenerate.')
      normals.set(unit(faceNormal), 3 * f)
      const ax = uv[a * 2] * width - 0.5,
        ay = uv[a * 2 + 1] * height - 0.5
      const bx = uv[b * 2] * width - 0.5,
        by = uv[b * 2 + 1] * height - 0.5
      const cx = uv[c * 2] * width - 0.5,
        cy = uv[c * 2 + 1] * height - 0.5
      const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (Math.abs(det) < 1e-12)
        throw RangeError('Unwrap each receiver triangle with positive area.')
      const x0 = Math.ceil(Math.min(ax, bx, cx)),
        x1 = Math.floor(Math.max(ax, bx, cx))
      const y0 = Math.ceil(Math.min(ay, by, cy)),
        y1 = Math.floor(Math.max(ay, by, cy))
      candidates += (x1 - x0 + 1) * (y1 - y0 + 1)
      if (candidates > Math.max(128 * count, 1048576))
        throw RangeError('Excessive UV overlaps or long thin islands.')
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det
          const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / det
          if (Math.min(1 - u - v, u, v) < -1e-8) continue
          const at = x + y * width
          if (ids[at] !== -1) {
            const p = bary[2 * at],
              q = bary[2 * at + 1]
            if (Math.min(u, v, 1 - u - v) > 1e-7 || Math.min(p, q, 1 - p - q) > 1e-7)
              throw RangeError('Lightmap charts overlap at a texel centre.')
            continue
          }
          ids[at] = f
          bary[at * 2] = u
          bary[at * 2 + 1] = v
          covered++
        }
    }
  }
  if (!covered) throw RangeError('No lightmap UV island covers a texel centre.')
  let diameter = 0
  for (let i = 0; i < xyz.length; i++) diameter = Math.max(diameter, Math.abs(xyz[i]))
  if (diameter > 200000) throw RangeError('Move this scene closer to the origin before baking.')
  return { ids, bary, xyz, owners, normals, materials, covered, far: Math.max(1, diameter * 4) }
}
function directions(samples) {
  const vectors = []
  for (let i = 0; i < samples; i++) {
    const r = Math.sqrt((i + 0.5) / samples),
      a = i * pi * (3 - Math.sqrt(5))
    vectors.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)])
  }
  return vectors
}
function lighting({
  surfaces,
  width = 128,
  height = 128,
  samples = 16,
  bounces = 1,
  padding = 2,
  denoise = 0,
  sun = [1, 1, 1],
  direction = [0.4, 1, 0.2],
  sky = [0.08, 0.1, 0.14],
  bias = 0.0001,
  exposure = 1,
}) {
  integer(denoise, 4, 0)
  integer(width, 1024)
  integer(height, 1024)
  integer(samples, 512)
  integer(bounces, 1, 0)
  integer(padding, 16, 0)
  if (width * height * samples > 67108864)
    throw RangeError('Use at most 64 Mi hemisphere samples per map.')
  if (
    !Number.isFinite(bias) ||
    bias < 1e-8 ||
    bias > 1 ||
    !Number.isFinite(exposure) ||
    exposure <= 0 ||
    exposure > 1000
  )
    throw RangeError('Choose a positive lightmap bias and exposure.')
  const normalSun = unit(triple(direction, -10000, 10000))
  const radiance = triple(sun, 0, 64),
    background = triple(sky, 0, 64)
  const { ids, bary, xyz, owners, normals, materials, covered, far } = raster(
    width,
    height,
    surfaces,
  )
  const scene = createTriangleSurface({ positions: xyz })
  const sunVector = normalSun.map(x => x * far)
  const lights = directions(samples)
  const linear = new Float32Array(width * height * 3)
  const direct = new Float32Array(width * height * 3)
  let rays = 0
  const offset = (p, n) => [p[0] + bias * n[0], p[1] + bias * n[1], p[2] + bias * n[2]]
  function visibility(p, n) {
    const cosine = dot(normalSun, n)
    if (cosine <= 0 || !(radiance[0] || radiance[1] || radiance[2])) return 0
    rays++
    return scene.ray(p, sunVector) ? 0 : cosine
  }
  function bake(i) {
    const f = ids[i]
    if (f === -1) return
    const k = f * 9,
      a = xyz.subarray(k, k + 3),
      ab = distance(xyz.subarray(k + 3, k + 6), a),
      ac = distance(xyz.subarray(k + 6, k + 9), a)
    const n = normals.subarray(3 * f, 3 * f + 3)
    const u = bary[2 * i],
      v = bary[2 * i + 1]
    const p = offset(
      [a[0] + u * ab[0] + v * ac[0], a[1] + u * ab[1] + v * ac[1], a[2] + u * ab[2] + v * ac[2]],
      n,
    )
    const light = visibility(p, n)
    const { color, emission } = materials[owners[f]]
    const accum = [0, 0, 0]
    if (bounces || background[0] || background[1] || background[2]) {
      // Cosine-weighted hemisphere integration. The Lambertian factor
      // cancels with the sampling density, so the estimator is a mean.
      const x = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)),
        y = cross(n, x)
      const phi = tau * ((Math.imul(i + 13, 2654435761) >>> 0) / 4294967296)
      const co = Math.cos(phi),
        si = Math.sin(phi)
      const delta = [0, 0, 0]
      for (const point of lights) {
        const t = point[0] * co - point[1] * si,
          s = point[0] * si + point[1] * co
        for (let j = 0; j < 3; j++) delta[j] = far * (t * x[j] + s * y[j] + point[2] * n[j])
        rays++
        const hit = scene.ray(p, delta)
        if (!hit) {
          for (let j = 0; j < 3; j++) accum[j] += background[j]
        } else if (bounces) {
          const picked = materials[owners[hit.face]],
            facing = hit.normal
          const unblocked = visibility(offset(hit.point, facing), facing)
          for (let j = 0; j < 3; j++)
            accum[j] += picked.emission[j] + picked.color[j] * radiance[j] * unblocked
        }
      }
    }
    for (let j = 0; j < 3; j++) {
      const a = emission[j] + color[j] * radiance[j] * light
      direct[i * 3 + j] = a
      linear[i * 3 + j] = a + (color[j] * accum[j]) / samples
    }
  }
  // Only denoise the stochastic residual. A shadow edge in the direct
  // contribution must remain as sharp as the atlas resolution permits.
  function smooth(from, to, vertical) {
    const step = vertical ? width : 1
    const weights = Array.from({ length: denoise + 1 }, (_, j) =>
      Math.exp((-2 * j * j) / (denoise * denoise)),
    )
    for (let i = 0; i < ids.length; i++) {
      const f = ids[i]
      if (f < 0) continue
      const c = vertical ? Math.floor(i / width) : i % width
      const first = Math.max(-denoise, -c),
        last = Math.min(denoise, (vertical ? height : width) - 1 - c)
      let red = 0,
        green = 0,
        blue = 0,
        mass = 0
      for (let d = first; d <= last; d++) {
        const j = i + step * d,
          other = ids[j]
        if (other < 0 || owners[f] !== owners[other]) continue
        if (f !== other) {
          const a = f * 3,
            b = other * 3
          const cosine =
            normals[a] * normals[b] +
            normals[a + 1] * normals[b + 1] +
            normals[a + 2] * normals[b + 2]
          if (cosine < 0.999) continue
          const h =
            (xyz[f * 9] - xyz[other * 9]) * normals[a] +
            (xyz[f * 9 + 1] - xyz[other * 9 + 1]) * normals[a + 1] +
            (xyz[f * 9 + 2] - xyz[other * 9 + 2]) * normals[a + 2]
          if (Math.abs(h) > bias * 2) continue
        }
        const w = weights[Math.abs(d)]
        mass += w
        red += w * (from[3 * j] - direct[3 * j])
        green += w * (from[3 * j + 1] - direct[3 * j + 1])
        blue += w * (from[3 * j + 2] - direct[3 * j + 2])
      }
      to[3 * i] = direct[3 * i] + red / mass
      to[3 * i + 1] = direct[3 * i + 1] + green / mass
      to[3 * i + 2] = direct[3 * i + 2] + blue / mass
    }
  }
  function finish() {
    if (denoise) {
      const temporary = new Float32Array(linear.length)
      smooth(linear, temporary, false)
      smooth(temporary, linear, true)
    }
    const rgba = new Uint8Array(width * height * 4),
      rgb = new RGB()
    // Simultaneous four-neighbour dilation prevents dark borders under
    // linear filtering. Do not alter the linear measurements or coverage.
    for (let i = 0; i < ids.length; i++)
      if (ids[i] >= 0) {
        rgb
          .setRGB(
            linear[3 * i] * exposure,
            linear[3 * i + 1] * exposure,
            linear[3 * i + 2] * exposure,
          )
          .convertLinearToSRGB()
        rgba[i * 4] = Math.min(255, Math.round(255 * rgb.r))
        rgba[i * 4 + 1] = Math.min(255, Math.round(255 * rgb.g))
        rgba[i * 4 + 2] = Math.min(255, Math.round(255 * rgb.b))
        rgba[i * 4 + 3] = 255
      }
    const pixels = new Uint32Array(rgba.buffer)
    const prev = padding ? new Uint32Array(pixels.length) : null
    for (let j = 0; j < padding; j++) {
      prev.set(pixels)
      for (let i = 0; i < pixels.length; i++)
        if (!prev[i]) {
          pixels[i] =
            prev[i - width] ||
            prev[i + width] ||
            (i % width ? prev[i - 1] : 0) ||
            ((i % width) + 1 < width ? prev[i + 1] : 0) ||
            0
        }
    }
    const texture = new Texture(rgba, width, height)
    texture.colorSpace = 'srgb'
    return { texture, linear, direct, covered, rays, faces: scene.faces }
  }
  return { bake, finish, size: width * height }
}

export function planLightmap(options) {
  let task = lighting(options),
    state = 'pending',
    at = 0,
    result = null
  const total = task.size
  return Object.freeze({
    get progress() {
      return at / total
    },
    get status() {
      return state
    },
    get result() {
      return result
    },
    step(texels = 256) {
      integer(texels, 1048576)
      if (!task) return state
      const end = Math.min(total, at + texels)
      while (at < end) {
        task.bake(at)
        at++
      }
      if (at === total) {
        result = task.finish()
        task = null
        state = 'done'
      }
      return state
    },
    cancel() {
      if (task) {
        task = null
        state = 'cancelled'
      }
    },
  })
}
export function bakeLightmap(options) {
  const job = planLightmap(options)
  job.step(1048576)
  return job.result
}
