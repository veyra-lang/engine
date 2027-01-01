import { variantBytes } from '../app/binary.mjs'
import { triangles, point } from '../render/triangles.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { buildTree, traverse } from '../render/hierarchy.mjs'
import { meshKernel } from './mesh-source.mjs'
import { programs } from './mesh-bytes.mjs'
import { cross, follow } from './portals.mjs'

export function navMeshSource(logic = '', options = {}) {
  if (
    typeof logic !== 'string' ||
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    Object.keys(options).some(k => k !== 'faces')
  )
    throw TypeError('Expected navigation source and the faces capacity.')
  const { faces = 4096 } = options
  if (!Number.isInteger(faces) || faces < 4 || faces > 262144)
    throw RangeError('Choose a capacity from 4 to 262144 faces.')
  const src = meshKernel.replace('const NM_FACES = 4096', 'const NM_FACES = ' + faces)
  return logic.trim() ? src.trimEnd() + '\n\n' + logic : src
}
const modules = new Map()
function ready(faces) {
  const capacity = Object.keys(programs)
    .map(Number)
    .find(n => n >= faces)
  if (!capacity) throw RangeError('Use at most 262144 triangles.')
  if (!modules.has(capacity))
    modules.set(capacity, new WebAssembly.Module(variantBytes(programs, capacity)))
  return instantiate(modules.get(capacity))
}
function weight(x) {
  if (!Number.isFinite(x) || (x !== 0 && (x < 1 || x > 64)))
    throw RangeError('Use zero for a barrier or a cost between 1 and 64.')
  return Math.fround(x)
}
function checkDistance(n) {
  if (!Number.isFinite(n) || n < 0 || n > 1e6)
    throw RangeError('Use a non-negative distance within one million units.')
  return n
}
const area = (x, z, u, v) => x * v - z * u
function topology(positions, indices, options) {
  const { costs, maxSlope = 50, weld = true } = options
  if (!Number.isFinite(maxSlope) || maxSlope < 0 || maxSlope >= 90)
    throw RangeError('Use a maximum slope in degrees from 0 up to 90, exclusive.')
  if (typeof weld !== 'boolean') throw TypeError('Expected a Boolean weld setting.')
  const mesh = triangles(positions, indices, weld)
  if (costs != null && costs.length !== mesh.faces)
    throw RangeError('Supply one cost per triangle.')
  return mesh
}
export function createNavMesh({ positions, indices, ...options }) {
  const mesh = topology(positions, indices, options)
  return setup(ready(mesh.faces), mesh, options)
}
export function bindNavMesh(vm, { positions, indices, ...options }) {
  return setup(vm, topology(positions, indices, options), options)
}

