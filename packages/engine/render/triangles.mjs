// Shared, bounded input snapshot for triangle collision and navigation.
function coordinate(v) {
  if (!Number.isFinite(v) || Math.abs(v) > 1e6)
    throw RangeError('Use finite world coordinates within one million units.')
  return v
}
export function point(p) {
  if (!p || p.length !== 3) throw TypeError('Use [x,y,z] points.')
  for (let i = 0; i < 3; i++) coordinate(p[i])
}
function sizeOf(input, max) {
  if (
    !input ||
    !Number.isInteger(input.length) ||
    input.length < 3 ||
    input.length % 3 ||
    input.length > max * 3
  )
    throw RangeError('Expected complete xyz or index triples within the mesh budget.')
  return input.length / 3
}
export function triangles(positions, indices, weld = false) {
  const vertices = sizeOf(positions, 786432)
  if (vertices < 3) throw RangeError('A triangle mesh needs at least three vertices.')
  const faces = indices == null ? vertices / 3 : sizeOf(indices, 262144)
  if (!Number.isInteger(faces)) throw RangeError('An unindexed triangle needs three vertices.')
  const xyz = new Float64Array(vertices * 3)
  for (let i = 0; i < xyz.length; i++) xyz[i] = coordinate(positions[i])
  const remap = weld ? new Uint32Array(vertices) : null
  const aliases = new Map()
  for (let i = 0; weld && i < vertices; i++) {
    const k = i * 3
    const key = xyz[k] + '/' + xyz[k + 1] + '/' + xyz[k + 2]
    const old = aliases.get(key)
    if (old === undefined) aliases.set(key, i)
    remap[i] = old ?? i
  }
  const corners = new Uint32Array(3 * faces)
  for (let k = 0; k < corners.length; k++) {
    const id = indices == null ? k : indices[k]
    if (!Number.isInteger(id) || id < 0 || id >= vertices)
      throw RangeError('Vertex index outside the mesh.')
    corners[k] = weld ? remap[id] : id
  }
  return { faces, vertices, corners, xyz }
}
