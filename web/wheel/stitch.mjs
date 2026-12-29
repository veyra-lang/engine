// Small costume pieces share a single draw and the character's original fabric,
// enamel, embroidery and gold finishes. Patterns are expressed in model millimetres.
const tau = Math.PI * 2
const sin = Math.sin,
  cos = Math.cos,
  pow = (v, p) => Math.sign(v) * Math.abs(v) ** p
export const cotton = 1,
  enamel = 2,
  stitch = 4,
  brass = 5

export function sewingKit(R, small = false, pivot = [0, 0, 0]) {
  const pos = [],
    colors = [],
    uv = [],
    indices = []
  const tint = new R.RGB()
  let last
  function point(x, y, z, tone, shade, surface) {
    if (tone !== last) {
      tint.set(tone)
      last = tone
    }
    pos.push((x - pivot[0]) * 0.001, (y - pivot[1]) * 0.001, (z - pivot[2]) * 0.001)
    colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
    uv.push(surface, -6)
  }
  function patch(w, h, sample, loop = false, closePath = false) {
    const start = pos.length / 3,
      n = loop ? w : w + 1
    for (let j = 0; j < (closePath ? h : h + 1); j++)
      for (let i = 0; i < n; i++) {
        const current = start + j * n + i,
          next = current + 1 - (i + 1 === n ? n : 0)
        const step = closePath && j + 1 === h ? n * (1 - h) : n
        sample(i / w, j / h, j)
        if (j < h && i < w)
          indices.push(current, next, current + step, next, next + step, current + step)
      }
  }
  // Every true pole has just one vertex. A fan closes the surface without
  // leaving the ends of flat cushions open or emitting degenerate triangles.
  function surface(x, y, z, angle, pitch, tone, material, n, h, profile, bottom, top) {
    const sn = sin(angle),
      cs = cos(angle),
      sp = sin(pitch),
      cp = cos(pitch)
    let previous, priorCount
    for (let j = 0; j <= h; j++) {
      const count = (j === 0 && bottom) || (j === h && top) ? 1 : n
      const row = pos.length / 3
      for (let i = 0; i < count; i++) {
        const [a, b, d, shade] = profile((tau * i) / n, j / h, j)
        const l = b * cp - d * sp
        point(x + cs * a + sn * l, y + cs * l - sn * a, z + d * cp + b * sp, tone, shade, material)
      }
      if (j > 0)
        for (let i = 0; i < n; i++) {
          const next = (i + 1) % n,
            p = previous + (next % priorCount),
            q = row + (i % count)
          if (priorCount > 1) indices.push(previous + i, p, q)
          if (count > 1) indices.push(p, row + next, q)
        }
      previous = row
      priorCount = count
    }
  }
  // An eased superellipse makes a stuffed cushion, a polished bead or a
  // tapered leaf. Folds follow the entire surface, including its underside.
  function puff(
    x,
    y,
    z,
    w,
    h,
    d,
    tone,
    angle = 0,
    material = cotton,
    p = 1,
    tip = 0,
    pitch = 0,
    folds = 0,
  ) {
    const fine = Math.max(w, h, d) > 46 && Math.min(w, h, d) > 16
    const n = fine ? (small ? 13 : 22) : small ? 7 : 10
    const bands = fine ? (small ? 7 : 11) : small ? 4 : 7
    surface(
      x,
      y,
      z,
      angle,
      pitch,
      tone,
      material,
      n,
      bands,
      (a, v) => {
        const t = (v - 0.5) * Math.PI,
          offset = pow(sin(t), p)
        const crease = folds ? 0.046 * cos(folds * a) : 0
        const r = v === 0 || v === 1 ? 0 : cos(t) ** p * (1 + crease) * (1 + tip * offset)
        return [
          w * r * pow(sin(a), p),
          h * offset,
          d * r * pow(cos(a), p),
          0.879 + 0.134 * v + crease * 1.8,
        ]
      },
      true,
      true,
    )
  }
  function lathe(
    x,
    y,
    z,
    points,
    tone,
    material = cotton,
    angle = 0,
    stretch = 1,
    pitch = 0,
    folds = 0,
  ) {
    const n = Math.max(2 * folds + 2, small ? 14 : 27)
    surface(
      x,
      y,
      z,
      angle,
      pitch,
      tone,
      material,
      n,
      points.length - 1,
      (a, t, j) => {
        const [radius, rise, value = 1] = points[j]
        const pleat = folds ? 0.045 * sin(folds * a) : 0
        const r = radius * (1 + pleat)
        return [r * sin(a), rise, r * cos(a) * stretch, value * (0.876 + 0.161 * t + 1.611 * pleat)]
      },
      points[0][0] === 0,
      points.at(-1)[0] === 0,
    )
  }
  function pin(x, y, z, radius, tone, material = enamel) {
    puff(x, y, z, radius, radius, radius, tone, 0, material)
  }
  function disk(x, y, z, r, depth, tone, material = enamel) {
    puff(x, y, z, r, r, depth, tone, 0, material, 0.785)
  }
  // A parallel frame keeps the cross section circular along a scarf or cord.
  function pipe(path, radius, tone, material = stitch, taper = 0) {
    const n = small ? 5 : 8
    let ux = 0,
      uy = 0,
      uz = 1
    const norm = Math.hypot
    const first = path[0],
      last = path.at(-1),
      start = pos.length / 3
    const closed = norm(first[0] - last[0], first[1] - last[1], first[2] - last[2]) < 0.0001
    patch(
      n,
      path.length - 1,
      (u, v, j) => {
        const [x, y, z] = path[j]
        const a = !j && closed ? path.at(-2) : path[Math.max(0, j - 1)]
        const b = path[Math.min(path.length - 1, j + 1)]
        const tx = b[0] - a[0],
          ty = b[1] - a[1],
          tz = b[2] - a[2]
        const length = Math.max(0.001, norm(tx, ty, tz))
        let vx = ty * uz - tz * uy,
          vy = tz * ux - tx * uz,
          vz = tx * uy - ty * ux
        if (norm(vx, vy, vz) < 0.001) {
          vx = tz
          vy = 0
          vz = -tx
        }
        const inv = 1 / Math.max(0.001, norm(vx, vy, vz))
        vx *= inv
        vy *= inv
        vz *= inv
        ux = (vy * tz - vz * ty) / length
        uy = (vz * tx - vx * tz) / length
        uz = (vx * ty - vy * tx) / length
        const r = radius * (1 - taper * v),
          p = r * cos(tau * u),
          q = r * sin(tau * u)
        point(x + p * ux + q * vx, y + p * uy + q * vy, z + p * uz + q * vz, tone, 1, material)
      },
      true,
      closed,
    )
    if (!closed)
      for (const end of [0, path.length - 1]) {
        const center = pos.length / 3
        point(...path[end], tone, 0.898, material)
        for (let i = 0; i < n; i++) {
          const offset = (start + end * n + i) * 3
          pos.push(pos[offset], pos[offset + 1], pos[offset + 2])
          colors.push(tint.r * 0.898, tint.g * 0.898, tint.b * 0.898)
          uv.push(material, -6)
          const a = center + 1 + i,
            b = center + 1 + ((i + 1) % n)
          if (end) indices.push(center, a, b)
          else indices.push(center, b, a)
        }
      }
  }
  function arc(
    x,
    y,
    z,
    rx,
    ry,
    radius,
    tone,
    from = 0,
    length = tau,
    material = brass,
    tilt = 0,
    dz = 0,
  ) {
    const n = Math.max(5, Math.ceil(length * (small ? 2 : 4.1)))
    pipe(
      Array.from({ length: n + 1 }, (_, j) => {
        const a = from + (length * j) / n,
          w = rx * sin(a),
          h = ry * cos(a)
        return [
          x + w * cos(tilt) + h * sin(tilt),
          y + h * cos(tilt) - w * sin(tilt),
          z + dz * cos(a),
        ]
      }),
      radius,
      tone,
      material,
    )
  }
  function panel(tone, material, ...corners) {
    const start = pos.length / 3
    for (const [x, y, z, shade = 1] of corners) point(x, y, z, tone, shade, material)
    for (let i = 1; i < corners.length - 1; i++) indices.push(start, start + i, start + i + 1)
  }
  function finish() {
    if (!pos.length) return null
    const shape = new R.Geometry({ positions: pos, colors, uv, indices })
    shape.computeVertexNormals()
    return shape
  }
  return { point, patch, puff, lathe, pipe, arc, pin, disk, panel, finish, small }
}
