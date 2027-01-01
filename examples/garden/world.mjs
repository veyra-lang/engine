import * as R from '@veyra-lang/engine/render'

const pi = Math.PI,
  tau = 2 * pi
const { cos, sin } = Math
export function garden() {
  let seed = 193
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const scene = new R.Scene(),
    source = new R.Group()
  scene.background = new R.RGB(0x132037)
  scene.fog = new R.Fog(0x244363, 13, 33)
  const sun = new R.Sun(0xb1d6ff, 1.15)
  sun.position.set(7, 12, -11)
  sun.castShadow = true
  sun.shadow.camera = new R.Orthographic(-9, 9, 9, -9, 0.1, 40)
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.014
  const ambient = new R.Hemisphere(0xb9dbff, 0x9b91c7, 1.08)
  const lamp = new R.PointLight(0x66f7ff, 3, 5.8)
  const core = new R.PointLight(0xffad56, 3, 5)
  lamp.position.set(0, 1, 0)
  core.position.set(0, 0.55, 1)
  scene.add(sun, ambient, lamp, core)
  const colors = new Map()
  function paint(c, flat) {
    const key = c + (flat ? 'f' : 'd')
    if (!colors.has(key))
      colors.set(key, flat ? new R.Flat({ color: c, fog: false }) : new R.Diffuse({ color: c }))
    return colors.get(key)
  }
  const glows = []
  function halo(x, y, z, width, intensity, color) {
    const radial = [],
      tints = []
    function vertex(r, t) {
      radial.push(cos(t) * r * width, sin(t) * r * width, 0)
      const k = (1 - r) ** 5
      const tint = new R.RGB(color).multiplyScalar(k)
      tints.push(tint.r, tint.g, tint.b)
    }
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 36; i++) {
        const a = (tau * i) / 36,
          b = (tau * (i + 1)) / 36,
          r = j / 12,
          s = (j + 1) / 12
        vertex(r, a)
        vertex(s, a)
        vertex(s, b)
        if (j) {
          vertex(r, a)
          vertex(s, b)
          vertex(r, b)
        }
      }
    const obj = new R.Mesh(
      new R.Geometry({ positions: radial, colors: tints }).computeVertexNormals(),
      new R.Flat({
        vertexColors: true,
        transparent: true,
        opacity: intensity,
        blending: 'add',
        depthWrite: false,
        side: 'both',
        fog: false,
      }),
    )
    scene.add(obj)
    obj.position.set(x, y, z)
    glows.push(obj)
    return obj
  }
  const shapes = {
    block: R.box(),
    rock: R.icosahedron(0.52, 0),
    leaf: R.octahedron(0.57),
    drum: R.cylinder(0.5, 0.5, 1, 40),
    post: R.cylinder(0.5, 0.5, 1, 8),
    cone: R.cone(0.5, 1, 10),
    dish: R.cylinder(0.5, 0.37, 1, 32),
    disk: R.circle(0.5, 48).rotateX(-pi / 2),
    edge: R.ring(0.482, 0.5, 72).rotateX(-pi / 2),
    line: R.ring(0.496, 0.5, 96).rotateX(-pi / 2),
    sphere: R.sphere(0.5, 18, 12),
  }
  function piece(
    kind,
    c,
    x,
    y,
    z,
    w = 1,
    h = w,
    d = w,
    yaw = 0,
    tilt = 0,
    roll = 0,
    lit = true,
    parent = source,
  ) {
    const m = typeof c === 'number' ? paint(c, !lit) : c
    const obj = new R.Mesh(typeof kind === 'string' ? shapes[kind] : kind, m)
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(roll, yaw, tilt, 'YXZ')
    obj.castShadow = lit && parent === source
    obj.receiveShadow = lit
    parent.add(obj)
    return obj
  }
  const glow = (...args) => piece(...args, 0, 0, 0, false)
  const gem = 0xffce78,
    teal = 0x7dffea,
    stone = 0x425671,
    iron = 0x1e2d41,
    bronze = 0xb48451
  // A ring of distant hills and stars around the entire orbit.
  for (let i = 0; i < 54; i++) {
    const a = (tau * i) / 54,
      d = 17 + random() * 6
    piece(
      'rock',
      0x1e294b,
      sin(a) * d,
      -1,
      cos(a) * d,
      5 + random() * 6,
      7 + random() * 13,
      6,
      a,
      0.42 * random(),
    )
  }
  const moon = piece('sphere', 0xffeab7, 3.34, 4.77, -7, 1.02, 1.02, 1.02, 0, 0, 0, false)
  moon.castShadow = false
  halo(3.34, 4.77, -6.93, 1.76, 0.34, 0xffcd80)
  for (let i = 0; i < 270; i++) {
    const a = random() * tau,
      h = random() * 12 + 1.6
    const r = random() ** 3 * 0.047 + 0.008
    glow('rock', i % 3 === 0 ? 0xffd896 : 0xb8f1f3, sin(a) * 26, h, cos(a) * 26, r, r, r)
  }

  for (let i = 0; i < 135; i++) {
    const x = 8.2 * sin(146.69 * i),
      y = 2.15 + 3.7 * ((i * 1.61803) % 1)
    const size = 0.009 + 0.023 * ((i * 0.628371) % 1) ** 3
    glow('rock', i % 3 === 0 ? 0xffdb94 : 0xb9defd, x, y, -6.92, size, size, size)
  }
  const positions = [],
    colorsOfWater = []
  function facet(a, b, c, s) {
    const tint = new R.RGB(s).multiplyScalar(0.75 + random() * 0.45)
    positions.push(...a, ...b, ...c)
    for (let j = 0; j < 3; j++) colorsOfWater.push(tint.r, tint.g, tint.b)
  }
  const edge = (d, i) => [
    sin((i * tau) / 80) * d,
    -0.13 + random() * 0.035,
    cos((i * tau) / 80) * d,
  ]
  let ring = Array.from({ length: 80 }, (_, i) => edge(0.12, i))
  for (const d of [1.3, 1.85, 2.15, 2.44, 2.88, 3.36, 3.94, 4.62, 5.52, 6.8, 8.4, 11, 14, 20, 32]) {
    const next = ring.map((_, i) => edge(d, i))
    const hex = d <= 2.88 ? 0x296c81 : d <= 3.94 ? 0x254361 : d <= 5.52 ? 0x153448 : 0x122c46
    for (let i = 0; i < 80; i++) {
      const j = (i + 1) % 80
      facet(ring[i], next[i], next[j], hex)
      facet(ring[i], next[j], ring[j], hex)
    }
    ring = next
  }
  const water = new R.Mesh(
    new R.Geometry({ positions, colors: colorsOfWater }).computeVertexNormals(),
    new R.Diffuse({ vertexColors: true, side: 'both' }),
  )
  water.receiveShadow = true
  scene.add(water)
  for (let i = 0; i < 610; i++) {
    const a = random() * tau,
      d = 2.4 + random() * 8
    piece(
      'block',
      i % 8 === 0 ? 0x64b9bd : 0x315b71,
      sin(a) * d,
      -0.083,
      cos(a) * d,
      0.06 + 0.25 * random(),
      0.003,
      0.011,
      -a * 0.09,
      0,
      0,
      false,
    )
  }

  function lantern(x, y, z, k) {
    if (k > 0.75) halo(x, y + 0.46 * k, z + 0.12 * k, 1.27 * k, 0.37, 0xff8d35)
    piece('post', iron, x, y + 0.11 * k, z, 0.22 * k, 0.25 * k, 0.22 * k)
    piece('post', bronze, x, y + 0.23 * k, z, 0.32 * k, 0.075 * k, 0.32 * k)
    glow('post', 0xffb456, x, y + 0.48 * k, z, 0.27 * k, 0.49 * k, 0.27 * k)
    piece('post', iron, x, y + 0.72 * k, z, 0.34 * k, 0.08 * k, 0.34 * k)
    piece('cone', bronze, x, y + 0.87 * k, z, 0.5 * k, 0.28 * k, 0.5 * k)
    glow('rock', gem, x, y + 1.05 * k, z, 0.09 * k, 0.16 * k, 0.09 * k)
    for (let j = 0; j < 4; j++) {
      const a = (j * pi) / 2 + pi * 0.25
      piece(
        'post',
        iron,
        x + sin(a) * 0.139 * k,
        y + 0.5 * k,
        z + cos(a) * 0.139 * k,
        0.025 * k,
        0.5 * k,
        0.025 * k,
      )
    }
    for (let j = 0; j < 8 && y < 0.55; j++)
      glow(
        'block',
        j < 2 ? 0xe99d63 : 0xad6e54,
        x + random() * 0.18 - 0.09,
        -0.065,
        z + j * 0.095,
        0.05 + random() * 0.21,
        0.004,
        0.032,
      )
  }
  // Low-poly cypresses, clumps of reeds and water lilies.
  const needles = [0x143c41, 0x124443, 0x226054, 0x294f59]
  function cypress(x, y, z, k) {
    piece('post', 0x463b46, x, y + 0.78 * k, z, 0.2 * k, 1.6 * k, 0.21 * k)
    for (let j = 0; j < 4; j++) {
      const r = (1.9 - 0.32 * j) * k
      piece(
        'cone',
        needles[j],
        x,
        y + (1.22 + 0.47 * j) * k,
        z,
        r,
        (1.8 - 0.17 * j) * k,
        r,
        j * 0.5,
        0.08 * sin(x - z),
      )
    }
  }
  function shrub(x, y, z, size) {
    for (let j = 0; j < 7; j++) {
      const a = (j * tau) / 7 + random() * 0.42,
        r = size * (0.35 + random() * 0.7)
      piece(
        'leaf',
        [0x208375, 0x399377, 0x296964, 0x155454][j % 4],
        x + sin(a) * r * 0.29,
        y + 0.31 * r,
        z + cos(a) * r * 0.29,
        0.28 * r,
        r,
        0.16 * r,
        a,
        0.16,
        0.5 + random() * 0.45,
      )
    }
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      d = 7.7 + random() * 2.9,
      x = sin(a) * d,
      z = cos(a) * d
    const height = 0.48 + random() * 0.72
    piece('rock', i % 2 === 0 ? 0x34445a : 0x363c53, x, 0.05, z, 3.6, height * 2.15, 3.8, a, 0.18)
    if (z < 2.7 || Math.abs(x) > 6.8) cypress(x, height * 0.42, z, 0.54 + random() * 1.28)
    if (i % 3 === 0) shrub(x * 0.77, 0.03, z * 0.77, 1.2)
    if (i % 7 === 2 && Math.abs(x) > 2) lantern(x * 0.77, 0, z * 0.77, 0.9)
  }
  for (let i = 0; i < 60; i++) {
    const a = tau * random(),
      r = 3.04 + random() * 2.24
    const x = sin(a) * r,
      z = cos(a) * r
    const w = 0.21 + random() * 0.37
    piece(
      'disk',
      i % 2 === 0 ? 0x277869 : 0x286160,
      x,
      -0.055 + 0.01 * random(),
      z,
      w,
      1,
      w * 0.72,
      3 * a,
    )
    if (i % 4 === 0) {
      for (let j = 0; j < 7; j++) {
        const t = (j * tau) / 7
        piece(
          'leaf',
          j % 2 ? 0xde7b84 : 0xffac9d,
          x + sin(t) * w * 0.11,
          0.014,
          z + cos(t) * w * 0.11,
          w * 0.2,
          w * 0.24,
          w * 0.17,
          t,
          0,
          0.68,
        )
      }
      glow('rock', gem, x, 0.055, z, 0.07, 0.08, 0.07)
    }
  }
  // Three islands on each side frame the source without covering it.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = sign * [3.72, 4.55, 3.72][i],
        z = [1.8, -0.6, -3.48][i] + sign * 0.32,
        h = i === 2 ? 0.77 : 0.24
      piece('rock', stone, x, -0.05, z, 2.6, h * 3, 1.72, i * 0.7)
      piece('rock', 0x246456, x, h * 0.66, z, 2.3, h, 1.64, 0.5)
      shrub(x + 0.45 * sign, h, z, 0.95)
      if (i !== 1) lantern(x - sign * 0.25, h, z, i === 2 ? 1.05 : 0.82)
      if (i > 0) cypress(x + sign * 0.34, h, z - 0.22, i === 1 ? 1.12 : 1.52)
      const l = new R.PointLight(0xff973f, 1.5, 2.6)
      if (i !== 1) {
        l.position.set(x - sign * 0.25, h + 0.54, z + 0.16)
        scene.add(l)
      }
    }
  }
  // Astronomical gate. Brass ornaments and engraved arcs follow its local axis.
  for (const sign of [-1, 1]) {
    const x = sign * 2.55
    for (const [y, w, h, color] of [
      [0.03, 1.1, 0.4, iron],
      [0.34, 0.89, 0.22, stone],
      [0.5, 0.85, 0.08, bronze],
      [1.27, 0.58, 1.5, stone],
      [2.05, 0.72, 0.14, iron],
      [2.18, 0.82, 0.1, bronze],
    ]) {
      piece('block', color, x, y, -2.8, w, h, w, 0.15)
    }
    lantern(x, 2.23, -2.8, 0.82)
    for (let i = 0; i < 3; i++)
      piece('block', 0xffc272, x, 1.04 + i * 0.23, -2.48, 0.106, 0.106, 0.04, 0, pi / 4, 0, false)
  }
  const rim = R.torus(2.5, 0.113, 9, 96, pi)
  piece(rim, bronze, 0, 1.72, -2.8)
  piece(R.torus(2.32, 0.025, 8, 96, pi), gem, 0, 1.72, -2.79, 1, 1, 1, 0, 0, 0, false)
  for (let i = 1; i < 40; i++) {
    const a = (i * pi) / 40,
      x = cos(a) * 2.5,
      y = 1.72 + sin(a) * 2.5
    const k = i % 5 === 0 ? 1.85 : 1
    piece(
      'block',
      i % 5 === 0 ? gem : 0x9e805e,
      x,
      y,
      -2.667,
      0.045 * k,
      0.19 * k,
      0.038,
      0,
      a - pi / 2,
      0,
      i % 5 !== 0,
    )
  }
  // Stepped pool, inlaid stone and a luminous central nozzle.
  for (const [y, w, h, c] of [
    [-0.05, 4.22, 0.24, iron],
    [0.105, 4.02, 0.1, bronze],
    [0.23, 3.94, 0.2, stone],
    [0.34, 3.82, 0.028, 0x223b50],
    [0.4, 1.05, 0.17, bronze],
    [0.495, 0.84, 0.08, iron],
  ])
    piece('drum', c, 0, y, 0, w, h, w)
  for (const [i, r] of [3.67, 3.25, 2.36, 1.22].entries())
    glow(i === 2 ? 'edge' : 'line', i % 2 ? gem : 0x5fc7cb, 0, 0.362, 0, r, 1, r)
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32,
      mark = i % 4 === 0
    piece(
      'block',
      mark ? gem : 0x7990a0,
      sin(a) * 1.49,
      0.37,
      cos(a) * 1.49,
      mark ? 0.088 : 0.037,
      0.013,
      mark ? 0.26 : 0.135,
      a,
      0,
      0,
      !mark,
    )
    if (i % 2 === 0)
      piece('block', 0x304257, sin(a) * 2.03, 0.128, cos(a) * 2.03, 0.3, 0.36, 0.25, a)
    if (i % 4 === 0)
      piece(
        'leaf',
        i % 8 ? 0x64a3a8 : bronze,
        sin(a) * 0.51,
        0.52,
        cos(a) * 0.51,
        0.26,
        0.55,
        0.19,
        a,
        0,
        0.8,
      )
  }
  const batch = R.batchMeshes(source, { mergeColors: true })
  scene.add(batch.group)
  const stoneRing = new R.Group()
  scene.add(stoneRing)
  const bead = new R.Flat({ color: teal })
  piece('sphere', bead, 0, 0, 0, 0.22, 0.22, 0.22, 0, 0, 0, false, stoneRing)
  const ringShape = R.torus(0.23, 0.018, 7, 40)
  for (let i = 0; i < 3; i++)
    piece(
      ringShape,
      i ? bronze : teal,
      0,
      0,
      0,
      1 + i * 0.23,
      1 + i * 0.23,
      1 + i * 0.23,
      (i * pi) / 3,
      i * 0.5,
      0,
      false,
      stoneRing,
    )
  const haloCore = halo(0, 0.8, 0, 1.15, 0.44, teal)
  return {
    scene,
    lamp,
    move(x, y, z, high) {
      stoneRing.position.set(x, y, z)
      haloCore.position.set(x, y, z + 0.14)
      haloCore.material.color.set(high)
      lamp.position.set(x, y + 0.3, z)
      lamp.color.set(high)
      bead.color.set(high)
    },
    animate(t, camera) {
      for (const glow of glows) glow.quaternion.copy(camera.quaternion)
      stoneRing.rotation.set(t * 0.63, t * 0.74, t * 0.22)
      core.intensity = 2.9 + 0.38 * Math.cos(t * 2.7)
    },
  }
}
