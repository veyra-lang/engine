import { Box3, Mat4, Vec3 } from './math.mjs'
import { Group, Instances, Mesh, Node } from './scene.mjs'
import { Frame } from './frame.mjs'

// Bake the current visible poses. The caller retains the source hierarchy,
// materials and geometry. Shadows are still culled independently of the main
// view. A reflection belongs on the batch node to preserve GL front faces.
// Only plain materials can substitute one shared white material plus
// per-instance tint. Anything textured, patched or otherwise specialized
// stays keyed by material identity.
function paletteKey(m) {
  if (
    m.map ||
    m.alphaMap ||
    m.emissiveMap ||
    m.normalMap ||
    m.aoMap ||
    m.metalnessMap ||
    m.roughnessMap ||
    m.vertexColors ||
    m.polygonOffset ||
    Object.keys(m.uniforms).length
  )
    return m.id
  return JSON.stringify([
    m.kind,
    m.visible,
    m.side,
    m.shadowSide,
    m.shadowOffset,
    m.fog,
    m.flatShading,
    m.colorWrite,
    m.opacity,
    m.alphaTest,
    m.emissive.r,
    m.emissive.g,
    m.emissive.b,
    m.emissiveIntensity,
    m.roughness,
    m.metalness,
  ])
}
function key(node, size, colors) {
  const { geometry: g, material: m, matrixWorld: world } = node
  if (
    node.constructor !== Mesh ||
    node.mode !== 4 ||
    node.onBeforeRender ||
    node.onAfterRender ||
    g.instanceCount !== undefined ||
    !g.attributes.position ||
    !['standard', 'flat', 'diffuse'].includes(m?.kind) ||
    m.patch ||
    m.transparent ||
    !m.depthWrite ||
    !m.depthTest ||
    !['alpha', 'none'].includes(m.blending)
  )
    throw TypeError('Batch only opaque triangle meshes with shared built-in materials.')
  const a = world.elements
  if (
    !a.every(Number.isFinite) ||
    a[3] !== 0 ||
    a[7] !== 0 ||
    a[11] !== 0 ||
    a[15] !== 1 ||
    !world.signedVolume()
  )
    throw RangeError('Batch transforms must be finite and invertible affine matrices.')
  if (colors && !colors.has(m)) colors.set(m, paletteKey(m))
  return [
    g.id,
    colors ? colors.get(m) : m.id,
    node.layers.mask,
    node.renderOrder,
    +node.castShadow,
    +node.receiveShadow,
    +node.frustumCulled,
    +(world.signedVolume() < 0),
    Math.floor(a[12] / size),
    Math.floor(a[13] / size),
    Math.floor(a[14] / size),
  ].join('/')
}

const flip = new Mat4().makeScale(-1, 1, 1)
function combine(sources) {
  const first = sources[0],
    g = first.geometry
  const tinted = sources.some(node => node.material !== first.material)
  const material = tinted ? first.material.clone() : first.material
  if (tinted) material.color.setScalar(1)
  const mesh = new Instances(g, material, sources.length)
  const mirror = first.matrixWorld.signedVolume() < 0
  if (mirror) mesh.scale.x = -1
  mesh.name = first.name
  mesh.layers.mask = first.layers.mask
  mesh.renderOrder = first.renderOrder
  mesh.castShadow = first.castShadow
  mesh.receiveShadow = first.receiveShadow
  mesh.frustumCulled = first.frustumCulled
  const box = g.ensureBounds(),
    combined = new Box3(),
    part = new Box3(),
    temp = new Mat4()
  for (let i = 0; i < sources.length; i++) {
    const w = sources[i].matrixWorld
    const pose = mirror ? temp.multiplyMatrices(flip, w) : w
    mesh.setMatrixAt(i, pose)
    if (tinted) mesh.setColorAt(i, sources[i].material.color)
    if (mesh.frustumCulled) combined.union(part.copy(box).applyMatrix4(pose))
  }
  if (mesh.frustumCulled) mesh.boundingSphere = combined.getBoundingSphere()
  return mesh
}

/** Snapshot an opaque static subtree. Draw the returned group instead of
 * the original. Rebuild explicitly after edits. No global renderer mode. */
