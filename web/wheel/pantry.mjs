import * as R from '@veyra-lang/engine/render'
import { TAU, cream, brass, butter, red, jade, sea, cocoa, ink } from './kit.mjs'
import { place, crate } from './market.mjs'
import { books, dinnerBell, lamp, preserve, bake, plates } from './table.mjs'

const H = Math.PI / 2,
  C = Math.PI
const gold = '#f5b651',
  copper = '#c66d3d',
  bronze = '#8f4836',
  ivory = '#ffdd98',
  wine = '#793542',
  violet = '#34243e',
  clockFace = '#113452',
  night = '#201d37',
  aged = '#683337',
  wood = '#874a31',
  moulding = '#a7673e',
  ash = '#a398ab',
  rope = '#e0b166'

function clock(g) {
  const { part, push, pop, line } = g
  part('block', aged, 0, 0.286, -0.362, 2.788, 5.345, 0.941, 'bark')
  part('block', night, 0, -0.394, 0.117, 2.343, 3.407, 0.161, 'pot')
  for (const k of [-1, 1]) {
    part('pipe', copper, k * 1.193, -0.561, 0.223, 0.223, 3.29, 0.223, 'brass')
    for (let i = 0; i < 4; i++)
      part('pipe', gold, k * 1.193, -1.895 + i * 0.124, 0.297, 0.303, 0.055, 0.301, 'brass')
  }
  for (let n = 0; n < 3; n++)
    part(
      'block',
      n === 1 ? bronze : wood,
      0,
      -2.163 - n * 0.207,
      -0.112,
      2.856 + 0.222 * n,
      0.238,
      1.441 + 0.139 * n,
      'bark',
    )
  push(0, 1.627, 0.589)
  part('pipe', bronze, 0, 0, 0, 4.271, 0.612, 4.268, 'brass', H)
  part('pipe', clockFace, 0, 0, 0.327, 3.988, 0.201, 3.988, 'pot', H)
  for (const [d, z, form] of [
    [4.33, 0.16, 'loop'],
    [4.18, 0.327, 'ring'],
    [3.74, 0.417, 'rim'],
    [2.573, 0.441, 'rim'],
  ]) {
    part(form, d > 4.2 ? bronze : gold, 0, 0, z, d, d, 1.823, 'brass')
  }
  for (let j = 0; j < 60; j++) {
    const a = (TAU * j) / 60,
      inch = j % 5 === 0
    if (!inch && j % 2) continue
    push(0, 0, 0.462, 0, 0, -a)
    part(
      'block',
      inch ? ivory : gold,
      0,
      1.574,
      0,
      inch ? 0.093 : 0.046,
      inch ? 0.297 : 0.113,
      0.028,
      inch ? 'light' : 'brass',
    )
    if (inch) part('chip', butter, 0, 1.292, 0.018, 0.12, 0.143, 0.092, 'brass')
    pop()
  }
  part('moon', gold, 0.0, 0.63, 0.459, 0.637, 0.629, 0.064, 'brass', 0, 0, -0.31)
  for (let k = 0; k < 6; k++) {
    const a = (TAU * k) / 6
    part(
      'chip',
      ivory,
      0.809 * Math.sin(a),
      0.693 * Math.cos(a),
      0.504,
      0.078,
      0.152,
      0.096,
      'light',
    )
  }
  part('pipe', gold, 0, 0, 0.559, 0.279, 0.304, 0.279, 'brass', H)
  pop()
  for (const k of [-1, 1]) {
    part('bell', gold, k * 0.999, 3.194, 0.331, 0.935, 0.914, 0.932, 'brass', 0, 0, -k * 0.493)
    part('drop', bronze, k * 1.313, 3.887, 0.331, 0.252, 0.248, 0.251, 'brass')
  }
  part('handle', bronze, 0, 3.537, 0.46, 1.851, 1.527, 1.458, 'brass')
}
function clockMotion(g, t, phase) {
  const { part, push, pop, line } = g
  const a = t + phase
  push(0, 1.627, 1.138)
  for (const k of [0, 1]) {
    push(0, 0, k * 0.041, 0, 0, k ? -0.131 * a - 1.446 : -0.716 * a - 0.343)
    part(
      'pillow',
      k ? ivory : copper,
      0,
      k ? 0.412 : 0.545,
      0.0,
      k ? 0.122 : 0.067,
      k ? 1.132 : 1.55,
      0.061,
      'brass',
    )
    part('chip', gold, 0, k ? 0.938 : 1.269, 0.014, k ? 0.193 : 0.129, 0.298, 0.117, 'brass')
    pop()
  }
  part('drop', ivory, 0, 0, 0.161, 0.191, 0.192, 0.129, 'light')
  pop()
  push(0, 0.381, 0.46, 0, 0, 0.321 * Math.sin(a * 2.7))
  part('pipe', gold, 0, -0.904, 0, 0.093, 1.955, 0.094, 'brass')
  part('pipe', gold, 0, -1.799, 0.061, 0.752, 0.154, 0.741, 'brass', H)
  part('ring', bronze, 0, -1.799, 0.137, 0.66, 0.655, 1.19, 'brass')
  pop()
}
function flywheel(g, d, tone, t) {
  const { part, push, pop } = g
  push(0, 0, 0, 0, 0, t, d)
  part('gear', tone, 0, 0, 0, 1, 1, 0.102, 'brass')
  part('pipe', night, 0, 0, 0.055, 0.686, 0.025, 0.686, 'pot', H)
  part('rim', gold, 0, 0, 0.072, 0.817, 0.817, 0.582, 'brass')
  part('loop', tone, 0, 0, 0.096, 0.348, 0.347, 0.271, 'brass')
  part('pipe', ash, 0, 0, 0.087, 0.132, 0.215, 0.132, 'brass', H)
  for (let j = 0; j < 6; j++) {
    push(0, 0, 0, 0, 0, (TAU * j) / 6)
    part('block', tone, 0, 0.235, 0.086, 0.055, 0.298, 0.067, 'brass')
    part('bar', gold, 0, 0.356, 0.108, 0.038, 0.057, 0.039, 'brass', H)
    pop()
  }
  pop()
}
function gearPost(g) {
  const { part, line } = g
  part('block', moulding, 0, -1.703, -0.696, 3.582, 9.341, 0.596, 'bark')
  part('block', night, 0, -1.566, -0.324, 3.317, 9.211, 0.363, 'ink')
  for (const k of [-1, 1]) {
    part('pipe', bronze, k * 1.796, -0.145, -0.537, 0.387, 9.496, 0.385, 'brass')
    part('pipe', gold, k * 1.796, 3.571, -0.537, 0.512, 0.377, 0.514, 'brass')
  }
  line(wood, -2.939, -3.672, -0.553, 1.743, 3.491, -0.552, 0.368, 'bark', 'block')
}
function drive(g, t, phase) {
  const { push, pop } = g
  push(0, 1.989, 0.062)
  flywheel(g, 4.421, copper, t * 0.431 + phase)
  pop()
  push(1.136, -0.994, 0.076)
  flywheel(g, 2.689, gold, -t * 0.708 + phase)
  pop()
  push(-1.333, -0.941, 0.111)
  flywheel(g, 2.387, bronze, -t * 0.798 + phase)
  pop()
}
function pulley(g) {
  const { part } = g
  for (const x of [-1.293, 1.293]) {
    part('pipe', wood, x, 2.066, -0.086, 0.278, 11.685, 0.282, 'bark')
    part('pipe', rope, x * 0.68, 2.401, 0.326, 0.103, 13.43, 0.107, 'cloth')
  }
  part('block', wood, 0, 5.073, 0, 3.453, 0.529, 0.535, 'bark')
  part('block', wood, 0, -1.928, 0, 3.453, 0.529, 0.535, 'bark')
}
function pulleyMotion(g, t, phase) {
  const { part, push, pop } = g
  const a = t * 0.669 + phase
  push(0, 4.147, 0.378)
  flywheel(g, 2.214, bronze, a)
  pop()
  push(0.0, -1.013, 0.387)
  flywheel(g, 2.231, gold, a)
  pop()
  push(0.993, 1.507 + Math.sin(a * 1.73), 0.526)
  part('block', copper, 0.0, 0.0, 0, 0.399, 1.224, 0.457, 'brass')
  part('block', gold, 0, 0.427, 0, 0.43, 0.112, 0.469, 'brass')
  pop()
}
function spool(g) {
  const { part } = g
  part('pipe', wine, 0, 0.918, 0, 1.886, 1.773, 1.884, 'cloth')
  for (let j = 0; j < 15; j++) {
    const d = 1.909 + 0.042 * Math.sin(j)
    part('rim', j % 3 ? wine : '#b04638', 0, 0.169 + j * 0.104, 0, d, d, 1.411, 'cloth', H)
  }
  for (const y of [0.123, 1.829]) part('pipe', moulding, 0, y, 0, 2.221, 0.218, 2.219, 'bark')
  part('pipe', gold, 0, 1.994, 0, 0.631, 0.151, 0.621, 'brass')
}
// Tall, leaded openings alternate with shelves. All muntins and the arch
// have depth, with starlight supplied by the actual glazed insert behind.
function lancet(g) {
  const { part } = g
  part('box', night, 0, 4.526, 0.477, 9.041, 12.554, 0.627, 'bark')
  part('box', ivory, 0, 4.241, 0.853, 7.752, 10.936, 0.123, 'stardust')
  for (let i = -2; i <= 2; i++) {
    part('box', gold, 1.916 * i, 4.213, 1.021, i % 2 === 0 ? 0.146 : 0.083, 11.172, 0.271, 'brass')
    part('box', bronze, 0, 4.728 + i * 2.39, 1.041, 8.376, 0.134, 0.287, 'brass')
  }
  for (const sign of [-1, 1]) {
    part('block', wood, sign * 4.137, 3.686, 1.08, 0.592, 10.693, 0.712, 'bark')
    part('arch', gold, sign * 1.942, 5.871, 1.247, 4.21, 6.531, 1.806, 'brass')
    part('arch', bronze, sign * 1.942, 0.917, 1.183, 4.236, 6.841, 3.932, 'brass')
  }
  part('rim', gold, 0, 7.672, 1.398, 3.772, 3.78, 1.917, 'brass')
  part('moon', ivory, 0, 7.731, 1.476, 2.104, 2.282, 0.162, 'wick')
  part('block', aged, 0, -1.23, 1.662, 10.138, 0.551, 3.822, 'bark')
  part('block', gold, 0, -0.965, 3.538, 10.011, 0.133, 0.149, 'brass')
  for (let i = 0; i < 4; i++) {
    const x = 1.672 * (i - 1.5)
    part('pipe', ivory, x, -0.277, 2.682, 0.423, 1.256, 0.43, 'wax')
    part('tongue', butter, x, 0.336, 2.68, 0.243, 0.613, 0.232, 'blaze')
    part('drop', '#ff993f', x, 0.574, 2.681, 2.411, 2.456, 2.372, 'corona')
  }
}
export function cupboard(g, s, index, rand, margin = 0) {
  const { push, pop, part, line } = g
  g.shadow(false)
  part('box', night, 0, -7.327, -s, 31.411 + 2 * margin, 0.518, 10.526, 'bark')
  const roof = margin ? 11.311 + margin : 15.347
  part('box', violet, 0, roof, -s, 31.413 + 2 * margin, 0.612, 10.532, 'bark')
  part('block', aged, 0, roof - 0.618, -s + 1.232, 31.411 + 2 * margin, 0.825, 1.451, 'bark')
  for (const sign of [-1, 1]) {
    if (margin) push(sign * margin)
    push(14.371 * sign, 0, -s, 0, -H * sign)
    part(
      'box',
      night,
      0,
      2.331 + (roof - 11.311) * 0.5,
      0,
      10.553,
      18.652 + (roof - 11.311),
      0.636,
      'bark',
    )
    for (const x of [-5.236, 5.235]) {
      part('block', aged, x, 2.071, 0.687, 0.834, 18.519, 1.941, 'bark')
      part('block', bronze, x, 2.072, 1.656, 0.076, 18.437, 0.172, 'brass')
    }
    const window = (index + (sign < 0 ? 1 : 0)) % 3 === 0
    if (window) lancet(g)
    for (let k = 0; k < 4; k++) {
      const y = k * 4.344 - 5.719
      if (!window || k === 0) part('block', wood, 0, y, 1.715, 10.467, 0.406, 3.021, 'bark')
      if (!window || k === 0) part('block', gold, 0, y + 0.016, 3.171, 10.45, 0.076, 0.191, 'brass')
      for (let j = 0; j < 5; j++) {
        const x = (j - 2) * 1.916,
          d = 1.156 + 0.433 * rand(),
          h = 1.239 + rand() * 2.323
        if (window && k > 0) continue
        const c = [wine, jade, ivory, '#a85631', clockFace][(k + j + index) % 5]
        part('goblet', c, x, y + 0.203, 1.781, d, h, d, (j + index) % 2 === 0 ? 'conserve' : 'pot')
        part('pipe', copper, x, y + h + 0.293, 1.78, d * 0.493, 0.319, d * 0.489, 'brass')
        if ((j + index) % 3) {
          part('block', cream, x, y + h * 0.436, 1.75 + d * 0.45, 0.68, 0.481, 0.091, 'cloth')
          part('chip', wine, x, y + h * 0.436, 1.828 + d * 0.45, 0.314, 0.298, 0.117, 'pot')
        }
      }
    }
    pop()
    part('block', wood, sign * 7.755, -1.692, -s, 5.566, 0.794, 10.544, 'bark')
    part('block', gold, sign * 5.037, -1.633, -s, 0.142, 0.118, 10.53, 'brass')
    for (let j = 0; j < 3; j++) {
      const x = sign * (6.892 + 1.054 * j)
      part(
        'pipe',
        j % 2 ? copper : bronze,
        x,
        8.084 + j * 0.357,
        -s,
        0.481,
        10.66,
        0.479,
        'brass',
        H,
      )
      part('pipe', gold, x, 8.084 + j * 0.357, -s, 0.612, 0.357, 0.615, 'brass', H)
    }
    if (margin) pop()
  }
  g.shadow(true)
}
export function clockRoad(g, vm, i) {
  const { a, e } = vm,
    d = a.deck
  const { part, line } = g
  const n = Math.max(1, Math.ceil((d.b[i] - d.a[i]) / 5.57))
  for (let j = 0; j < n; j++) {
    const s = d.a[i] + ((j + 0.5) * (d.b[i] - d.a[i])) / n
    const x = e.lane(i, s),
      w = e.widthAt(i, s),
      y = Math.min(d.y0[i], d.y1[i]) - 0.438
    part('block', wood, x, y, -s, w + 0.281, 0.42, 0.581, 'bark')
    for (const side of [-1, 1]) {
      const px = x + side * w * 0.432
      part('pipe', bronze, px, y - 3.61, -s, 0.297, 7.23, 0.296, 'brass')
      line(moulding, px, y - 0.295, -s, x, y - 2.37, -s, 0.178, 'bark', 'block')
      part('pipe', gold, px, y - 0.526, -s, 0.456, 0.317, 0.455, 'brass')
    }
  }
}
export const pantryPieces = { 16: gearPost, 17: clock, 19: pulley, 24: spool, 27: crate }
export function mechanisms(g, vm, t) {
  const { s, a } = vm,
    d = a.decor
  for (let j = 0; j < s.scenery; j++) {
    const k = d.kind[j],
      distance = d.s[j] - s.cs
    if (distance < -10 || distance > 36 || ![16, 17, 19].includes(k)) continue
    place(
      g,
      d.x[j],
      d.y[j],
      -d.s[j],
      d.yaw[j],
      d.scale[j],
      k === 16 ? drive : k === 17 ? clockMotion : pulleyMotion,
      t,
      j * 0.161,
    )
  }
}
export function firelight(root, vm) {
  const { s, a } = vm,
    d = a.decor
  const lamps = Array.from({ length: 3 }, () => new R.PointLight(0xffac55, 28, 12, 1.7))
  const fixtures = Array.from({ length: 2 }, () => new R.PointLight(0xff9b37, 0, 11, 1.76))
  root.add(...lamps, ...fixtures)
  function update(t) {
    const used = vm.e.scWorkLights(t, s.cs),
      light = a.scenicLamp
    for (let i = 0; i < fixtures.length; i++) {
      const bulb = fixtures[i]
      bulb.visible = i < used && light.power[i] > 0.0001
      if (!bulb.visible) continue
      bulb.color.set(light.tint[i])
      bulb.distance = light.reach[i]
      bulb.position.set(light.x[i], light.y[i], light.z[i])
      bulb.intensity = light.power[i]
    }
    let n = 0
    for (let i = 0; i < s.scenery && n < lamps.length; i++) {
      const dist = d.s[i] - s.cs
      if (d.kind[i] !== 15 || Math.abs(dist) > 16.31) continue
      const light = lamps[n++]
      light.visible = true
      light.position.set(d.x[i], d.y[i] + 0.13, -d.s[i])
      const u = Math.max(0, 1 - Math.max(0, Math.abs(dist) - 10.31) / 6)
      light.intensity = u * (s.theme === 2 ? 65 : 24) * (1 + 0.061 * Math.sin(t * 7.638 + i))
    }
    while (n < lamps.length) lamps[n++].visible = false
  }
  return update
}