function setup(vm, { xyz, faces, vertices, corners }, { maxSlope = 50, costs, snap = 0.5 }) {
  checkDistance(snap)
  const { arrays: t, exports: e } = vm
  const cx = t['nmFace.x'],
    cy = t['nmFace.y'],
    cz = t['nmFace.z'],
    cost = t['nmFace.weight']
  const other = t['nmEdge.to'],
    distance = t['nmEdge.distance'],
    width = t['nmEdge.width']
  if (!e.nmFind || !cx || cx.length < faces)
    throw RangeError('Provide a Veyra navigation mesh module with enough faces.')
  const valid = new Int8Array(faces)
  const original = new Float32Array(faces)
  const bounds = new Float64Array(faces * 6)
  const limit = Math.tan((maxSlope * Math.PI) / 180)
  let top = -Infinity,
    active = 0
  // Validate geometry before changing a caller-owned simulation.
  for (let f = 0; f < faces; f++) {
    const a = 3 * corners[f * 3],
      b = 3 * corners[f * 3 + 1],
      c = 3 * corners[f * 3 + 2]
    const ux = xyz[b] - xyz[a],
      uy = xyz[b + 1] - xyz[a + 1],
      uz = xyz[b + 2] - xyz[a + 2]
    const vx = xyz[c] - xyz[a],
      vy = xyz[c + 1] - xyz[a + 1],
      vz = xyz[c + 2] - xyz[a + 2]
    const det = area(ux, uz, vx, vz)
    const steep = Math.hypot(uy * vz - uz * vy, ux * vy - uy * vx)
    const rate = costs == null ? 1 : weight(costs[f])
    if (Math.abs(det) > 1e-14 && steep <= Math.abs(det) * limit * (1 + 1e-12) + 1e-14) {
      valid[f] = det > 0 ? 1 : -1
      original[f] = rate
      active++
    }
    for (let j = 0; j < 3; j++) {
      bounds[f * 6 + j] = Math.min(xyz[a + j], xyz[b + j], xyz[c + j])
      bounds[f * 6 + 3 + j] = Math.max(xyz[a + j], xyz[b + j], xyz[c + j])
    }
    top = Math.max(top, bounds[6 * f + 4])
  }
  if (!active) throw RangeError('No walkable surfaces at that slope.')
  const twin = new Int32Array(3 * faces).fill(-1)
  const edges = new Map()
  const next = k => (k % 3 === 2 ? k - 2 : k + 1)
  const left = k => (valid[Math.floor(k / 3)] > 0 ? corners[next(k)] : corners[k])
  const right = k => (valid[Math.floor(k / 3)] > 0 ? corners[k] : corners[next(k)])
  for (let k = 0; k < corners.length; k++) {
    if (!valid[Math.floor(k / 3)]) continue
    const a = corners[k],
      b = corners[next(k)]
    const key = Math.min(a, b) * vertices + Math.max(a, b)
    const peer = edges.get(key)
    if (peer === undefined) edges.set(key, k)
    else {
      if (twin[peer] !== -1 || left(peer) === left(k))
        throw RangeError(
          'Overlapping faces or a non-manifold edge. Split the surfaces or disable welding.',
        )
      twin[k] = peer
      twin[peer] = k
    }
  }
  const tree = buildTree(bounds, faces, 8, 2 ** Math.ceil(Math.log2(Math.max(1, faces / 8))))
  if (!tree) throw RangeError('Cannot index this surface.')
  cost.set(original)
  other.fill(-1)
  for (let f = 0; f < faces; f++) {
    const a = 3 * corners[f * 3],
      b = 3 * corners[f * 3 + 1],
      c = 3 * corners[f * 3 + 2]
    cx[f] = (xyz[a] + xyz[b] + xyz[c]) / 3
    cy[f] = (xyz[a + 1] + xyz[b + 1] + xyz[c + 1]) / 3
    cz[f] = (xyz[a + 2] + xyz[b + 2] + xyz[c + 2]) / 3
  }
  let shared = 0
  for (let k = 0; k < twin.length; k++) {
    const peer = twin[k]
    if (peer <= k) continue
    const f = Math.floor(k / 3),
      n = Math.floor(peer / 3)
    const a = 3 * corners[k],
      b = 3 * corners[next(k)]
    other[k] = n
    other[peer] = f
    distance[k] = distance[peer] = Math.hypot(cx[f] - cx[n], cy[f] - cy[n], cz[f] - cz[n])
    width[k] = width[peer] = Math.hypot(xyz[a] - xyz[b], xyz[a + 2] - xyz[b + 2])
    shared++
  }
  const ray = { origin: { x: 0, y: top + 1, z: 0 }, direction: { x: 0, y: -1, z: 0 } }
  const vertex = i => [xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]]
  let revision = 0
  function face(i) {
    if (!Number.isInteger(i) || i < 0 || i >= faces) throw RangeError('Unknown navigation face.')
    return i
  }
  function locate(place, reach = snap) {
    point(place)
    checkDistance(reach)
    const [x, y, z] = place
    ray.origin.x = x
    ray.origin.z = z
    let id = -1,
      height,
      gap = reach
    traverse(tree, ray, f => {
      if (!valid[f] || !cost[f]) return
      const a = 3 * corners[3 * f],
        b = 3 * corners[3 * f + 1],
        c = 3 * corners[3 * f + 2]
      const u = xyz[b] - xyz[a],
        v = xyz[b + 2] - xyz[a + 2]
      const m = xyz[c] - xyz[a],
        n = xyz[c + 2] - xyz[a + 2]
      const d = area(u, v, m, n)
      const h = x - xyz[a],
        k = z - xyz[a + 2]
      const s = area(h, k, m, n) / d,
        q = area(u, v, h, k) / d
      if (s < -1e-10 || q < -1e-10 || s + q > 1 + 1e-10) return
      const surface = xyz[a + 1] + s * (xyz[b + 1] - xyz[a + 1]) + q * (xyz[c + 1] - xyz[a + 1])
      const dy = Math.abs(surface - y)
      if (dy < gap || (dy === gap && (id === -1 || f < id))) {
        id = f
        gap = dy
        height = surface
      }
    })
    return id < 0 ? null : { face: id, point: [x, height, z] }
  }
  const gate = k => ({ left: vertex(left(k)), right: vertex(right(k)) })
  const initialWeights = original.reduce((n, w) => n + (w > 1), 0)
  let weighted = initialWeights
  let frontier,
    seen,
    parent,
    entry,
    serial = 0
  function trace(start, finish, minWidth) {
    if (!frontier) {
      frontier = new Int32Array(faces)
      seen = new Uint32Array(faces)
      parent = new Int32Array(faces)
      entry = new Float64Array(faces)
    }
    if (++serial > 0xffffffff) {
      seen.fill(0)
      serial = 1
    }
    // Only cross shared edges hit by this very segment, in order. At a
    // shared vertex several triangles can be crossed at the same t, so
    // keep a frontier instead of choosing a single outgoing edge.
    let head = 0,
      tail = 1
    frontier[0] = start.face
    parent[start.face] = -1
    seen[start.face] = serial
    entry[start.face] = 0
    while (head < tail) {
      const here = frontier[head++]
      if (here === finish.face) {
        const ids = []
        for (let f = here; f >= 0; f = parent[f]) ids.push(f)
        return { route: Int32Array.from(ids.reverse()), visited: head }
      }
      const end = 3 * here + 3
      for (let k = 3 * here; k < end; k++) {
        const n = other[k]
        if (n < 0 || seen[n] === serial || !cost[n] || width[k] < minWidth) continue
        const hit = cross(start.point, finish.point, gate(k), entry[here])
        if (!hit) continue
        entry[n] = Math.max(hit.t, entry[here])
        seen[n] = serial
        parent[n] = here
        frontier[tail++] = n
      }
    }
    return null
  }
  function path(from, to, { minWidth = 0, maxSnap = snap, straight = true } = {}) {
    checkDistance(minWidth)
    const start = locate(from, maxSnap),
      finish = locate(to, maxSnap)
    if (!start || !finish) return null
    // A centre graph can zigzag over a large, otherwise empty plane. For
    // uniform prices prefer an unbroken line in the walking plane.
    const direct = straight && !weighted ? trace(start, finish, minWidth) : null
    const count = direct ? direct.route.length : e.nmFind(faces, start.face, finish.face, minWidth)
    if (!count) return null
    const route = direct ? direct.route : t.nmRoute.slice(0, count).reverse()
    let total = 0
    const portals = [{ left: start.point, right: start.point }]
    for (let i = 1; i < count; i++) {
      const offset = 3 * route[i - 1]
      let k = offset
      while (k < offset + 3 && other[k] !== route[i]) k++
      if (k === offset + 3) throw Error('Navigation network changed outside the mesh API.')
      portals.push(gate(k))
      if (direct) total += distance[k]
    }
    portals.push({ left: finish.point, right: finish.point })
    return {
      ...follow(portals, !!direct),
      method: direct ? 'direct' : 'astar',
      faces: route,
      visited: direct?.visited ?? e.nmVisited.value,
      cost: direct ? total : e.nmCost.value,
      revision,
    }
  }
  return {
    faces,
    sharedEdges: shared,
    capacity: cx.length,
    get revision() {
      return revision
    },
    get indexBytes() {
      return tree.bytes
    },
    locate,
    path,
    cost(i) {
      return cost[face(i)]
    },
    setCost(i, v) {
      face(i)
      const w = weight(v)
      if (!valid[i] && w) throw RangeError('Cannot open a rejected slope or a degenerate face.')
      if (cost[i] === w) return false
      weighted += Number(w > 1) - Number(cost[i] > 1)
      cost[i] = w
      revision++
      return true
    },
    reset() {
      cost.set(original)
      weighted = initialWeights
      revision++
    },
  }
}
