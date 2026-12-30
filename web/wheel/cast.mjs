import * as R from '@veyra-lang/engine/render'
// Copy the part that moulds.vey has just shaped out of its shared columns.
export function cast({ a, s }, uv = false) {
  const n = s.castPoints
  return new R.Geometry({
    positions: a.castAt.slice(0, 3 * n),
    normals: a.castNormal.slice(0, 3 * n),
    colors: a.castTone.slice(0, 3 * n),
    ...(uv && { uv: a.castUV.slice(0, 2 * n) }),
    indices: new Uint16Array(a.castOrder.subarray(0, s.castCorners)),
  })
}
