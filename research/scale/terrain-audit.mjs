import assert from 'node:assert/strict'

// Validate against every original height. This checker uses only the
// emitted triangles and the input samples, never the generator's hierarchy.
export function inspectHeights(geometry, samples, spacing = 1, checkEdges = false) {
  const n = Math.sqrt(samples.length) - 1
  const seen = new Uint8Array(samples.length),
    a = geometry.attributes.position.array,
    indices = geometry.index.array
  const edges = checkEdges ? new Map() : null
  const toGrid = (id, axis) => a[3 * id + axis] / spacing + n / 2
  let area = 0,
    maximum = 0,
    part = 0,
    absolute = 0,
    compared = 0
  const edge = (i, j) => {
    const key = Math.min(i, j) * samples.length + Math.max(i, j)
    edges.set(key, (edges.get(key) ?? 0) + 1)
  }
  for (let k = 0; k < indices.length; k += 3) {
    const A = indices[k],
      B = indices[k + 1],
      C = indices[k + 2]
    if (edges) {
      edge(A, B)
      edge(B, C)
      edge(C, A)
    }
    const ax = toGrid(A, 0),
      az = toGrid(A, 2),
      bx = toGrid(B, 0),
      bz = toGrid(B, 2),
      cx = toGrid(C, 0),
      cz = toGrid(C, 2)
    const lowX = Math.min(ax, bx, cx),
      lowZ = Math.min(az, bz, cz),
      highX = Math.max(ax, bx, cx),
      highZ = Math.max(az, bz, cz)
    assert.ok(lowX >= 0 && highX <= n && lowZ >= 0 && highZ <= n)
    const ux = bx - ax,
      uz = bz - az,
      vx = cx - ax,
      vz = cz - az
    const det = ux * vz - vx * uz
    assert.ok(det < 0, 'expected positive Y normal')
    area -= det
    for (let z = lowZ; z <= highZ; z++)
      for (let x = lowX; x <= highX; x++) {
        const s = ((x - ax) * vz - (z - az) * vx) / det,
          t = ((z - az) * ux - (x - ax) * uz) / det
        if (s < 0 || t < 0 || s + t > 1) continue
        const height = (1 - s - t) * a[3 * A + 1] + s * a[3 * B + 1] + t * a[3 * C + 1]
        const i = z * (n + 1) + x,
          d = Math.abs(height - samples[i])
        maximum = Math.max(maximum, d)
        if (!seen[i]) {
          seen[i] = 1
          compared++
          absolute += d
          part += d * d
        }
      }
  }
  assert.equal(compared, samples.length)
  assert.equal(area, 2 * n * n)
  if (edges)
    for (const [key, count] of edges) {
      if (count === 2) continue
      assert.equal(count, 1)
      const i = Math.floor(key / samples.length),
        j = key % samples.length
      const x = toGrid(i, 0),
        z = toGrid(i, 2),
        u = toGrid(j, 0),
        v = toGrid(j, 2)
      assert.ok(
        (x === u && (x === 0 || x === n)) || (z === v && (z === 0 || z === n)),
        'unpaired interior edge',
      )
    }
  return { compared, maximum, mean: absolute / compared, rms: Math.sqrt(part / compared) }
}
