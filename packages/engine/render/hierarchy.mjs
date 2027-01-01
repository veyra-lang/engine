// Bounding hierarchy shared by rendering, point projection and navigation.
// Each input item has six coordinates (min and max) and keeps its numeric ID.
const bins = 1024

function spread(x) {
  x = (x | (x << 16)) & 0x030000ff
  x = (x | (x << 8)) & 0x0300f00f
  x = (x | (x << 4)) & 0x030c30c3
  return (x | (x << 2)) & 0x09249249
}

// Morton order. Three stable radix passes avoid object allocation per item
// and bound the cost even for identical centroids or very long triangles.
export function orderByCentre(boxes, n) {
  let x = Infinity,
    y = Infinity,
    z = Infinity,
    X = -Infinity,
    Y = -Infinity,
    Z = -Infinity
  for (let i = 0; i < n * 6; i += 6) {
    x = Math.min(x, boxes[i])
    y = Math.min(y, boxes[i + 1])
    z = Math.min(z, boxes[i + 2])
    X = Math.max(X, boxes[i + 3])
    Y = Math.max(Y, boxes[i + 4])
    Z = Math.max(Z, boxes[i + 5])
  }
  const extent = Math.max(X - x, Y - y, Z - z)
  if (!Number.isFinite(extent)) return null
  const scale = extent > 0 ? 511.99 / extent : 0
  // On a low relief surface, interleaving height bits would scatter
  // adjacent tiles across unrelated leaves. Bounds still use all three axes.
  const sx = X - x < extent / 8 ? 0 : scale,
    sy = Y - y < extent / 8 ? 0 : scale,
    sz = Z - z < extent / 8 ? 0 : scale
  let ids = new Uint32Array(n),
    scratch = new Uint32Array(n)
  const key = new Uint32Array(n),
    count = new Uint32Array(bins)
  for (let i = 0, j = 0; i < n; i++, j += 6) {
    ids[i] = i
    key[i] =
      spread((boxes[j] + boxes[j + 3] - 2 * x) * sx) |
      (spread((boxes[j + 1] + boxes[j + 4] - 2 * y) * sy) << 1) |
      (spread((boxes[j + 2] + boxes[j + 5] - 2 * z) * sz) << 2)
  }
  for (let shift = 0; shift < 30; shift += 10) {
    count.fill(0)
    for (let i = 0; i < n; i++) count[(key[i] >>> shift) & 1023]++
    let sum = 0
    for (let i = 0; i < bins; i++) {
      const k = count[i]
      count[i] = sum
      sum += k
    }
    for (let i = 0; i < n; i++) {
      const id = ids[i]
      scratch[count[(key[id] >>> shift) & 1023]++] = id
    }
    const swap = scratch
    scratch = ids
    ids = swap
  }
  return ids
}

export function buildTree(raw, n, size, leaves) {
  const ids = orderByCentre(raw, n)
  if (!ids) return null
  const bounds = new Float64Array(12 * leaves)
  for (let i = 0; i < leaves; i++) {
    let x = Infinity,
      y = Infinity,
      z = Infinity,
      X = -Infinity,
      Y = -Infinity,
      Z = -Infinity
    const end = Math.min(n, (i + 1) * size)
    for (let k = i * size; k < end; k++) {
      const b = ids[k] * 6
      x = Math.min(x, raw[b])
      y = Math.min(y, raw[b + 1])
      z = Math.min(z, raw[b + 2])
      X = Math.max(X, raw[b + 3])
      Y = Math.max(Y, raw[b + 4])
      Z = Math.max(Z, raw[b + 5])
    }
    const j = (leaves + i) * 6
    bounds[j] = x
    bounds[j + 1] = y
    bounds[j + 2] = z
    bounds[j + 3] = X
    bounds[j + 4] = Y
    bounds[j + 5] = Z
  }
  for (let k = leaves - 1; k > 0; k--) {
    const j = k * 6,
      a = j * 2,
      b = a + 6
    for (let t = 0; t < 3; t++) {
      bounds[j + t] = Math.min(bounds[a + t], bounds[b + t])
      bounds[j + t + 3] = Math.max(bounds[a + t + 3], bounds[b + t + 3])
    }
  }
  return { bounds, ids, leaves, size, bytes: bounds.byteLength + ids.byteLength }
}

// A zero direction parallel to a face must not turn 0 * Infinity into NaN.
// Expand the slab conservatively at ties. The final intersection still uses
// the original triangle routine, including side, near/far and UV handling.
export function traverse(tree, ray, visit, radius = 0, endAt = Infinity) {
  const { bounds: b, ids, leaves, size } = tree
  const { origin: o, direction: d } = ray
  const x = o.x,
    y = o.y,
    z = o.z
  const pad =
    radius +
    (size === 1 ? 2e-6 : 1e-14) *
      Math.max(
        1,
        Math.abs(x),
        Math.abs(y),
        Math.abs(z),
        Math.abs(b[6]),
        Math.abs(b[7]),
        Math.abs(b[8]),
        Math.abs(b[9]),
        Math.abs(b[10]),
        Math.abs(b[11]),
      )
  const u = 1 / d.x,
    v = 1 / d.y,
    w = 1 / d.z
  let i = 1
  while (i) {
    const j = i * 6
    let lo = 0,
      hi = endAt
    if (b[j] > b[j + 3]) hi = -1
    else if (d.x) {
      const l = (b[j] - pad - x) * u,
        r = (b[j + 3] + pad - x) * u
      lo = Math.max(lo, Math.min(l, r))
      hi = Math.min(endAt, Math.max(l, r))
    } else if (x < b[j] - pad || x > b[j + 3] + pad) hi = -1
    if (lo <= hi) {
      if (d.y) {
        const l = (b[j + 1] - pad - y) * v,
          r = (b[j + 4] + pad - y) * v
        lo = Math.max(lo, Math.min(l, r))
        hi = Math.min(hi, Math.max(l, r))
      } else if (y < b[j + 1] - pad || y > b[j + 4] + pad) hi = -1
    }
    if (lo <= hi) {
      if (d.z) {
        const l = (b[j + 2] - pad - z) * w,
          r = (b[j + 5] + pad - z) * w
        lo = Math.max(lo, Math.min(l, r))
        hi = Math.min(hi, Math.max(l, r))
      } else if (z < b[j + 2] - pad || z > b[j + 5] + pad) hi = -1
    }
    if (lo <= hi) {
      if (i < leaves) {
        i *= 2
        continue
      }
      const start = (i - leaves) * size,
        end = Math.min(ids.length, start + size)
      for (let k = start; k < end; k++) visit(ids[k])
    }
    // Skip the entire subtree. Climb past completed right siblings.
    while (i & 1) i >>>= 1
    if (i) i++
  }
}
