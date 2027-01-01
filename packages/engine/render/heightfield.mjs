import { Geometry } from './geometry.mjs'
import { Mesh } from './scene.mjs'
import { LOD } from './batch.mjs'

// Each triangle bisects its longest edge. Both sides of a shared edge read
// the same split value. Descendants always run before parents, including
// descendants across a diagonal, so refinement cannot leave a T-junction.
function analyse(h, n, pinEdges, pins) {
  const width = n + 1
  const split = new Float64Array(h.length)
  const internal = 2 * n * n - 2
  if (!internal) return split
  const faces = new Uint32Array(internal * 3)
  const last = h.length - 1
  faces.set([0, last, n, last, 0, n * width])
  for (let i = 0; i * 2 + 2 < internal; i++) {
    const a = faces[3 * i],
      b = faces[3 * i + 1],
      c = faces[3 * i + 2],
      m = (a + b) >>> 1
    const child = 3 * (2 * i + 2)
    faces[child] = c
    faces[child + 1] = a
    faces[child + 2] = m
    faces[child + 3] = b
    faces[child + 4] = c
    faces[child + 5] = m
  }
  for (let i = internal - 1; i >= 0; i--) {
    const a = faces[3 * i],
      b = faces[3 * i + 1],
      c = faces[3 * i + 2],
      m = (a + b) >>> 1
    if (
      pins?.[m] ||
      (pinEdges && (m < width || m >= width * n || m % width === 0 || m % width === n))
    ) {
      split[m] = Infinity
      continue
    }
    // The parent plane and either child plane differ by at most the
    // midpoint error everywhere in the child. Add the descendant bound.
    const child = i * 2 + 2 < internal ? Math.max(split[(a + c) >>> 1], split[(b + c) >>> 1]) : 0
    const deviation = Math.abs(h[m] - (h[a] + h[b]) * 0.5)
    split[m] = Math.max(split[m], deviation + child)
  }
  return split
}
function range(error) {
  if (error == null) return -1
  if (!Number.isFinite(error) || error < 0)
    throw RangeError('Expected a finite non-negative height error.')
  return error
}
export function createHeightfield(heights, { spacing = 1, lockEdges = true, pins } = {}) {
  const n = Math.sqrt(heights?.length) - 1
  if (!Number.isInteger(n) || n < 1 || n > 1024 || n & (n - 1))
    throw RangeError('Choose a square grid with 2^k + 1 samples per edge, up to 1025.')
  if (!Number.isFinite(spacing) || spacing <= 0 || spacing > 1e6 || Math.fround(spacing) === 0)
    throw RangeError('Expected a positive sample spacing.')
  if (typeof lockEdges !== 'boolean' || (pins != null && pins.length !== heights.length))
    throw TypeError('Use a boolean edge lock and one optional pin per height.')
  const width = n + 1
  const h = new Float32Array(heights.length)
  for (let i = 0; i < h.length; i++) {
    if (!Number.isFinite(heights[i]) || Math.abs(heights[i]) > 1e6)
      throw RangeError('Invalid terrain height.')
    h[i] = heights[i]
  }
  const split = analyse(h, n, lockEdges, pins)
  const levels = 2 * Math.log2(n)
  function each(tolerance, accept) {
    function visit(a, b, c, d) {
      const m = (a + b) >>> 1
      if (d === levels || split[m] <= tolerance) {
        accept(a, b, c, d === levels ? 0 : split[m])
      } else {
        visit(c, a, m, d + 1)
        visit(b, c, m, d + 1)
      }
    }
    visit(0, h.length - 1, n, 0)
    visit(h.length - 1, 0, n * width, 0)
  }
  function geometry(error) {
    const tolerance = range(error)
    let count = 0,
      vertices = 0,
      bound = 0
    const mapping = new Int32Array(h.length)
    function mark(id) {
      if (!mapping[id]) {
        mapping[id] = -1
        vertices++
      }
    }
    each(tolerance, (a, b, c, e) => {
      mark(a)
      mark(b)
      mark(c)
      count++
      bound = Math.max(bound, e)
    })
    const positions = new Float32Array(vertices * 3),
      normals = new Float32Array(vertices * 3)
    const uv = new Float32Array(vertices * 2)
    const indices = vertices < 65536 ? new Uint16Array(count * 3) : new Uint32Array(count * 3)
    let at = 0,
      k = 0
    function append(id) {
      let index = mapping[id]
      if (index < 0) {
        index = mapping[id] = at++
        const x = id % width,
          z = Math.floor(id / width)
        positions[index * 3] = (x - n * 0.5) * spacing
        positions[index * 3 + 1] = h[id]
        positions[index * 3 + 2] = (z - n * 0.5) * spacing
        uv[index * 2] = x / n
        uv[index * 2 + 1] = 1 - z / n
        // Keep the original normals at surviving samples. Deriving them
        // from each coarser triangulation would cause light to pop.
        const u = x > 0 ? 1 : 0,
          v = x < n ? 1 : 0,
          t = z > 0 ? 1 : 0,
          b = z < n ? 1 : 0
        const nx = (h[id - u] - h[id + v]) / ((u + v) * spacing)
        const nz = (h[id - t * width] - h[id + b * width]) / ((t + b) * spacing)
        const norm = 1 / Math.hypot(nx, 1, nz)
        normals[index * 3] = nx * norm
        normals[index * 3 + 1] = norm
        normals[index * 3 + 2] = nz * norm
      }
      indices[k++] = index
    }
    each(tolerance, (a, b, c) => {
      append(a)
      append(b)
      append(c)
    })
    const g = new Geometry({ positions, normals, uv, indices })
    g.userData.terrain = Object.freeze({
      segments: n,
      vertices,
      triangles: count,
      bound,
      error: error ?? null,
    })
    return g
  }
  function lod(
    material,
    steps,
    { hysteresis = 0.1, castShadow = false, receiveShadow = false } = {},
  ) {
    if (!material || !Array.isArray(steps) || steps.length < 1 || steps.length > 16)
      throw RangeError('Choose a material and one to sixteen terrain levels.')
    let previous = -1,
      prior = -1
    for (const step of steps) {
      const tolerance = range(step.error)
      if (
        !Number.isFinite(step.distance) ||
        step.distance <= previous ||
        (previous === -1 && step.distance !== 0) ||
        tolerance < prior
      )
        throw RangeError(
          'Begin at zero and increase distance without reducing the error tolerance.',
        )
      previous = step.distance
      prior = tolerance
    }
    const group = new LOD(hysteresis),
      meshes = []
    for (const step of steps) {
      const obj = new Mesh(geometry(step.error), material)
      obj.castShadow = castShadow
      obj.receiveShadow = receiveShadow
      meshes.push(obj)
      group.addLevel(obj, step.distance)
    }
    let closed = false
    return {
      group,
      bytes: meshes.reduce(
        (total, { geometry: g }) =>
          total +
          g.index.array.byteLength +
          Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0),
        0,
      ),
      meshes: Object.freeze(meshes),
      dispose() {
        if (closed) return
        closed = true
        group.removeFromParent()
        group.clear()
        for (const obj of meshes) {
          obj.removeFromParent()
          obj.geometry.dispose()
          obj.dispose()
        }
      },
    }
  }
  return { segments: n, spacing, bytes: h.byteLength + split.byteLength, geometry, lod }
}