export function batchMeshes(
  root,
  { cellSize = Infinity, maxInstances = 65536, mergeColors = false } = {},
) {
  if (!(root instanceof Node)) throw TypeError('Expected a Veyra scene node')
  if (
    !(cellSize > 0) ||
    typeof cellSize !== 'number' ||
    !Number.isSafeInteger(maxInstances) ||
    maxInstances < 1 ||
    maxInstances > 1048576
  )
    throw RangeError('Invalid batch cell size or instance limit')
  const group = new Group(),
    originals = new Map(),
    owned = new Set()
  let closed = false
  let stats
  const release = () => {
    for (const mesh of originals.keys()) {
      mesh.removeFromParent()
      mesh.dispose()
    }
    originals.clear()
    for (const material of owned) material.dispose()
    owned.clear()
  }
  const batch = {
    group,
    get stats() {
      return stats
    },
    source(hit) {
      return originals.get(hit?.object)?.[hit?.instanceId] ?? null
    },
    rebuild() {
      if (closed) throw Error('This batch was disposed')
      const buckets = new Map(),
        colors = mergeColors ? new Map() : null
      let count = 0
      root.traverseVisible(node => {
        if (node.light || node.isCamera || node.isLOD || node === group)
          throw TypeError('Keep lights, cameras and level selection outside the static subtree.')
      })
      // Use the same f32 pose calculations and page boundaries as the
      // renderer, including shear from inherited non-uniform scales.
      new Frame().collect(root)
      root.traverseVisible(node => {
        if (!node.isMesh) return
        const id = key(node, cellSize, colors)
        let list = buckets.get(id)
        if (!list) buckets.set(id, (list = []))
        list.push(node)
        count++
      })
      const next = new Map()
      for (const list of buckets.values()) {
        // Preserve the same material priority as the opaque render queue.
        if (mergeColors) list.sort((a, b) => a.material.id - b.material.id)
        for (let i = 0; i < list.length; i += maxInstances) {
          const slice = list.slice(i, i + maxInstances)
          next.set(combine(slice), slice)
        }
      }
      // Validation or allocation failure leaves the previous view intact.
      release()
      for (const [mesh, list] of next) {
        if (mesh.instanceColor) owned.add(mesh.material)
        group.add(mesh)
        originals.set(mesh, list)
      }
      stats = Object.freeze({ meshes: count, batches: next.size, matrixBytes: count * 64 })
      return batch
    },
    dispose() {
      if (closed) return
      closed = true
      group.removeFromParent()
      release()
      root = null
    },
  }
  return batch.rebuild()
}

// Select once for the main camera before shadow projection. Private wrapper
// groups keep a user's own visibility flags intact, including child toggles.
const cameraPoint = new Vec3(),
  centre = new Vec3()
export class LOD extends Group {
  constructor(hysteresis = 0.1) {
    super()
    if (!Number.isFinite(hysteresis) || hysteresis < 0 || hysteresis >= 1)
      throw RangeError('Hysteresis must be in [0, 1)')
    this.hysteresis = hysteresis
    this.isLOD = true
    this.levels = []
    this.slots = []
    this.level = -1
  }
  addLevel(node, distance = 0) {
    if (!(node instanceof Node) || node.parent || node === this)
      throw TypeError('Expected a detached level')
    if (
      !Number.isFinite(distance) ||
      (this.levels.length ? distance <= this.levels.at(-1) : distance !== 0)
    )
      throw RangeError('Start at zero and use increasing distances')
    for (let p = this; p; p = p.parent)
      if (p === node) throw Error('A level cannot contain the LOD')
    const slot = new Group()
    slot.visible = this.levels.length === 0
    slot.add(node)
    this.levels.push(distance)
    this.slots.push(slot)
    this.add(slot)
    return this
  }
  update(camera) {
    if (!camera?.isCamera) throw TypeError('Expected a Veyra camera')
    if (!this.levels.length) return -1
    const distance = this.getWorldPosition(centre).distanceTo(camera.getWorldPosition(cameraPoint))
    const gap = this.level < 0 ? 0 : this.hysteresis
    let k = Math.max(0, this.level)
    while (k + 1 < this.levels.length && distance >= this.levels[k + 1] * (1 + gap)) k++
    while (k > 0 && distance < this.levels[k] * (1 - gap)) k--
    if (this.level !== k) {
      for (let i = 0; i < this.levels.length; i++) this.slots[i].visible = i === k
      this.level = k
    }
    return this.level
  }
  remove(...nodes) {
    for (const node of nodes) {
      const at = this.slots.indexOf(node)
      if (at < 0) continue
      this.slots.splice(at, 1)
      this.levels.splice(at, 1)
      if (this.levels.length) this.levels[0] = 0
      this.level = -1
      for (let i = 0; i < this.slots.length; i++) this.slots[i].visible = i === 0
    }
    return super.remove(...nodes)
  }
  copy(node, recursive = true) {
    this.clear()
    super.copy(node, recursive)
    this.hysteresis = node.hysteresis
    this.levels = recursive ? [...node.levels] : []
    this.slots = recursive ? node.slots.map(slot => this.children[node.children.indexOf(slot)]) : []
    this.level = recursive ? node.level : -1
    return this
  }
  clear() {
    this.levels.length = 0
    this.slots.length = 0
    this.level = -1
    return super.clear()
  }
}
