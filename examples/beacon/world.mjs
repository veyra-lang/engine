import * as R from '@veyra-lang/engine/render'
import { createNav } from '@veyra-lang/engine/nav'

const tau = 2 * Math.PI
const { sin, cos } = Math
const clamp = x => Math.min(1, Math.max(0, x))
function rng(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}
const paint = (hex, shade = 1) => new R.RGB(hex).multiplyScalar(shade)
const point = (x, y, z) => new R.Vec3(x, y, z)
const ochre = 0xefad4e,
  red = 0xdb4b30,
  dark = 0x243847,
  cream = 0xfff0bd
const roofs = [red, 0xb64432, 0x314b62, 0xce5534, 0xe56939]
const wood = 0x92593b
function surface() {
  const positions = [],
    colors = []
  return {
    tri(a, b, c, color) {
      positions.push(...a, ...b, ...c)
      for (let j = 0; j < 3; j++) colors.push(color.r, color.g, color.b)
    },
    geometry() {
      return new R.Geometry({ positions, colors }).computeVertexNormals()
    },
  }
}

export function createWorld({ cellSize = Infinity } = {}) {
  const random = rng(714)
  const scene = new R.Scene(),
    source = new R.Group()
  const shapes = new Map(),
    mats = new Map(),
    derived = []
  const region = []
  const settings = { sun: 0xffe1ad, ground: 0x8c99b7, sky: 0xcce8ff, haze: 0xcce5ea }
  const sun = new R.Sun(settings.sun, 3.28)
  sun.position.set(-24, 35, 18)
  sun.castShadow = true
  sun.shadow.camera = new R.Orthographic(-24, 24, 22, -22, 0.3, 97)
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 1.55
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00013
  const rim = new R.Sun(0xffbb89, 1.5)
  rim.position.set(6, 9, -18)
  const hemi = new R.Hemisphere(settings.sky, settings.ground, 1.87)
  scene.fog = new R.Fog(settings.haze, 46, 100)
  scene.background = paint(settings.haze)
  scene.add(sun, rim, hemi)
  const colored = new R.Diffuse({ vertexColors: true })
  const seaPaint = new R.Diffuse({ vertexColors: true })
  mats.set('rock', colored)
  mats.set('sea', seaPaint)
  const shape = (id, make) => {
    if (!shapes.has(id)) shapes.set(id, make())
    return shapes.get(id)
  }
  const material = (color, flat = false) => {
    if (color instanceof R.Paint) return color
    const key = color + ':' + flat
    if (!mats.has(key)) mats.set(key, flat ? new R.Flat({ color }) : new R.Diffuse({ color }))
    return mats.get(key)
  }
  const cube = shape('box', () => R.box())
  const cylinder = shape('cylinder', () => R.cylinder(0.5, 0.5, 1, 16))
  const cone = shape('cone', () => R.cone(0.5, 1, 9))
  const stone = shape('stone', () => R.icosahedron(0.53, 0))
  const spot = shape('circle', () => R.circle(0.5, 15).rotateX(-Math.PI / 2))
  const make = (parent, geo, color, x, y, z, w = 1, h = 1, d = 1, yaw = 0, tilt = 0, pitch = 0) => {
    const obj = new R.Mesh(geo, material(color))
    obj.renderOrder = geo.id
    obj.position.set(x, y, z)
    obj.rotation.set(pitch, yaw, tilt, 'YXZ')
    obj.scale.set(w, h, d)
    parent.add(obj)
    return obj
  }
  const box = (parent, ...args) => make(parent, cube, ...args)
  const part = (parent, x, y, z, yaw = 0, k = 1) => {
    const o = new R.Group()
    o.position.set(x, y, z)
    o.rotation.y = yaw
    o.scale.setScalar(k)
    parent.add(o)
    return o
  }
  const islands = surface()
  function island(x, z, w, d, h, tint, seed) {
    const phase = seed * 0.721
    const jag = a =>
      1 + 0.075 * sin(3 * a + phase) + 0.05 * cos(7 * a + phase) + 0.033 * sin(12 * a + phase)
    const ring = (scale, y) =>
      Array.from({ length: 68 }, (_, i) => {
        const a = (i * tau) / 68
        const r = jag(a) * scale
        return [x + cos(a) * r * w, y, z + sin(a) * r * d]
      })
    const data = islands
    let lower = ring(1.16, -0.08)
    for (const [size, height, col] of [
      [1.08, 0.074, 0xbeb99a],
      [1, 0.18, 0xb9a47c],
      [0.975, h * 0.54, 0x655e63],
      [0.92, h * 0.85, 0x877573],
      [0.9, h - 0.14, 0xab945f],
      [0.88, h, tint],
    ]) {
      const high = ring(size, height)
      for (let i = 0; i < lower.length; i++) {
        const j = (i + 1) % lower.length
        const shade = paint(col, 0.74 + 0.4 * random())
        data.tri(lower[i], high[i], high[j], shade)
        data.tri(lower[i], high[j], lower[j], shade.clone().multiplyScalar(0.93 + 0.12 * random()))
      }
      lower = high
    }
    for (let i = 0; i < lower.length; i++)
      data.tri([x, h, z], lower[(i + 1) % lower.length], lower[i], paint(tint))

    const land = {
      x,
      z,
      w,
      d,
      h,
      tint,
      edge(a, b) {
        const u = (a - x) / w,
          v = (b - z) / d
        return (Math.hypot(u, v) - jag(Math.atan2(v, u))) * Math.min(w, d)
      },
    }
    region.push(land)
    for (let i = 0; i < Math.floor(6 * (w + d)); i++) {
      const a = random() * tau,
        s = 0.96 + random() * 0.1,
        r = s * jag(a)
      const cx = x + w * cos(a) * r,
        cz = z + d * sin(a) * r
      const k = (0.45 + random() * 0.94) * Math.min(1, w / 3)
      const high = (h - 0.24) * k
      const b = make(
        source,
        stone,
        [0x625966, 0x988576, 0x837979, 0x697076][i % 4],
        cx,
        0.09 + high * 0.3,
        cz,
        0.78 * k,
        high,
        0.8 * k,
        a,
        random() * 0.4,
      )
      if (i % 4 === 0) b.rotation.x = 0.3
    }
    return land
  }
  const groveColors = [0x326946, 0x14504b, 0x28685a, 0x317555, 0x205c4d]
  function fir(x, y, z, k) {
    const tree = part(source, x, y, z, random() * tau, k)
    make(tree, spot, 0x708637, 0.04, 0.018, 0, 0.74, 1, 0.54)
    box(tree, wood, 0, 0.36, 0, 0.13, 0.7, 0.13)
    const j = Math.floor(random() * groveColors.length)
    make(tree, cone, groveColors[j], 0, 0.89, 0, 0.94, 1.18, 0.94)
    make(tree, cone, groveColors[(j + 2) % 5], 0, 1.27, 0, 0.78, 1.1, 0.78, 0.25)
    make(tree, cone, iTip(j), 0, 1.68, 0, 0.62, 0.96, 0.62, 0.7)
  }
  function iTip(i) {
    return [0x4d8a4c, 0x3d8055, 0x40825b, 0x70a14e, 0x578f52][i]
  }
  function forest(land, n, clear = () => false) {
    const used = []
    for (let i = 0; i < n * 6 && used.length < n; i++) {
      const x = land.x + (random() * 2 - 1) * land.w,
        z = land.z + (random() * 2 - 1) * land.d
      const k = 0.35 + random() * 0.86
      if (
        land.edge(x, z) > -Math.min(land.d, land.w) * 0.2 ||
        clear(x, z) ||
        used.some(a => Math.hypot(a.x - x, a.z - z) < 0.38 * (a.k + k))
      )
        continue
      fir(x, land.h, z, k)
      used.push({ x, z, k })
    }
  }
  const gable = shape('gable', () => {
    const geo = surface()
    const c = paint(0xffffff)
    geo.tri([-0.5, 0, 0], [0.5, 0, 0], [0, 1, 0], c)
    geo.tri([0.5, 0, 0], [-0.5, 0, 0], [0, 1, 0], c)
    return geo.geometry()
  })
  const glint = material(0xffd476, true)
  function house(x, y, z, k, turn, i) {
    const o = part(source, x, y, z, turn, k)
    const wall = [cream, 0xffc66d, 0xeaf0d9, 0xe68d57, 0xffecc7, 0x8ebfc5, 0xebcd8d][i % 7]
    const roof = roofs[i % 5]
    const h = 1.05 + (i % 3) * 0.26
    const wide = 1.44,
      deep = 1.28
    box(o, 0x736d45, 0.09, 0.02, -0.06, 1.64, 0.04, 1.45)
    box(o, 0x80705d, 0, 0.1, 0, 1.5, 0.2, 1.34)
    box(o, wall, 0, 0.115 + h / 2, 0, wide, h, deep)
    const top = h + 0.11
    for (const s of [-1, 1]) {
      make(o, gable, wall, 0, top, s * 0.64, wide, 0.58, 1)
      box(o, roof, s * 0.403, top + 0.27, 0, 1.07, 0.11, 1.57, 0, -s * 0.655)
      for (const j of [-1, 1])
        box(o, cream, s * 0.415, top + 0.235, j * 0.784, 1.079, 0.07, 0.055, 0, -s * 0.655)
      box(o, dark, s * 0.723, h * 0.64, 0, 0.035, 0.44, 0.52)
      box(o, cream, s * 0.745, h * 0.64, 0, 0.024, 0.45, 0.042)
      for (const j of [-1, 1]) {
        const xx = 0.456 * j,
          zz = 0.656 * s
        box(o, dark, xx, h * 0.64, zz, 0.292, 0.38, 0.034)
        box(o, cream, xx, h * 0.64 - 0.204, zz, 0.37, 0.048, 0.075)
        box(o, cream, xx, h * 0.64, zz + 0.021 * s, 0.025, 0.37, 0.025)
        if (i % 3 !== 1) box(o, glint, xx - 0.066, h * 0.64, zz + 0.018 * s, 0.098, 0.291, 0.02)
      }
    }
    box(o, roof, 0, top + 0.58, 0, 0.135, 0.12, 1.58)
    box(o, 0xf8dfb6, 0.425, top + 0.53, -0.32, 0.23, 0.65, 0.24)
    box(o, 0x693d36, 0.425, top + 0.88, -0.32, 0.29, 0.094, 0.3)
    box(o, dark, 0, 0.47, 0.659, 0.34, 0.79, 0.08)
    box(o, 0x35706b, 0, 0.435, 0.701, 0.24, 0.67, 0.018)
    box(o, ochre, 0.065, 0.45, 0.718, 0.036, 0.045, 0.015)
    box(o, cream, 0, 0.08, 0.8, 0.45, 0.09, 0.32)
    make(o, cylinder, dark, 0, top + 0.171, 0.651, 0.19, 0.04, 0.19, 0, 0, Math.PI / 2)
  }
  function dock(x, z, length, turn = 0) {
    const o = part(source, x, 0, z, turn)
    for (let j = 0; j < length; j++) {
      box(o, j % 3 === 0 ? 0xc5945e : 0xb17948, 0, 0.38, j * 0.24, 1.27, 0.11, 0.222)
      if (j % 4 === 0)
        for (const s of [-1, 1]) {
          make(o, cylinder, wood, s * 0.55, 0.29, j * 0.24, 0.14, 0.92, 0.14)
          make(o, cylinder, cream, s * 0.55, 0.652, j * 0.24, 0.151, 0.068, 0.151)
        }
    }
    for (const s of [-1, 1])
      box(o, 0x57382e, s * 0.435, 0.285, length * 0.12 - 0.12, 0.14, 0.18, length * 0.24)
    for (let i = 0; i < 3; i++) {
      const a = part(
        o,
        i === 1 ? 0.13 : -0.28,
        i === 2 ? 0.9 : 0.43,
        i === 1 ? 1.6 : 1.28,
        0.14 * i,
      )
      box(a, 0xde9a4e, 0, 0.225, 0, 0.46, 0.45, 0.45)
      for (const s of [-1, 1]) box(a, wood, 0.145 * s, 0.225, 0, 0.04, 0.47, 0.46)
    }
  }
  function stairs(x, z, y, count) {
    const rise = (y - 0.38) / count
    for (let i = 0; i <= count; i++) {
      const zz = z + i * 0.2,
        yy = y - i * rise
      box(source, i % 2 === 0 ? 0xa16b40 : 0xb68254, x, yy - 0.052, zz, 1.06, 0.106, 0.208)
      if (i % 3 === 0)
        for (const s of [-1, 1]) {
          box(source, wood, x + s * 0.49, yy + 0.16, zz, 0.061, 1.08, 0.061)
          box(source, cream, x + s * 0.49, yy + 0.7, zz, 0.083, 0.071, 0.083)
        }
    }
    const length = Math.hypot(count * 0.2, count * rise)
    for (const side of [-1, 1])
      for (const off of [-0.135, 0.53]) {
        box(
          source,
          off > 0 ? 0xc28953 : 0x854f35,
          x + side * 0.487,
          (y + 0.38) / 2 + off,
          z + count * 0.1,
          0.083,
          0.11,
          length + 0.1,
          0,
          0,
          Math.atan2(rise, 0.2),
        )
      }
  }
  function fence(x, z, y, n, yaw) {
    const root = part(source, x, y, z, yaw)
    for (let i = 0; i <= n; i++) {
      box(root, 0xf0d090, i * 0.54, 0.193, 0, 0.07, 0.39, 0.07)
      make(root, cone, cream, i * 0.54, 0.412, 0, 0.12, 0.065, 0.12)
    }
    for (const h of [0.12, 0.294]) box(root, 0xeac57d, n * 0.27, h, 0, n * 0.54, 0.052, 0.048)
  }
  function bushes(land, times, clear) {
    for (let i = 0; i < times; i++) {
      const x = land.x + land.w * (random() * 1.84 - 0.92),
        z = land.z + land.d * (random() * 1.84 - 0.92)
      if (land.edge(x, z) > -0.81 || clear(x, z)) continue
      const k = 0.22 + random() * 0.38
      make(source, stone, i % 2 === 0 ? 0x678932 : 0x709c3f, x, land.h + k * 0.23, z, k * 1.4, k, k)
      for (let b = 0; b < 4; b++) {
        const a = random() * tau
        make(
          source,
          stone,
          [0xf8c45b, 0xfff5cb, 0xf97845][i % 3],
          x + cos(a) * k * 0.54,
          land.h + 0.149,
          z + sin(a) * k * 0.42,
          0.104,
          0.16,
          0.104,
        )
      }
    }
  }
  function tower(x, y, z) {
    const t = part(source, x, y, z, -0.29)
    make(t, cylinder, 0x68605a, 0, 0.165, 0, 2.68, 0.33, 2.68)
    make(t, cylinder, cream, 0, 0.45, 0, 2.39, 0.27, 2.39)
    const stripes = 5
    for (let i = 0; i < stripes; i++) {
      const base = 1.98 - i * 0.139
      const drum = shape('tower' + i, () => R.cylinder((base - 0.139) / 2, base / 2, 0.96, 24))
      make(t, drum, i % 2 ? red : 0xfff5d4, 0, 1.055 + 0.96 * i, 0)
      if (i > 0) {
        const a = i * 0.72 - 0.86
        const win = part(
          t,
          (sin(a) * (base - 0.06)) / 2,
          1.055 + 0.96 * i,
          (cos(a) * (base - 0.06)) / 2,
          a,
        )
        box(win, dark, 0, 0, 0, 0.25, 0.48, 0.07)
        box(win, glint, 0, 0.04, 0.045, 0.13, 0.27, 0.033)
        box(win, cream, 0, -0.26, 0.037, 0.33, 0.075, 0.18)
      }
    }
    box(t, dark, 0, 1.09, 0.96, 0.62, 1.18, 0.15)
    box(t, 0x247272, 0, 1.085, 1.045, 0.45, 1.07, 0.04)
    make(t, cylinder, 0x20404c, 0, 5.46, 0, 1.95, 0.22, 1.95)
    make(t, cylinder, cream, 0, 5.63, 0, 2.25, 0.16, 2.25)
    make(t, cylinder, dark, 0, 5.74, 0, 2.32, 0.08, 2.32)
    for (let i = 0; i < 18; i++) {
      const a = (i * tau) / 18
      box(t, dark, 1.06 * cos(a), 6.03, 1.06 * sin(a), 0.048, 0.59, 0.048)
      if (i % 3 === 0) box(t, dark, 0.64 * cos(a), 6.55, 0.64 * sin(a), 0.083, 1.6, 0.083)
    }
    const rail = shape('rail', () => R.torus(1.07, 0.031, 5, 36).rotateX(Math.PI / 2))
    make(t, rail, dark, 0, 6.33, 0)
    make(t, rail, dark, 0, 6.08, 0)
    make(t, cylinder, red, 0, 5.95, 0, 1.38, 0.35, 1.38)
    make(t, cylinder, glint, 0, 6.62, 0, 1.17, 1, 1.17)
    make(t, cylinder, dark, 0, 7.14, 0, 1.6, 0.17, 1.6)
    make(t, cone, red, 0, 7.55, 0, 1.86, 0.77, 1.86)
    make(t, cylinder, dark, 0, 8.12, 0, 0.07, 0.82, 0.07)
    make(t, stone, ochre, 0, 8.55, 0, 0.2, 0.2, 0.2)
    box(t, red, 0.379, 8.235, 0, 0.721, 0.252, 0.049)
    box(t, cream, 0.28, 8.235, 0.028, 0.055, 0.252, 0.01)
  }

  const town = island(-6, -0.9, 6.25, 5.5, 1.1, 0x9bb751, 1)
  const beacon = island(6.45, -0.55, 4.7, 4.45, 2.82, 0xa0b758, 3)
  const hills = [
    [-14, -10, 6.4, 5, 2.6],
    [-3, -13, 5.8, 4, 1.6],
    [11, -14, 8.3, 6, 2.2],
    [19, -4, 5.8, 6, 1.41],
    [-19, 3, 5.9, 7, 2.1],
    [-14, 12, 3.2, 2.4, 0.95],
    [14, 11, 4, 3, 1.25],
  ]
  for (const [x, z, w, d, h] of hills) forest(island(x, z, w, d, h, 0x799948, x), 105)
  const coastline = islands.geometry()
  derived.push(coastline)
  make(source, coastline, colored, 0, 0, 0)
  const houses = [
    [-9, -2, 0.98, 0.53],
    [-7.15, -2.6, 1.08, -0.25],
    [-4.74, -2.82, 0.86, 0.24],
    [-8.07, -0.38, 0.89, -0.22],
    [-5.91, -0.33, 1.09, 0.1],
    [-3.75, -0.51, 1, 0.65],
    [-7.55, 1.53, 0.8, 0.27],
    [-4.85, 1.5, 0.86, 0.15],
    [-2.53, 1.01, 0.76, -0.11],
  ]
  for (const [j, [x, z, k, a]] of houses.entries()) house(x, town.h, z, k, a, j)
  forest(
    town,
    40,
    (x, z) => houses.some(h => Math.hypot(x - h[0], z - h[1]) < 1.22) || (x > -7 && z > 0),
  )
  box(source, 0xaea37e, -5.7, 1.114, 1.51, 6.92, 0.035, 0.5)
  box(source, 0xc4a476, -6.21, 1.113, 2.61, 0.78, 0.04, 2.25)
  box(source, 0xbb9868, -6.21, 1.17, 3.67, 1.13, 0.13, 1.02)
  stairs(-6.21, 4.2, 1.21, 6)
  dock(-6.21, 5.62, 14)
  fence(-8.3, 2.48, 1.1, 3, -0.11)
  fence(-5.55, 2.49, 1.1, 4, 0.085)
  dock(-3.76, 3.08, 12, -0.42)
  tower(6.65, beacon.h, -0.95)
  house(5.1, beacon.h, 0.86, 0.75, 0.13, 6)
  forest(
    beacon,
    32,
    (x, z) =>
      Math.hypot(x - 6.65, z + 0.95) < 1.73 || Math.hypot(x - 5.1, z - 0.86) < 1.24 || z > 1.2,
  )
  for (let i = 0; i < 13; i++)
    box(source, 0xdec49a, 6.49 - 0.19 * i, 2.812, 1.13 + 0.081 * i, 0.36, 0.064, 0.38, i * 0.35)
  box(source, 0xb07848, 4.12, 2.84, 2.88, 1.12, 0.14, 1.34)
  stairs(4.12, 3.58, 2.91, 15)
  dock(4.12, 6.8, 9, 0.1)
  fence(5.01, 2.18, 2.82, 5, -0.03)
  fence(8.21, 1.9, 2.82, 3, 0.58)
  bushes(beacon, 110, (x, z) => x < 5.4 || Math.hypot(x - 6.65, z + 0.95) < 1.45)
  bushes(
    town,
    150,
    (x, z) => houses.some(h => Math.hypot(x - h[0], z - h[1]) < 1.07) || Math.abs(x + 6.21) < 0.6,
  )

  // Far ridges run in four broken chains with a winding channel between them.
  for (let i = 0; i < 54; i++) {
    const a = (i * tau) / 54,
      k = 6 + random() * 15
    const x = (36 + random() * 12) * cos(a),
      z = (31 + random() * 10) * sin(a)
    make(
      source,
      stone,
      [0x538090, 0x5e8b97, 0x527781][i % 3],
      x,
      k * 0.08,
      z,
      10 + random() * 14,
      k,
      16,
      a,
      0.23,
    )
    if (k > 15) make(source, stone, 0xe9ecdc, x, k * 0.342, z, 9, k * 0.49, 8, a, 0.23)
  }
  const coast = (x, z) => Math.min(...region.map(r => r.edge(x, z)))
  const n = 156,
    water = new R.Geometry()
  const pos = [],
    colors = [],
    index = []
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = (i - n / 2) * 0.5,
        z = (j - n / 2) * 0.5,
        dist = coast(x, z)
      const k = pos.length / 3
      pos.push(x, 0, z)
      const tint = paint(0x39cab1)
        .lerp(paint(0x087796), clamp((dist - 0.2) / 5))
        .lerp(paint(0x275574), clamp((dist - 3) / 11))
      if (dist < 0.44) tint.lerp(paint(0xb2edcd), clamp(1 - (dist - 0.03) * 2.3))
      tint.multiplyScalar(0.93 + 0.09 * random()).toArray(colors, colors.length)
      if (i < n && j < n) index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
    }
  water
    .setAttribute('position', new R.FloatAttribute(pos, 3))
    .setAttribute('color', new R.FloatAttribute(colors, 3))
    .setIndex(index)
  derived.push(water)
  const sea = make(scene, water, seaPaint, 0, 0, 0)
  sea.receiveShadow = true
  box(scene, material(0x275574, true), 0, -0.12, 0, 400, 0.2, 400)
  const waves = new R.Instances(cube, material(0x64c5cb, true), 550)
  const pose = new R.Node()
  const glints = Array.from({ length: waves.count }, (_, i) => {
    waves.setColorAt(i, paint(random() < 0.18 ? 0xf0f2cd : 0x398faa))
    return [
      (random() - 0.5) * 55,
      0.019,
      (random() - 0.5) * 38,
      random() * tau,
      0.065 + 0.4 * random(),
    ]
  })
  scene.add(waves)
  // The boat steers in the same coordinate system as the rendered coast.
  const nav = createNav({ width: 128, depth: 96, x: -24, z: -18, size: 0.375, reach: 5 })
  for (let c = 0; c < nav.width * nav.depth; c++) {
    const [x, z] = nav.centre(c)
    if (
      coast(x, z) < 0.48 ||
      (x > -7.44 && x < -5.32 && z < 9.6 && z > 2.5) ||
      (x > -5.82 && x < -3.1 && z > 2 && z < 6.73) ||
      (x > 3.2 && x < 5.49 && z > 2 && z < 9.6)
    )
      nav.set(c, 0)
  }
  const boat = new R.Group()
  make(boat, stone, 0x13354c, 0, 0.135, 0, 1.18, 0.64, 2.75)
  make(boat, stone, red, 0, 0.26, 0, 1.14, 0.53, 2.75)
  box(boat, cream, 0, 0.394, 0, 0.98, 0.12, 1.64)
  box(boat, ochre, 0, 0.67, 0.05, 0.8, 0.48, 0.91)
  box(boat, dark, 0, 0.78, 0.05, 0.82, 0.22, 0.93)
  for (const side of [-1, 1])
    for (const z of [-0.4, 0, 0.49]) box(boat, cream, side * 0.405, 0.78, z, 0.05, 0.27, 0.044)
  box(boat, cream, 0, 0.99, 0.05, 0.96, 0.13, 1.08)
  make(boat, cylinder, dark, 0, 1.15, -0.28, 0.24, 0.35, 0.24)
  make(boat, cylinder, red, 0, 1.35, -0.28, 0.27, 0.084, 0.27)
  box(boat, 0xeee5bf, 0, 1.24, 0.25, 0.038, 0.52, 0.038)
  make(boat, spot, material(0x137e8b, true), 0, -0.035, 0.01, 1.6, 1, 2.8)
  const routeDots = new R.Instances(cylinder, material(0xffdf85, true), 256)
  scene.add(routeDots)
  routeDots.count = 0
  const wake = new R.Instances(spot, material(0xabede2, true), 36)
  wake.count = 0
  scene.add(wake)
  const trail = []
  const autoStops = [
    [0.8, -7],
    [12, 1],
    [11, 7],
    [-10, 10],
    [-1.1, 7],
  ]
  let next = 0,
    route = [],
    arrived = false
  const go = (x, z, manual = true) => {
    if (!nav.open(nav.cell(x, z))) return false
    const start = [model.position.x, model.position.z]
    const path = nav.path(start, [x, z])
    if (!path || !path.reached || path.points.length < 2) return false
    route = path.points.slice(1)
    arrived = manual
    return true
  }
  function steer(dt) {
    let distance = dt * 1.8
    while (route.length && distance > 0) {
      const [x, z] = route[0]
      const deltaX = x - model.position.x,
        deltaZ = z - model.position.z
      const len = Math.hypot(deltaX, deltaZ)
      if (len > 1e-5) {
        const k = Math.min(1, distance / len)
        model.rotation.y = Math.atan2(deltaX, deltaZ)
        model.position.x += k * deltaX
        model.position.z += k * deltaZ
      }
      if (len <= distance) route.shift()
      distance -= len
    }
    if (!route.length && !arrived) go(...autoStops[next++ % autoStops.length], false)
    let count = 0
    let x = model.position.x,
      z = model.position.z
    if (arrived)
      for (const [tx, tz] of route) {
        const len = Math.hypot(tx - x, tz - z),
          steps = Math.ceil(len / 0.54)
        for (let i = 1; i <= steps && count < routeDots.capacity; i++) {
          const k = i / steps
          pose.position.set(x + (tx - x) * k, 0.055, z + (tz - z) * k)
          const d = i === steps ? 0.24 : 0.116
          pose.scale.set(d, 0.04, d)
          pose.updateMatrix()
          routeDots.setMatrixAt(count++, pose.matrix)
        }
        x = tx
        z = tz
      }
    routeDots.count = count
    if (count) routeDots.instanceMatrix.needsUpdate = true
  }
  const flock = Array.from({ length: 9 }, (_, i) => {
    const group = new R.Group()
    group.scale.setScalar(0.7 + random() * 0.43)
    const wings = [-1, 1].map(s =>
      box(group, 0xeff1da, s * 0.24, 0, 0, 0.51, 0.044, 0.123, 0, s * 0.2),
    )
    const body = box(group, dark, 0, 0, 0, 0.11, 0.113, 0.35)
    return { group, wings, body }
  })
  const birds = new R.Instances(cube, material(0xffffff), flock.length * 3)
  for (let i = 0; i < flock.length; i++) {
    const { wings, body } = flock[i]
    const parts = [...wings, body]
    parts.forEach((part, j) => birds.setColorAt(i * 3 + j, part.material.color))
  }
  scene.add(birds)
  // Batching is opt-in. Use the same source, camera, geometry and materials
  // in both views. The moving boat, birds and water remain live.
  for (const group of [source, boat])
    group.traverse(node => {
      if (node.isMesh && node.material.kind !== 'flat') {
        node.castShadow = node.geometry !== spot
        node.receiveShadow = true
      }
    })
  const batch = R.batchMeshes(source, { mergeColors: true, cellSize })
  const tug = R.batchMeshes(boat, { mergeColors: true })
  const model = part(scene, 1, 0.07, 7.5)
  model.add(tug.group)
  const caster = new R.Raycaster()
  const floor = new R.Plane(point(0, 1, 0), 0)
  let grouped = true
  scene.add(batch.group)
  const toggle = enabled => {
    if (enabled === grouped) return
    scene.remove(grouped ? batch.group : source)
    model.remove(grouped ? tug.group : boat)
    grouped = enabled
    model.add(grouped ? tug.group : boat)
    scene.add(grouped ? batch.group : source)
  }
  let t = 0,
    lastTrail = -1
  function tick(dt) {
    t += dt
    steer(dt)
    model.position.y = 0.084 + 0.028 * sin(t * 2.4)
    model.rotation.z = 0.056 * sin(1.9 * t)
    model.rotation.x = 0.036 * cos(t * 3.7)
    if (t - lastTrail > 0.091) {
      lastTrail = t
      if (route.length) trail.unshift([model.position.x, model.position.z, model.rotation.y, t])
      if (trail.length > 18) trail.pop()
    }
    let n = 0
    for (const [x, z, turn, start] of trail) {
      const age = t - start
      if (age >= 1.85) break
      for (const s of [-1, 1]) {
        const k = s * (0.25 + age * 0.38)
        pose.position.set(x + cos(turn) * k, 0.037, z - sin(turn) * k)
        pose.scale.set(0.13 * (2 - age), 1, 0.25 * (2 - age))
        pose.rotation.y = turn
        pose.updateMatrix()
        wake.setMatrixAt(n++, pose.matrix)
      }
    }
    wake.count = n
    wake.instanceMatrix.needsUpdate = true
    pose.rotation.y = 0
    for (let i = 0; i < glints.length; i++) {
      const [x, y, z, k, len] = glints[i]
      pose.position.set(x + 0.22 * cos(t + k), y, z + 0.14 * sin(k + t))
      pose.scale.set(len * (0.68 + 0.5 * sin(k + t * 2)), 0.012, 0.028)
      pose.updateMatrix()
      waves.setMatrixAt(i, pose.matrix)
    }
    waves.instanceMatrix.needsUpdate = true
    flock.forEach(({ group, wings }, i) => {
      const r = 10 + 2 * sin(i * 31),
        a = t * 0.115 + i * 0.21
      group.position.set(
        sin(a) * r,
        5.4 + 1.15 * sin(i * 5) + 0.3 * cos(a * 5),
        cos(a) * r * 0.5 - 3,
      )
      group.rotation.y = a
      wings[0].rotation.z = -0.18 - 0.36 * sin(4 * t + i)
      wings[1].rotation.z = -wings[0].rotation.z
      group.updateWorldMatrix(false, true)
      birds.setMatrixAt(i * 3, wings[0].matrixWorld)
      birds.setMatrixAt(i * 3 + 1, wings[1].matrixWorld)
      birds.setMatrixAt(i * 3 + 2, flock[i].body.matrixWorld)
    })
    birds.instanceMatrix.needsUpdate = true
  }
  go(1, -6, false)
  tick(0)
  return {
    scene,
    boat: model,
    stats: batch.stats,
    tick,
    toggle,
    get grouped() {
      return grouped
    },
    get moving() {
      return route.length > 0
    },
    get clock() {
      return t
    },
    subject(mode) {
      return mode === 'boat'
        ? model.localToWorld(point(0, 0.8, 0))
        : point(6.65, beacon.h + 6.62, -0.95)
    },
    // Use the actual transformed surfaces. Decorative water glints,
    // route marks and transparent wake lines should not steal focus.
    pick(camera, x, y) {
      caster.setFromCamera({ x, y }, camera)
      const near = camera.near
      const hits = caster.intersectObjects([model, grouped ? batch.group : source, sea])
      return (
        hits.find(h => h.point.clone().applyMatrix4(camera.matrixWorldInverse).z <= -near)?.point ??
        null
      )
    },
    navigate(camera, x, y) {
      caster.setFromCamera({ x, y }, camera)
      const hit = caster.ray.intersectPlane(floor, point(0, 0, 0))
      if (!hit) return false
      const staticHit = caster.intersectObject(grouped ? batch.group : source)[0]
      if (staticHit && staticHit.distance < caster.ray.origin.distanceTo(hit)) return false
      return go(hit.x, hit.z)
    },
    resumeRoute() {
      arrived = false
      route = []
    },
    dispose() {
      caster.clearIndex()
      batch.dispose()
      tug.dispose()
      birds.dispose()
      sun.shadow.dispose()
      for (const g of [...shapes.values(), ...derived, ...mats.values(), waves, wake, routeDots])
        g.dispose()
      scene.clear()
      source.clear()
    },
  }
}
