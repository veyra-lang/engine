import { box } from './geometry.mjs'
import { Mat4 } from './math.mjs'
import { Mesh } from './scene.mjs'

const maxWalls = 32
const stride = 26
let unit
// Recheck the small position and index arrays even after the editor
// changes topology. Only a complete, uncut cuboid can act as a blocker.
function solid(node) {
  const g = node.geometry,
    m = node.material,
    p = g?.attributes.position,
    index = g?.index
  if (
    node.constructor !== Mesh ||
    node.mode !== 4 ||
    !m?.visible ||
    !m.depthTest ||
    !m.depthWrite ||
    !m.colorWrite ||
    m.transparent ||
    m.opacity !== 1 ||
    m.alphaTest !== 0 ||
    m.polygonOffset ||
    m.patch ||
    !['front', 'both'].includes(m.side) ||
    !['flat', 'standard', 'diffuse'].includes(m.kind) ||
    !['alpha', 'none'].includes(m.blending) ||
    node.onBeforeRender ||
    node.onAfterRender ||
    g?.instanceCount !== undefined ||
    p?.count !== 24 ||
    p.itemSize !== 3 ||
    p.stride !== 3 ||
    p.offset !== 0 ||
    p.normalized ||
    p.divisor ||
    !(p.array instanceof Float32Array) ||
    index?.count !== 36 ||
    index.itemSize !== 1 ||
    index.stride !== 1 ||
    index.offset !== 0 ||
    g.drawRange.start !== 0 ||
    !(g.drawRange.count >= 36)
  )
    return null
  unit ??= box()
  const a = p.array,
    ref = unit.attributes.position.array
  const size = [Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2])]
  if (!size.every(v => v > 0 && Number.isFinite(v))) return null
  for (let j = 0; j < 72; j++) if (a[j] !== Math.sign(ref[j]) * size[j % 3]) return null
  for (let j = 0; j < 36; j++) if (index.array[j] !== unit.index.array[j]) return null
  return size
}
function present(node, root) {
  for (let at = node; at; at = at.parent) {
    if (!at.visible) return false
    if (at === root) return true
  }
  return false
}
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
function hull(points) {
  points.sort((a, b) => a.x - b.x || a.y - b.y)
  const outline = []
  for (let pass = 0; pass < 2; pass++) {
    const first = outline.length
    for (let i = 0; i < 8; i++) {
      const v = points[pass ? 7 - i : i]
      while (outline.length >= first + 2 && cross(outline.at(-2), outline.at(-1), v) <= 0)
        outline.pop()
      outline.push(v)
    }
    outline.pop()
  }
  return outline
}
// Work in eye space. For a pinhole camera take the convex hull of (x/-z,
// y/-z). For an orthographic camera use (x,y). A box fully in front of the
// eye projects to this convex polygon. Reject near and far clipping, shrink
// every edge and only start occluding behind the farthest corner.
function project(out, k, m, size, camera) {
  const p = camera.projectionMatrix.elements,
    perspective = camera.isPerspectiveCamera
  if (
    !m.every(Number.isFinite) ||
    m[3] ||
    m[7] ||
    m[11] ||
    m[15] !== 1 ||
    p[2] ||
    p[3] ||
    p[6] ||
    p[7] ||
    !p[0] ||
    !p[5] ||
    (perspective
      ? p[11] !== -1 || p[15] !== 0
      : !camera.isOrthographicCamera || p[11] !== 0 || p[15] !== 1)
  )
    return false
  const points = []
  let last = 0
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? size[0] : -size[0],
      y = i & 2 ? size[1] : -size[1],
      z = i & 4 ? size[2] : -size[2]
    const depth = -(m[2] * x + m[6] * y + m[10] * z + m[14])
    if (!(depth > Math.max(0.00001, camera.near * 1.0001) && depth < camera.far * 0.9999))
      return false
    last = Math.max(last, depth)
    const w = perspective ? depth : 1
    points.push({
      x: (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
      y: (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    })
  }
  const outline = hull(points)
  if (outline.length < 3 || outline.length > 6) return false
  // A depth guard even for 16-bit targets. Very distant blockers are
  // deliberately ignored when precision is too low to separate surfaces.
  const gate = perspective
    ? 1 / (1 / last - 1 / (16384 * Math.abs(p[14])))
    : last + 1 / (16384 * Math.abs(p[10]))
  if (!(gate > last && gate < camera.far)) return false
  out[k] = gate + Math.max(0.00005, gate * 0.00001)
  out[k + 1] = outline.length
  const inset = 0.002 / Math.min(Math.abs(p[0]), Math.abs(p[5]))
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length]
    const dx = b.x - a.x,
      dy = b.y - a.y
    const scale = Math.hypot(dx, dy)
    if (!(scale > 1e-8)) return false
    const nx = -dy / scale,
      ny = dx / scale
    const offset = -nx * a.x - ny * a.y - inset
    k += i === 0 ? 2 : 4
    out[k] = nx
    out[k + 1] = ny
    out[k + 2] = perspective ? -offset : 0
    out[k + 3] = perspective ? 0 : offset
  }
  return true
}

export class OcclusionCuller {
  #walls = new Set()
  #pose = new Mat4()
  #planes = new Float32Array(maxWalls * stride)
  enabled = true
  active = 0
  culled = 0
  get size() {
    return this.#walls.size
  }
  add(node) {
    if (!node || !solid(node)) throw TypeError('Use an opaque, unmodified box mesh as an occluder.')
    if (!this.#walls.has(node) && this.size >= maxWalls)
      throw RangeError('Use at most 32 occluders per view.')
    this.#walls.add(node)
    return this
  }
  remove(node) {
    return this.#walls.delete(node)
  }
  clear() {
    this.#walls.clear()
    this.active = this.culled = 0
  }
  prepare(root, camera, callbacks) {
    this.active = this.culled = 0
    if (!this.enabled || root.overrideMaterial || callbacks) return null
    for (const node of this.#walls) {
      if (!present(node, root) || !node.layers.test(camera.layers)) continue
      const size = solid(node)
      if (!size) continue
      const pose = this.#pose.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld)
      if (Math.abs(pose.signedVolume()) < 1e-8) continue
      if (project(this.#planes, this.active * stride, pose.elements, size, camera)) this.active++
    }
    return this.active ? this.#planes.subarray(0, this.active * stride) : null
  }
  skip(node) {
    const m = node.material
    if (
      node.mode !== 4 ||
      !m?.visible ||
      !m.depthTest ||
      m.polygonOffset ||
      m.patch ||
      m.transparent ||
      !['standard', 'diffuse', 'flat'].includes(m.kind) ||
      node.onBeforeRender ||
      node.onAfterRender ||
      node.geometry.instanceCount !== undefined ||
      this.#walls.has(node)
    )
      return false
    this.culled++
    return true
  }
}
