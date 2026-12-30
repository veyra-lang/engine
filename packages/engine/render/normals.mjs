import { workspace } from './kernel.mjs'
import { bytes, layout } from './normals-bytes.mjs'

// One workspace serves every mesh. A call never leaves state for the next.
let shared
const kernel = () => (shared ??= workspace(bytes, layout))

// Tightly packed floats move as one block. Other layouts go by component.
function load(to, attribute, first, n) {
  const { array, stride } = attribute
  if (array instanceof Float32Array && stride === 3)
    to.set(array.subarray(3 * first, 3 * (first + n)))
  else
    for (let i = 0; i < 3 * n; i++) to[i] = attribute.getComponent(first + Math.floor(i / 3), i % 3)
}

// `normal` receives the area-weighted mean normal of each vertex. A larger
// mesh goes in runs of triangles with their own vertices. The sums carry
// over from run to run, so the result does not depend on the split.
export function vertexNormals(position, ids, normal) {
  const { api, points, normals, order } = kernel()
  const count = position.count,
    room = points.length / 3 - ((points.length / 3) % 3)
  if (!ids || count <= room) {
    for (let first = 0; first < count; first += room) {
      const n = Math.min(room, count - first)
      load(points, position, first, n)
      api.clear(n)
      if (ids)
        for (let i = 0; i < ids.length; i += order.length) {
          const run = ids.subarray(i, i + order.length)
          order.set(run)
          api.faces(run.length, n, true)
        }
      else api.faces(n, n, false)
      api.soften(n)
      normal.set(normals.subarray(0, 3 * n), 3 * first)
    }
    return
  }
  const xyz = new Float32Array(3 * count),
    slot = new Int32Array(count).fill(-1)
  load(xyz, position, 0, count)
  normal.fill(0)
  for (let i = 0; i < ids.length; i += order.length) {
    const run = ids.subarray(i, i + order.length),
      used = []
    for (let j = 0; j < run.length; j++) {
      const v = run[j]
      if (v < count && slot[v] < 0) {
        slot[v] = used.push(v) - 1
        points.set(xyz.subarray(3 * v, 3 * v + 3), 3 * slot[v])
        normals.set(normal.subarray(3 * v, 3 * v + 3), 3 * slot[v])
      }
      order[j] = slot[v] ?? -1
    }
    api.faces(run.length, used.length, true)
    for (const v of used) {
      normal.set(normals.subarray(3 * slot[v], 3 * slot[v] + 3), 3 * v)
      slot[v] = -1
    }
  }
  for (let first = 0; first < count; first += room) {
    const n = Math.min(room, count - first)
    normals.set(normal.subarray(3 * first, 3 * (first + n)))
    api.soften(n)
    normal.set(normals.subarray(0, 3 * n), 3 * first)
  }
}
