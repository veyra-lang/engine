import { TAU, cream, brass, butter, red, jade, sea, cocoa, ink } from './kit.mjs'
const H = Math.PI / 2,
  C = Math.PI
const terracotta = '#bb5938',
  marigold = '#f0a52e',
  moss = '#618530',
  wine = '#81243f',
  bread = '#e69a36',
  steel = '#92b6ca',
  plum = '#49333e',
  night = '#204958',
  milk = '#fff7e2',
  tea = '#683524'
export function orchard(g, what = 'apple') {
  const { part, push, pop } = g
  const pear = what === 'pear',
    orange = what === 'orange'
  const h = pear ? 1.83 : 1.55,
    x = pear ? 0.172 : 0,
    y = pear ? 1.694 : orange ? 1.49 : 1.287
  part(what, pear ? '#b4ce47' : orange ? '#fa8422' : '#c92d28', 0, 0, 0, 1.56, h, 1.55, 'apple')
  part('stem', '#653325', x, y - 0.025, 0, 0.104, 0.408, 0.103, 'bark')
  part(
    'leaf',
    moss,
    x + 0.026,
    y + 0.216,
    0.012,
    0.44,
    0.49,
    0.695,
    'botanical',
    0.184,
    1.24,
    -0.128,
  )
  part(
    'leaf',
    '#a4bc4c',
    x + 0.028,
    y + 0.214,
    0.007,
    0.32,
    0.49,
    0.54,
    'botanical',
    -0.293,
    -0.18,
    0.103,
  )
}
export function preserve(g, honey = false) {
  const { part, push, pop, line } = g
  const tone = honey ? '#ed9332' : '#922039'
  const lid = honey ? jade : '#b43630'
  part('jar', tone, 0, 0, 0, 1.94, 2.13, 1.93, 'conserve')
  part('felt', '#3c2220', 0, 0.036, 0, 2.33, 2.29, 0.1, 'shade', -H)
  for (const y of [0.156, 0.274, 1.431, 1.564])
    part(
      'rim',
      y < 1 ? wine : '#ffdca0',
      0,
      y,
      0,
      y < 1 ? 1.655 : 1.59,
      y < 1 ? 1.655 : 1.59,
      0.738,
      'pot',
      H,
    )
  if (honey) {
    part('pipe', cream, 0, 0.873, 0, 1.643, 0.689, 1.646, 'cloth')
    for (const y of [0.599, 1.116]) part('pipe', tone, 0, y, 0.003, 1.657, 0.044, 1.657, 'cloth')
  }
  for (let j = 0; j < (honey ? 4 : 0); j++) {
    push(0, 0.873, 0, 0, j * H)
    part('pipe', tone, 0, 0, 0.827, 0.382, 0.021, 0.382, 'cloth', H)
    part('moon', cream, 0, 0, 0.844, 0.278, 0.292, 0.035, 'cloth', 0, 0, -0.243)
    for (const k of [-1, 1])
      part(
        'leaf',
        moss,
        k * 0.207,
        -0.047,
        0.803,
        0.109,
        0.131,
        0.223,
        'botanical',
        H,
        -0.24 * k,
        -0.73 * k,
      )
    pop()
  }
  part('ruffle', lid, 0, 1.531, 0, 2.02, 2.15, 2.02, 'check')
  part('pipe', lid, 0, 1.906, 0, 1.454, 0.144, 1.451, 'check')
  part('cord', '#f0ce94', 0, 1.827, 0, 1.671, 1.864, 1.671, 'braid')
  for (const k of [-1, 1]) {
    part(
      'loop',
      cream,
      k * 0.136,
      1.831,
      0.781,
      0.319,
      0.156,
      0.143,
      'cloth',
      0.14,
      0.26 * k,
      0.38 * k,
    )
    line('#e4b272', 0, 1.83, 0.77, k * 0.14, 1.562, 0.947, 0.043, 'cloth')
  }
}
export function bundle(g) {
  const { part, push, pop, line } = g
  part('jug', jade, 0, 0, 0, 1.44, 1.91, 1.48, 'pot')
  part('rim', butter, 0, 1.897, 0, 0.93, 0.93, 0.66, 'brass', H)
  part('rim', cream, 0, 0.659, 0, 1.359, 1.359, 0.95, 'pot', H)
  for (let j = 0; j < 10; j++) {
    const a = (TAU * j) / 10
    push(0, 0, 0, 0, a)
    part('leaf', cream, 0, 0.857, 0.62, 0.135, 0.183, 0.32, 'botanical', H, 0.023, 0)
    pop()
  }
  for (let j = 0; j < 9; j++) {
    const a = j * 2.39,
      h = 2.61 + 0.62 * (j % 3) * 0.517 + 0.29 * Math.sin(j),
      r = 0.56 + 0.242 * Math.sin(j * 3.59)
    push(0, 0, 0, 0, a)
    line(moss, 0, 1.66, 0, 0.033, h, r, 0.043, 'botanical')
    part(
      'leaf',
      j % 3 ? moss : '#86ae39',
      0,
      2.034,
      0.137,
      0.375,
      0.517,
      0.581,
      'botanical',
      0.738,
      3.8 + j * 0.27,
    )
    push(0.033, h, r, -0.423, 0.187, 0.117 * j)
    const petal = [cream, '#f8bd3d', '#ec6843'][j % 3]
    for (let n = 0; n < 8; n++) {
      const q = (TAU * n) / 8
      push(0, 0, 0, 0, 0, -q)
      part('petal', petal, 0, 0.048, 0, 0.192, 0.191, 0.238, 'botanical', H)
      pop()
    }
    part('drop', j % 3 === 1 ? tea : butter, 0, 0, 0.023, 0.174, 0.174, 0.109, 'pulp')
    pop()
    pop()
  }
}
export function plates(g, count = 5, tone = jade) {
  const { part } = g
  for (let j = 0; j < count; j++) {
    const d = 2.563 - 0.069 * (j % 4),
      y = 0.118 * j
    part('tray', j % 3 ? cream : tone, 0, y, 0, d, d * 0.61, d, 'pot')
    part('rim', j % 3 ? tone : cream, 0, y + d * 0.088, 0, d * 0.984, d * 0.984, 0.692, 'pot', H)
  }
}
export function teacup(g, tone = jade) {
  const { part } = g
  plates(g, 1, night)
  part('tea', cream, 0, 0.084, 0, 1.798, 1.992, 1.789, 'flowered')
  part('lug', tone, 0.773, 0.79, 0, 1.057, 0.922, 1.379, 'pot')
  part('rim', cream, 0, 1.322, 0, 1.855, 1.855, 0.852, 'pot', H)
  part('rim', butter, 0, 1.181, 0, 1.823, 1.823, 0.531, 'brass', H)
  part('pipe', tea, 0, 1.256, 0, 1.649, 0.032, 1.648, 'sweet')
  part('rim', '#d58e4a', 0, 1.278, 0, 1.62, 1.62, 0.358, 'pulp', H)
  for (let n = 0; n < 14; n++) {
    const a = (TAU * n) / 14
    part('drop', cream, 0.77 * Math.sin(a), 0.83, 0.77 * Math.cos(a), 0.129, 0.129, 0.135, 'pot')
  }
}
export function bake(g, dough = false) {
  const { part, push, pop } = g
  if (dough) {
    part('cloth', red, 0, 0.087, 0, 3.06, 1.01, 2.35, 'woven', 0, 0.26)
    part('loaf', bread, 0, 0.091, 0, 1.745, 1.61, 2.784, 'bread', 0, 1.291)
    for (let j = 0; j < 28; j++) {
      const u = (j / 27 - 0.5) * 0.8,
        z = 0.163 * Math.sin(74 * u),
        h = 0.773 * Math.pow(Math.cos(u * Math.PI), 0.38) - 0.57 * z * z
      part(
        'bead',
        '#ffe4a5',
        u * 2.68,
        h * 1.61 + 0.08,
        z - u * 0.66,
        0.057,
        0.046,
        0.094,
        'pulp',
        0.41,
        0.7 * j,
      )
    }
  } else {
    plates(g, 1, terracotta)
    part('pastry', bread, 0, 0.112, 0, 2.244, 2.373, 2.132, 'bread', -0.031, 1.47)
    part(
      'pastry',
      '#d68237',
      -0.273,
      0.401,
      0.382,
      1.792,
      1.97,
      1.856,
      'bread',
      -0.29,
      -0.367,
      0.184,
    )
  }
}
export function books(g) {
  const { part, push, pop } = g
  for (let j = 0; j < 3; j++) {
    const c = [wine, jade, terracotta][j]
    push(0, 0.347 + 0.68 * j, 0, 0, 0.224 * Math.sin(j * 1.46))
    part('block', '#f2d394', 0, 0, 0, 3.271, 0.561, 2.241, 'pulp')
    for (let k = 0; k < 8; k++)
      part('box', '#c39b65', 0, k * 0.058 - 0.226, 0.002, 3.282, 0.011, 2.252, 'pulp')
    for (const k of [-1, 1]) part('block', c, 0, 0.297 * k, 0, 3.455, 0.088, 2.43, 'cloth')
    part('pillow', c, 0, 0, 1.136, 3.432, 0.66, 0.432, 'cloth')
    for (const x of [-1.469, -1.259, 1.259, 1.469])
      part('pillow', butter, x, 0, 1.151, 0.053, 0.653, 0.421, 'brass')
    part('block', '#67343e', 0, 0, 1.361, 1.622, 0.332, 0.042, 'cloth')
    part('moon', butter, 0, 0, 1.394, 0.214, 0.237, 0.021, 'brass')
    pop()
  }
}
export function blade(g, ladle = false) {
  const { part, push, pop } = g
  if (ladle) {
    part('tray', steel, 0, 0, 0, 1.736, 3.132, 1.722, 'brass', H)
    part('block', steel, 0, 1.591, 0, 0.183, 2.237, 0.119, 'brass')
    part('pillow', terracotta, 0, 2.906, 0, 0.381, 1.433, 0.283, 'bark')
    part('ring', brass, 0, 3.777, 0, 0.431, 0.421, 0.731, 'brass')
  } else {
    part('block', steel, -0.65, 0.098, 0.1, 3.422, 0.144, 0.741, 'brass')
    part('pillow', steel, -2.337, 0.098, 0.1, 0.821, 0.144, 0.741, 'brass')
    part('pillow', terracotta, 2.018, 0.152, 0.181, 2.536, 0.275, 0.565, 'bark')
    for (const x of [1.209, 2.964])
      part('pipe', brass, x, 0.302, 0.172, 0.122, 0.042, 0.127, 'brass')
  }
}
export function cookware(g, kettle) {
  const { part, push, pop, line } = g
  const copper = '#cd643b',
    iron = '#36343c'
  part(kettle ? 'flask' : 'pot', copper, 0, 0, 0, 3.554, 3.56, 3.55, 'brass')
  const d = kettle ? 1.993 : 3.58,
    y = kettle ? 2.36 : 2.012
  part('potLid', '#db8051', 0, y, 0, d, d * 0.866, d, 'brass')
  part('rim', '#e1b582', 0, y + 0.151, 0, d, d, 1.731, 'brass', H)
  part('pipe', iron, 0, y + d * 0.227, 0, 0.452, 0.247, 0.452, 'ink')
  part('tray', iron, 0, y + d * 0.257, 0, 0.59, 0.488, 0.596, 'pot', Math.PI)
  if (kettle) {
    part('handle', iron, 0, 2.343, 0, 2.689, 3.55, 2.794, 'pot')
    for (const sign of [-1, 1])
      line(copper, 1.172 * sign, 2.38, 0, 1.121 * sign, 1.91, 0, 0.28, 'brass')
    line(copper, -1.074, 1.129, 0, -2.054, 1.533, 0, 0.978, 'brass', 'taper')
    line(copper, -1.969, 1.498, 0, -2.533, 2.322, 0, 0.743, 'brass', 'taper')
    part('rim', iron, -2.517, 2.302, 0, 0.605, 0.621, 1.714, 'ink', H, -0.61)
  } else {
    for (const sign of [-1, 1]) {
      part(
        'lug',
        iron,
        1.683 * sign,
        1.544,
        0,
        1.351 * 1.1,
        1.39,
        1.66,
        'pot',
        H,
        sign > 0 ? 0 : Math.PI,
      )
      for (const j of [-1, 1])
        part('drop', brass, 1.691 * sign, 1.544, j * 0.569, 0.22, 0.21, 0.23, 'brass')
    }
    for (const y of [0.19, 0.249, 1.79, 1.83])
      part('rim', '#f19e51', 0, y, 0, 3.608, 3.608, 0.754, 'brass', H)
  }
}
export function breakfastBox(g) {
  const { part, push, pop } = g
  part('pillow', '#ce4f37', 0, 1, 0, 3.522, 2.01, 2.73, 'pot')
  part('pillow', steel, 0, 0.176, 0, 3.653, 0.321, 2.744, 'brass')
  part('pillow', steel, 0, 1.963, 0, 3.353, 0.246, 2.478, 'brass')
  for (const z of [-0.544, 0.488]) {
    part('block', ink, 0, 2.096, z, 2.936, 0.054, 0.609, 'ink')
    part('pillow', '#b95f30', 0, 2.223, z, 2.461, 1.18, 0.452, 'pulp')
    part('pillow', '#f5c57c', 0, 2.218, z, 2.311, 1.014, 0.462, 'bread')
  }
  part('block', '#623432', 1.771, 1.247, 0, 0.081, 1.144, 0.092, 'pot')
  part('pillow', '#323a42', 1.957, 1.628, 0, 0.587, 0.176, 0.692, 'ink')
  for (const x of [-1.164, -0.887, -0.61])
    part('pipe', butter, x, 0.937, 1.347, 0.133, 0.107, 0.133, 'brass', H)
}
export function lamp(g, level = 1) {
  const { part } = g
  part('pipe', plum, 0, 3.166, 0, 0.078, 4.173, 0.078, 'bark')
  part('bell', level === 2 ? '#ce8333' : jade, 0, 0.341, 0, 2.62, 1.604, 2.621, 'brass')
  part('rim', brass, 0, 0.544, 0, 2.363, 2.362, 1.927, 'brass', H)
  part('drop', '#ffe5a0', 0, 0.402, 0, 0.717, 0.853, 0.717, 'wick')
  part('drop', '#ffc652', 0, 0.157, 0, 3.611, 3.421, 3.611, 'corona')
  part('pipe', cream, 0, 0.537, 0, 2.18, 0.084, 2.18, 'light')
}
export function dinnerBell(g) {
  const { part } = g
  part('bell', brass, 0, 0.316, 0, 1.73, 1.712, 1.74, 'brass')
  part('rim', '#ffc655', 0, 0.501, 0, 1.51, 1.51, 1.847, 'brass', H)
  part('drop', '#8b4639', 0, 0.299, 0, 0.34, 0.411, 0.343, 'brass')
  part('loop', brass, 0, 1.721, 0, 0.469, 0.472, 0.515, 'brass')
}
export function bunting(g, t = 0, sky = false, lift = 0) {
  const { part, line, push, pop } = g
  const palette = [terracotta, cream, jade, marigold, wine, cream]
  let prev
  for (let j = 0; j <= 19; j++) {
    const x = (j / 19 - 0.5) * 13.17,
      y = 4.486 + lift + 0.0394 * x * x
    if (prev) {
      line(tea, prev[0], prev[1], 0, x, y, 0, 0.046, 'bark')
      const q = 0.5 * (x + prev[0]),
        h = 0.5 * (y + prev[1])
      part(
        'flag',
        palette[j % 6],
        q,
        h - 0.331,
        0.0,
        0.599,
        0.74,
        0.591,
        'cloth',
        0.15 + 0.14 * Math.sin(j * 0.76 + t),
        0.022,
        0.069 * q,
      )
      if (j % 3 === 0) part('drop', '#ffe898', x, y - 0.071, 0, 0.121, 0.169, 0.123, 'light')
    }
    prev = [x, y]
  }
  for (const sign of [-1, 1]) {
    part(
      'pipe',
      '#8b4e2f',
      sign * 6.58,
      (sky ? -0.18 : 2.497) + 0.5 * lift,
      0,
      0.218,
      (sky ? 13.201 : 7.823) + lift,
      0.217,
      'bark',
    )
    part('drop', butter, sign * 6.58, 6.462 + lift, 0, 0.362, 0.52, 0.35, 'brass')
  }
}
export const serving = [
  g => orchard(g),
  g => orchard(g, 'pear'),
  g => preserve(g),
  g => preserve(g, true),
  g => blade(g),
  bundle,
  g => orchard(g, 'orange'),
  g => bake(g),
  g => cookware(g, true),
  g => plates(g),
  g => cookware(g, false),
  breakfastBox,
  books,
  g => teacup(g),
  g => blade(g, true),
  lamp,
  null,
  null,
  dinnerBell,
  null,
  null,
  null,
  null,
  g => bake(g, true),
  null,
  g => bake(g),
  bunting,
]
