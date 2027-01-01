import { buildTree, traverse } from './hierarchy.mjs'
export { traverse }
import { Mat4 } from './math.mjs'
// The leaves carry original triangle/instance numbers. No changes to index
// buffers, draw order, material groups or externally visible instance IDs.
// A complete binary tree needs no child pointers or traversal stack.
const faceSize = 8
const maxItems = 1 << 20
const maxBytes = 32 << 20
function faceBounds(g, boxes) {
  const attr = g.attributes.position,
    a = attr.array,
    step = attr.stride,
    start = attr.offset
  const idx = g.index?.array
  for (let i = 0, j = 0; i < boxes.length; i += 6, j += 3) {
    const u = (idx ? idx[j] : j) * step + start
    const v = (idx ? idx[j + 1] : j + 1) * step + start
    const w = (idx ? idx[j + 2] : j + 2) * step + start
    for (let axis = 0; axis < 3; axis++) {
      const x = a[u + axis],
        y = a[v + axis],
        z = a[w + axis]
      boxes[i + axis] = Math.min(x, y, z)
      boxes[i + 3 + axis] = Math.max(x, y, z)
    }
  }
  return true
}

function instanceBounds(node, boxes) {
  return boundsFor(node.geometry.boundingBox, node.instanceMatrix.array, 0, boxes, 0, node.count)
}
function boundsFor(box, a, offset, boxes, out, count) {
  const { min, max } = box
  const x = (min.x + max.x) * 0.5,
    y = (min.y + max.y) * 0.5,
    z = (min.z + max.z) * 0.5
  const w = (max.x - min.x) * 0.5,
    h = (max.y - min.y) * 0.5,
    d = (max.z - min.z) * 0.5
  const end = out + 6 * count
  for (let i = out, k = offset; i < end; i += 6, k += 16) {
    // The eight corners of an affine image of a box lie within c ± |A|r.
    // Projective transforms keep using the exact per-instance path.
    if (a[k + 3] || a[k + 7] || a[k + 11] || a[k + 15] !== 1) return false
    for (let axis = 0; axis < 3; axis++) {
      const j = k + axis,
        u = a[j],
        v = a[j + 4],
        s = a[j + 8]
      const centre = u * x + v * y + s * z + a[j + 12]
      const radius = Math.abs(u) * w + Math.abs(v) * h + Math.abs(s) * d
      boxes[i + axis] = centre - radius
      boxes[i + axis + 3] = centre + radius
    }
  }
  return true
}

function makeTree(source, n, size, leaves) {
  const raw = new Float64Array(n * 6)
  if (!(size === 1 ? instanceBounds(source, raw) : faceBounds(source, raw))) return null
  return buildTree(raw, n, size, leaves)
}
const revision = attr => (attr.data ?? attr).version + (attr.data ?? attr).edits

// A prepared list may contain interleaved materials and many different
// instance sets. One world-space tree avoids visiting every set in turn.
// Only numeric stamps are retained. The array identities are weak keys.
const stampSize = 25
function snapshot(root, record, i, save) {
  const g = root.geometry,
    p = g?.attributes?.position,
    m = root.instanceMatrix
  if (!root.isMesh || !p) return false
  const { stamp, arrays } = record,
    mat = root.matrixWorld.elements
  const k = i * stampSize
  const count = m ? root.count : 1
  if (!Number.isSafeInteger(count) || count < 0) return false
  if (!save) {
    if (
      stamp[k] !== root.id ||
      stamp[k + 1] !== count ||
      stamp[k + 2] !== p.id ||
      stamp[k + 3] !== revision(p) ||
      stamp[k + 4] !== p.offset ||
      stamp[k + 5] !== p.stride ||
      stamp[k + 6] !== arrays.get(p.array) ||
      stamp[k + 7] !== (m ? revision(m) : -1) ||
      stamp[k + 8] !== (m ? arrays.get(m.array) : -1)
    )
      return false
    for (let t = 0; t < 16; t++) if (stamp[k + 9 + t] !== mat[t]) return false
    return true
  }
  const identity = a => {
    if (!arrays.has(a)) arrays.set(a, ++record.serial)
    return arrays.get(a)
  }
  stamp[k] = root.id
  stamp[k + 1] = count
  stamp[k + 2] = p.id
  stamp[k + 3] = revision(p)
  stamp[k + 4] = p.offset
  stamp[k + 5] = p.stride
  stamp[k + 6] = identity(p.array)
  stamp[k + 7] = m ? revision(m) : -1
  stamp[k + 8] = m ? identity(m.array) : -1
  stamp.set(mat, k + 9)
  return true
}
function worldTree(roots) {
  const size = roots.length
  if (size < 4 || size > 8192) return null
  const record = {
    stamp: new Float64Array(size * stampSize),
    arrays: new WeakMap(),
    serial: 0,
    starts: new Uint32Array(size),
  }
  let n = 0
  for (let i = 0; i < size; i++) {
    const root = roots[i]
    if (!snapshot(root, record, i, true)) return null
    record.starts[i] = n
    n += root.instanceMatrix ? root.count : 1
    if (n > maxItems) return null
  }
  if (n < 64) return null
  const leaves = 2 ** Math.ceil(Math.log2(n))
  const overhead = record.starts.byteLength + record.stamp.byteLength + 2 * n
  if (overhead + 96 * leaves + 4 * n > maxBytes) return null
  const raw = new Float64Array(6 * n),
    owners = new Uint16Array(n),
    local = new Mat4()
  for (let i = 0; i < size; i++) {
    const root = roots[i]
    const box = root.geometry.ensureBounds(),
      start = record.starts[i]
    const count = root.instanceMatrix ? root.count : 1
    owners.fill(i, start, start + count)
    for (let j = 0; j < count; j++) {
      const world = root.instanceMatrix
        ? root.getMatrixAt(j, local).premultiply(root.matrixWorld)
        : root.matrixWorld
      if (!boundsFor(box, world.elements, 0, raw, 6 * (start + j), 1)) return null
    }
  }
  const tree = buildTree(raw, n, 1, leaves)
  if (!tree) return null
  return Object.assign(tree, record, { owners, bytes: tree.bytes + overhead })
}