function roman(g, j) {
  const { part, push, pop } = g
  // Stroke outlines allow the numerals to catch the backlight at oblique angles.
  const symbols = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][j]
  push(0, 0, 0.0, 0, 0, (-j * TAU) / 12)
  for (let k = 0; k < symbols.length; k++) {
    const glyph = symbols[k],
      p = (k - (symbols.length - 1) * 0.5) * 0.216
    if (glyph === 'I') part('block', night, p, 2.527, 0.0, 0.054, 0.614, 0.062, 'pot')
    else {
      for (const sign of [-1, 1]) {
        const x = p + (glyph === 'V' ? sign * 0.063 : 0)
        part(
          'block',
          night,
          x,
          2.527,
          0.0,
          0.049,
          0.646,
          0.069,
          'pot',
          0,
          0,
          -sign * (glyph === 'V' ? 0.198 : 0.317),
        )
      }
    }
  }
  pop()
}
export function midnight(g) {
  const { part, push, pop, line } = g
  part('pipe', bronze, 0, 0, 0, 7.429, 0.68, 7.446, 'brass', H)
  part('pipe', '#ffe8a6', 0, 0, 0.333, 6.754, 0.115, 6.761, 'dial', H)
  for (const [w, z] of [
    [7.31, 0.298],
    [6.68, 0.499],
    [6.447, 0.53],
    [4.113, 0.49],
  ]) {
    part('rim', w > 7 ? gold : bronze, 0, 0, z, w, w, 1.927, 'brass')
  }
  for (let j = 0; j < 12; j++) {
    push(0, 0, 0.463)
    roman(g, j)
    pop()
  }
  for (let j = 0; j < 60; j++) {
    const a = (TAU * j) / 60
    part(
      'box',
      night,
      2.998 * Math.sin(a),
      2.998 * Math.cos(a),
      0.449,
      0.043,
      j % 5 === 0 ? 0.261 : 0.112,
      0.033,
      'pot',
      0,
      0,
      -a,
    )
  }
  for (let k = 0; k < 4; k++) {
    const x = k % 2 ? -1 : 1,
      y = k < 2 ? 1 : -1
    line(wood, x * 2.722, y * 2.122, -0.267, x * 7.317, y * 3.121, -0.267, 0.257, 'bark', 'block')
  }
}
export function midnightMotion(g, t) {
  const { push, pop, part } = g
  for (const [a, d] of [
    [t * 0.019 + 1.231, 1.785],
    [t * 0.127 - 1.397, 2.537],
  ]) {
    push(0, 0, 0.593, 0, 0, -a)
    part('block', night, 0, d * 0.414, 0.0, 0.141, d * 1.116, 0.061, 'ink')
    part('chip', night, 0, d, 0.0, 0.231, 0.361, 0.132, 'ink')
    pop()
  }
  part('pipe', bronze, 0, 0, 0.717, 0.472, 0.343, 0.468, 'brass', H)
}
function candle(g) {
  const { part, line } = g
  part('tray', gold, 0, 0.0, 0, 0.816, 0.946, 0.816, 'brass')
  part('pipe', ivory, 0, 0.669, 0, 0.372, 1.071, 0.379, 'wax')
  part('bar', night, 0, 1.226, 0, 0.03, 0.146, 0.038, 'bark')
  part('tongue', '#fff1bb', 0, 1.246, 0, 0.217, 0.486, 0.217, 'blaze')
  part('drop', '#ffa02e', 0, 1.426, 0, 2.373, 2.548, 2.37, 'corona')
  for (const k of [-1, 1]) part('drop', cream, k * 0.186, 1.085, 0.054, 0.058, 0.281, 0.084, 'wax')
}
function lantern(g) {
  const { part } = g
  part('bell', gold, 0, 1.513, 0, 1.943, 0.873, 1.946, 'brass')
  part('pipe', bronze, 0, 0.173, 0, 1.51, 0.304, 1.52, 'brass')
  part('rim', gold, 0, 0.299, 0, 1.627, 1.622, 1.428, 'brass', H)
  for (let k = 0; k < 6; k++) {
    const a = (k * TAU) / 6
    part('bar', gold, 0.702 * Math.sin(a), 0.948, 0.702 * Math.cos(a), 0.079, 1.436, 0.078, 'brass')
  }
  part('tongue', '#ffda7d', 0, 0.374, 0, 0.674, 1.089, 0.669, 'blaze')
  part('drop', '#fffad9', 0, 0.661, 0, 0.258, 0.614, 0.257, 'wick')
  part('loop', brass, 0, 2.297, 0, 0.494, 0.496, 0.624, 'brass')
  part('pipe', bronze, 0, 4.467, 0, 0.067, 4.167, 0.067, 'brass')
}
export function dome(g, s, rand, lift) {
  const { part, push, pop } = g
  push(0, 0, -s)
  part('arch', wood, 0, 2.869, 0, 20.646, 14.518, 7.281, 'bark')
  part('arch', bronze, 0, 2.869, 0.327, 19.991, 13.666, 3.721, 'brass')
  for (const sign of [-1, 1]) {
    part('block', wood, 9.415 * sign, -0.387, 0, 0.893, 6.846, 1.458, 'bark')
    part('block', bronze, 9.415 * sign, 2.714, 0, 1.239, 0.551, 1.533, 'brass')
  }
  for (let j = 0; j < 7; j++) {
    const x = 2.37 * (j - 3),
      y = 6.204 + rand() * 1.456 + lift
    part('bar', gold, x, (y + 15.2) * 0.5, 0, 0.021, 15.2 - y, 0.021, 'brass')
    part('drop', '#ffbf44', x, y, 0, 2.631, 2.631, 2.631, 'corona')
    for (let k = 0; k < 4; k++) {
      part(
        'chip',
        k % 2 ? gold : '#fff1ad',
        x,
        y,
        0,
        0.124,
        k % 2 ? 0.54 : 0.851,
        0.192,
        'light',
        0,
        0,
        k * 0.785,
      )
    }
  }
  pop()
}
export const chimes = [18.066, 58.122, 99.37, 140.883]
const dialY = (vm, s) => 8.998 + vm.e.scClearance(s, 1.31)
export function clockAnchors(g, from, to, vm) {
  const at = (s, x, y, r, fn) => {
    if (s >= from && s < to)
      place(
        g,
        fn === lantern ? vm.e.scSideEdge(s, x, 1.01 * r) : x,
        fn === lantern ? y + vm.e.scCounterLevel(s) : y,
        -s,
        0,
        r,
        fn,
      )
  }
  for (const s of chimes) at(s, 0, dialY(vm, s), 0.871, midnight)
  at(3.564, -4.568, 1.264, 0.932, lantern)
  at(41.831, 4.327, 1.276, 1.053, lantern)
  at(87.98, -4.116, 1.328, 0.981, lantern)
  at(116.82, 3.813, 1.272, 1.092, lantern)
  for (let k = 0; k < 8; k++) {
    const s = k * 17.4 + 5.416
    if (s < from || s >= to) continue
    for (let j = 0; j < 3; j++) {
      const x = (k % 2 ? 1 : -1) * (5.718 + j * 0.604)
      place(g, x, -1.286, -s - 0.186 * j, 0, 1.073 + 0.45 * Math.sin(j), candle)
    }
  }
}
export function bells(g, vm, t) {
  for (const s of chimes) {
    if (s > vm.s.cs - 12 && s < vm.s.cs + 43)
      place(g, 0, dialY(vm, s), -s, 0, 0.871, midnightMotion, t)
  }
}
