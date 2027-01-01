// glTF displacements live in object space. A tangent delta is a VEC3 even
// though its base is a VEC4. Its handedness belongs to the original mesh.
import { fail, assetLimits as limits } from './bounds.mjs'
function invalid() {
  fail(
    'Invalid morph targets. Match the mesh attributes, vertex counts and weights on every primitive.',
  )
}

export function morphWeights(values, count) {
  if (values === undefined) return count ? new Float64Array(count) : null
  if (
    !count ||
    !Array.isArray(values) ||
    values.length !== count ||
    !values.every(v => Number.isFinite(v) && Math.abs(v) <= 1e6)
  )
    invalid()
  return Float64Array.from(values)
}
export function morphTargets(targets, attributes, accessors, vertices) {
  if (targets === undefined) return []
  if (!Array.isArray(targets) || !targets.length) invalid()
  if (targets.length > limits.morphTargets) fail('Keep each mesh within 32 morph targets.')
  return targets.map(entry => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !Object.keys(entry).length)
      invalid()
    const target = {}
    for (const [key, id] of Object.entries(entry)) {
      const v = accessors[id]
      if (
        !['POSITION', 'NORMAL', 'TANGENT'].includes(key) ||
        !attributes[key] ||
        !Number.isInteger(id) ||
        !v ||
        v.target === 34963 ||
        v.type !== 5126 ||
        v.components !== 3 ||
        v.count !== vertices
      )
        invalid()
      target[key] = v
    }
    return target
  })
}
export function morphBytes(part) {
  let bytes = 0
  for (const target of part.targets) bytes += 12 * part.vertices * Object.keys(target).length
  return bytes
}
export function readMorph(part, reader) {
  return part.targets.map(target => {
    const result = {}
    for (const [key, attr] of Object.entries(target)) {
      const xyz = (result[key] = new Float32Array(part.vertices * 3))
      for (let i = 0; i < part.vertices; i++)
        for (let k = 0; k < 3; k++) xyz[3 * i + k] = reader.value(attr, i, k)
    }
    return result
  })
}

// For each weight allow its rest value, a manual override in [-1,1], or
// any interpolated clip value. Hermite tangents reach at most 4/27 of dt.
export function envelope(track, bounds) {
  const { times, data, method, width } = track
  const cubic = method === 'CUBICSPLINE'
  for (let i = 0; i < times.length; i++) {
    const start = (cubic ? 3 * i + 1 : i) * width
    for (let k = 0; k < width; k++) {
      const at = start + k
      let a = Math.abs(data[at])
      if (cubic && i + 1 < times.length)
        a =
          Math.max(a, Math.abs(data[at + 3 * width])) +
          (times[i + 1] - times[i]) *
            (4 / 27) *
            (Math.abs(data[at + width]) + Math.abs(data[at + 2 * width]))
      bounds[k] = Math.max(bounds[k], a)
    }
  }
}
export function displacement(binding) {
  let reach = 0
  for (let i = 0; i < binding.targets.length; i++) {
    const xyz = binding.targets[i].POSITION
    if (!xyz) continue
    let max = 0
    for (let j = 0; j < xyz.length; j += 3)
      max = Math.max(max, Math.hypot(xyz[j], xyz[j + 1], xyz[j + 2]))
    reach += binding.envelope[i] * max
  }
  return reach
}

// Accumulate directly into the existing output attributes. Skinning and
// normalisation will consume each vertex in place. No per-frame buffers.
function add(dst, src, offset, delta, weight, stride) {
  for (let i = 0, j = 0; i < delta.length; i += 3, j += stride) {
    dst[j] = src[j] + delta[i] * weight
    dst[j + 1] = src[j + 1] + delta[i + 1] * weight
    dst[j + 2] = src[j + 2] + delta[i + 2] * weight
    if (offset) dst[j + 3] = src[j + 3]
  }
}
export function deform(source, dest, targets, weights) {
  let p = source.POSITION,
    n = source.NORMAL,
    t = source.TANGENT
  for (let i = 0; i < targets.length; i++) {
    const w = weights[i]
    if (w === 0) continue
    const shape = targets[i]
    if (shape.POSITION) {
      add(dest.POSITION, p, false, shape.POSITION, w, 3)
      p = dest.POSITION
    }
    if (shape.NORMAL) {
      add(dest.NORMAL, n, false, shape.NORMAL, w, 3)
      n = dest.NORMAL
    }
    if (shape.TANGENT) {
      add(dest.TANGENT, t, true, shape.TANGENT, w, 4)
      t = dest.TANGENT
    }
  }
  if (p !== dest.POSITION) dest.POSITION.set(p)
  if (n && n !== dest.NORMAL) dest.NORMAL.set(n)
  if (t && t !== dest.TANGENT) dest.TANGENT.set(t)
  return dest
}
