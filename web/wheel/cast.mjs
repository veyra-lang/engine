import * as R from '@veyra-lang/engine/render'
// A colour such as #ffb52e as the number that the Veyra moulds take.
export const ink = tone => parseInt(tone.slice(1), 16)

// Copy the part that a mould has just shaped out of its shared columns. The
// second garment of the sewing kit lies in their upper half.
export function cast({ a, s }, uv = false, slot = 0) {
  const from = (slot * a.castAt.length) / 6,
    first = (slot * a.castOrder.length) / 2
  const piece = (column, size) => column.slice(size * from, size * s.castPoints)
  const indices = new Uint16Array(a.castOrder.subarray(first, s.castCorners))
  if (from) for (let i = 0; i < indices.length; i++) indices[i] -= from
  return new R.Geometry({
    positions: piece(a.castAt, 3),
    normals: piece(a.castNormal, 3),
    colors: piece(a.castTone, 3),
    ...(uv && { uv: piece(a.castUV, 2) }),
    indices,
  })
}