// The LRU holds only numeric trees, never scenes, geometry or attribute
// storage. A weak entry can outlive eviction, so check membership on lookup.
export class PickIndex {
  constructor() {
    this.lists = new WeakMap()
    this.entries = new WeakMap()
    this.resident = new Map()
    this.bytes = 0
  }
  list(roots, prepare = false) {
    const block = this.lists.get(roots)
    const tree = block?.tree
    if (tree) {
      let valid = tree.starts.length === roots.length
      for (let i = 0; valid && i < roots.length; i++) valid = snapshot(roots[i], tree, i, false)
      if (valid) {
        this.resident.delete(block)
        this.resident.set(block, true)
        return tree
      }
      this.drop(block)
    }
    if (!prepare) return null
    const built = worldTree(roots)
    if (built) this.lists.set(roots, this.keep(built))
    return built
  }
  get(source, instances, prepare) {
    const g = instances ? source.geometry : source
    const pos = g.attributes.position,
      a = instances ? source.instanceMatrix : g.index
    const n = instances ? source.count : Math.floor((a?.array.length ?? pos.count) / 3)
    const size = instances ? 1 : faceSize
    if (n < (instances ? 3 : 96) || n > maxItems || !Number.isSafeInteger(n)) return null
    const pv = revision(pos),
      av = a ? revision(a) : 0
    let row = this.entries.get(source)
    if (
      !row ||
      row.p !== pos ||
      row.a !== a ||
      row.pv !== pv ||
      row.av !== av ||
      row.array !== pos.array ||
      row.other !== a?.array ||
      row.n !== n ||
      row.offset !== pos.offset ||
      row.stride !== pos.stride
    ) {
      if (row?.block) this.drop(row.block)
      row = {
        p: pos,
        a,
        pv,
        av,
        array: pos.array,
        other: a?.array,
        n,
        offset: pos.offset,
        stride: pos.stride,
        uses: 0,
      }
      this.entries.set(source, row)
    }
    const block = row.block
    if (block?.tree) {
      this.resident.delete(block)
      this.resident.set(block, true)
      return block.tree
    }
    if (block) {
      row.block = null
      row.uses = 0
    }
    // Stay linear for one-off queries and constantly changing buffers.
    if (row.failed || (!prepare && ++row.uses < (instances ? 2 : 5))) return null
    const leaves = 2 ** Math.ceil(Math.log2(n / size))
    if (96 * leaves + 4 * n > maxBytes) {
      row.failed = true
      return null
    }
    const tree = makeTree(source, n, size, leaves)
    if (!tree) {
      row.failed = true
      return null
    }
    row.block = this.keep(tree)
    return tree
  }
  keep(tree) {
    while (this.bytes + tree.bytes > maxBytes || this.resident.size >= 256)
      this.drop(this.resident.keys().next().value)
    const block = { tree }
    this.resident.set(block, true)
    this.bytes += tree.bytes
    return block
  }
  drop(block) {
    if (this.resident.delete(block)) {
      this.bytes -= block.tree.bytes
      block.tree = null
    }
  }
}
