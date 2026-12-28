import * as R from '@veyra-lang/engine/render'
import { clamp, TAU } from './kit.mjs'

// One vertex per crossing cell. Cells meet at an edge of the volume when
// the scalar samples have opposite signs at the two ends of that edge.
// A final projection onto the implicit surface preserves the toe creases.
export function pawGeometry(vm, hand, simple = false) {
  // This grid resolves the webbing between the curled digits without
  // joining diagonally opposite cells along a single non-manifold edge.
  const amount = simple ? (hand ? 17 : 18) : hand ? 40 : 34
  const lo = hand ? [-0.078, -0.063, -0.057] : [-0.08, -0.058, -0.104]
  const size = hand ? [0.183, 0.137, 0.129] : [0.16, 0.145, 0.263]
  const axis = size.map(d => d / (amount - 1))
  const field = (x, y, z) => vm.e.pawField(hand, x, y, z)
  const n = amount,
    m = n * n
  const scalar = new Float32Array(m * n),
    net = new Int32Array(m * n)
  const positions = [],
    indices = [],
    normals = [],
    colors = []
  const jump = [1, n, m]
  const off = [0, 1, n, n + 1, m, m + 1, m + n, m + n + 1]
  for (let k = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        scalar[i + j * n + k * m] = field(
          lo[0] + i * axis[0],
          lo[1] + j * axis[1],
          lo[2] + k * axis[2],
        )
      }
  for (let k = 0; k < n - 1; k++)
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const h = i + j * n + k * m
        const sign = scalar[h] < 0
        let x = 0,
          y = 0,
          z = 0,
          count = 0
        for (let p = 0; p < 7; p++)
          for (let dir = 0; dir < 3; dir++) {
            if (p & (1 << dir)) continue
            const a = scalar[h + off[p]],
              b = scalar[h + off[p] + jump[dir]]
            if (a < 0 === b < 0) continue
            const t = a / (a - b)
            x += (p & 1) + (dir === 0 ? t : 0)
            y += ((p >> 1) & 1) + (dir === 1 ? t : 0)
            z += ((p >> 2) & 1) + (dir === 2 ? t : 0)
            count++
          }
        if (!count) continue
        x = lo[0] + (x / count + i) * axis[0]
        y = lo[1] + (y / count + j) * axis[1]
        z = lo[2] + (z / count + k) * axis[2]
        const d = 0.00024
        const nx = field(x + d, y, z) - field(x - d, y, z)
        const ny = field(x, y + d, z) - field(x, y - d, z)
        const nz = field(x, y, z + d) - field(x, y, z - d)
        const l = 1 / Math.max(1e-8, Math.hypot(nx, ny, nz))
        const shift = field(x, y, z) * l
        positions.push(x - shift * nx, y - shift * ny, z - shift * nz)
        normals.push(nx * l, ny * l, nz * l)
        const tan = hand ? 0 : clamp((y * 1.07 - 0.66 * z + 0.012) * 14, 0, 1)
        const pink = clamp(hand ? x * 10.4 : z * 7, 0, 1)
        const a = 0.87 + 0.13 * ny * l
        colors.push(
          a * (0.934 - 0.111 * tan),
          a * (0.346 + 0.146 * pink + 0.213 * tan),
          a * (0.234 + 0.078 * pink + 0.072 * tan),
        )
        net[h] = positions.length / 3 - 1
        for (let r = 0; r < 3; r++)
          if (sign !== scalar[h + jump[r]] < 0) {
            const u = jump[(r + 1) % 3],
              v = jump[(r + 2) % 3]
            const q = net[h],
              b = net[h - u],
              c = net[h - u - v],
              e = net[h - v]
            if (sign) indices.push(q, b, c, q, c, e)
            else indices.push(q, e, c, q, c, b)
          }
      }
  return new R.Geometry({ positions, indices, colors, normals })
}

// Rings are shared between the limb sections, without separate joint caps.
// The local frame is parallel transported along the rig in sculpt.vey.
export function loft(root, vm, material, tail = false) {
  const n = tail ? 16 : 21
  const data = tail ? vm.a.spline : vm.a.skin
  const count = tail ? 1 : 4,
    height = data.x.length / count
  const positions = new Float32Array(n * height * count * 3),
    colors = new Float32Array(positions.length)
  const indices = []
  const co = Array.from({ length: n }, (_, i) => Math.cos((i * TAU) / n))
  const sn = Array.from({ length: n }, (_, i) => Math.sin((i * TAU) / n))
  for (let i = 0; i < data.x.length; i++)
    for (let j = 0; j < n; j++) {
      const p = i * n + j,
        q = i * n + ((j + 1) % n),
        k = p * 3
      if (i % height !== height - 1) indices.push(p, q, p + n, p + n, q, q + n)
      if (i % height === height - 1 && j > 0 && j < n - 1) indices.push(i * n, p, p + 1)
      if (i % height === 0 && j > 0 && j < n - 1) indices.push(i * n, p + 1, p)
      if (tail) {
        const f = i / (height - 1),
          kink = 0.996 + 0.039 * Math.cos(f * 130)
        colors[k] = (0.768 + 0.174 * f) * kink
        colors[k + 1] = (0.228 + 0.224 * f) * kink
        colors[k + 2] = (0.166 + 0.182 * f) * kink
      } else {
        colors[k] = data.red[i]
        colors[k + 1] = data.green[i]
        colors[k + 2] = data.blue[i]
      }
    }
  const uv = new Float32Array((positions.length / 3) * 2)
  const geo = new R.Geometry({
    positions,
    colors,
    indices,
    uv,
    normals: new Float32Array(positions.length),
  })
  geo.attributes.position.setUsage(R.StreamDrawUsage)
  geo.attributes.normal.setUsage(R.StreamDrawUsage)
  const mesh = new R.Mesh(geo, material)
  mesh.name = tail ? 'Mimo • tapering tail' : 'Mimo • knitted sleeves and legs'
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  let variant = -1
  function update() {
    if (!tail && vm.s.coatStyle !== variant) {
      variant = vm.s.coatStyle
      for (let i = 0; i < data.x.length; i++)
        for (let j = 0; j < n; j++) {
          const k = (i * n + j) * 3
          colors[k] = data.red[i]
          colors[k + 1] = data.green[i]
          colors[k + 2] = data.blue[i]
          uv[(i * n + j) * 2] = data.cloth[i]
        }
      geo.attributes.color.needsUpdate = geo.attributes.uv.needsUpdate = true
    }
    for (let i = 0; i < data.x.length; i++)
      for (let j = 0; j < n; j++) {
        const k = (i * n + j) * 3
        const u = (tail ? data.radius[i] : data.w[i]) * co[j]
        const v = (tail ? data.radius[i] : data.d[i]) * sn[j]
        positions[k] = data.x[i] + data.ux[i] * u + data.vx[i] * v
        positions[k + 1] = data.y[i] + data.uy[i] * u + data.vy[i] * v
        positions[k + 2] = data.z[i] + data.uz[i] * u + data.vz[i] * v
      }
    geo.attributes.position.needsUpdate = true
    geo.computeVertexNormals()
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.removeFromParent()
      geo.dispose()
    },
  }
}
