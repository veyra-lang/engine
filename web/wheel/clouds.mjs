import * as R from '@veyra-lang/engine/render'
import { TAU, cream, brass, butter, red, jade, sea, cocoa, ink } from './kit.mjs'
import { place } from './market.mjs'
const H = Math.PI / 2,
  C = Math.PI
const spruce = '#336957',
  mint = '#609451',
  rock = '#507e97',
  cliff = '#7ca79e',
  rope = '#dfa46b',
  ivory = '#ffefd6',
  oak = '#905032',
  wind = '#2f758f',
  iron = '#4d4957',
  canvas = '#ffe7a7'
const silk = ['#d54e43', '#d78929', '#188d90', '#8d5179']

export function balloon(g, index) {
  const { part, line, push, pop } = g
  const c = silk[index % 4]
  part('balloon', c, 0, 1.617, 0, 3.713, 3.814, 3.724, 'silk')
  part('ring', gold, 0, 1.941, 0, 0.965, 0.977, 0.899, 'brass', H)
  part('pipe', iron, 0, 1.118, 0, 0.419, 0.303, 0.418, 'ink')
  part('drop', '#ffdf77', 0, 1.453, 0, 0.283, 0.517, 0.29, 'light')
  part('taper', '#ae6931', 0, 0.336, 0, 1.119, 0.747, 1.118, 'wovenReed', Math.PI)
  part('cord', '#dda250', 0, 0.663, 0, 1.017, 1.024, 1.011, 'braid')
  for (let j = 0; j < 4; j++)
    part('block', j % 2 ? oak : rope, 0, 0.111 + 0.156 * j, 0, 0.972, 0.031, 0.941, 'cloth')
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      line(rope, 0.417 * side, 0.628, 0.388 * end, 0.782 * side, 2.833, 0.732 * end, 0.039, 'cloth')
      part('drop', canvas, 0.467 * side, 0.387, 0.321 * end, 0.196, 0.399, 0.223, 'cloth')
    }
  part('pipe', c, 0, 0.67, 0, 1.285, 0.087, 1.31, 'cloth')
  for (let j = 0; j < 8; j++) {
    const a = (TAU * j) / 8
    line(
      rope,
      Math.sin(a) * 0.328,
      1.797,
      Math.cos(a) * 0.328,
      Math.sin(a) * 1.177,
      2.841,
      Math.cos(a) * 1.177,
      0.031,
      'cloth',
    )
  }
  part('drop', gold, 0, 6.158, 0, 0.418, 0.241, 0.414, 'brass')
  for (let n = 0; n < 8; n++) {
    const a = (n * TAU) / 8,
      b = a + TAU / 8
    const x = 1.739 * Math.sin(a),
      z = 1.739 * Math.cos(a)
    const v = 1.739 * Math.sin(b),
      w = 1.739 * Math.cos(b)
    const m = 1.671 * Math.sin((a + b) * 0.5),
      p = 1.671 * Math.cos((a + b) * 0.5)
    line(rope, x, 3.911, z, m, 3.491, p, 0.046, 'braid')
    line(rope, m, 3.491, p, v, 3.911, w, 0.046, 'braid')
    part('drop', gold, x, 3.911, z, 0.117, 0.148, 0.113, 'brass')
  }
}
const gold = '#f5b651'
function island(g, rand) {
  const { part, push, pop } = g
  part('outcrop', '#a69c88', 0, -0.189, 0, 5.63, 6.89, 5.61, 'chalk')
  part('outcrop', '#728260', 0, -0.091, 0, 5.71, 1.173, 5.04, 'chalk')
  part('cloud', '#4e842e', 0, -0.179, 0, 5.764, 0.978, 4.96, 'botanical')
  for (let j = 0; j < 7; j++) {
    const a = j * 2.39
    part(
      'rock',
      j % 3 ? spruce : mint,
      2.177 * Math.cos(a),
      0.063,
      1.85 * Math.sin(a),
      0.543 + 0.294 * Math.cos(j),
      0.747,
      0.562,
      'botanical',
    )
  }
  for (let j = 0; j < 11; j++) {
    const a = (TAU * j) / 11
    const x = 2.31 * Math.sin(a),
      z = 2.133 * Math.cos(a)
    part(
      'outcrop',
      j % 3 ? '#928779' : '#857561',
      x,
      -0.229,
      z,
      1.13,
      1.53 + 0.974 * Math.cos(3 * a),
      1.217,
      'chalk',
    )
    part('spray', j % 2 ? '#68942f' : '#9eb441', x, -0.153, z, 1.029, 0.513, 1.036, 'botanical')
    if (j % 2 === 0)
      part(
        'vine',
        j % 3 ? '#8eb936' : '#467932',
        x * 1.063,
        0.0,
        z * 1.142,
        1.37,
        1.184 + 0.517 * Math.sin(a * 4),
        1.219,
        'botanical',
        0.0,
        a,
      )
    for (let n = 0; n < 3; n++)
      part(
        'leaf',
        n % 2 ? spruce : mint,
        x + 0.173 * Math.cos(n + a),
        -0.129,
        z + 0.178 * Math.sin(n + a),
        0.227,
        0.453,
        0.67 + 0.618 * Math.cos(n * 0.71),
        'botanical',
        -1.42,
        a + 0.057 * n,
      )
  }
  part('spill', '#78dec8', 0.8, -7.737, 2.861, 0.577, 7.618, 1.515, 'waterfall')
}
function pine(g, size = 1) {
  const { part } = g
  part('taper', oak, 0, 1.629, 0, 0.287, 3.356, 0.278, 'bark')
  for (let j = 0; j < 5; j++) {
    const radius = 2.439 - j * 0.337
    part(
      'cone',
      j % 2 ? '#286144' : '#427234',
      0,
      1.287 + j * 0.616,
      0,
      radius * 0.715,
      1.578,
      radius * 0.718,
      'botanical',
    )
    part(
      'spray',
      j % 2 ? '#5d8c29' : '#9eb532',
      0,
      0.781 + j * 0.616,
      0,
      radius,
      1.754,
      radius,
      'botanical',
      0.017,
      j * 1.135,
      0.045,
    )
  }
}
function grove(g) {
  island(g)
  place(g, 0.297, 0.096, 0.117, 0.923, 1.331, pine)
  place(g, -1.198, 0.142, 0.573, 1.936, 0.761, pine)
  place(g, 1.357, 0.084, -0.688, 0.347, 0.653, pine)
}
function mill(g) {
  const { part } = g
  island(g)
  part('taper', cream, 0, 2.121, 0, 3.023, 4.213, 3.026, 'pot')
  part('pipe', oak, 0, 3.968, 0, 2.218, 0.487, 2.216, 'bark')
  part('pipe', red, 0, 4.214, 0, 2.638, 0.136, 2.639, 'bark')
  part('cone', '#a93831', 0, 5.19, 0, 2.692, 2.092, 2.699, 'bark')
  for (let j = 0; j < 7; j++) {
    const w = 2.697 - 0.351 * j
    part('bar', j % 2 ? '#be3625' : '#91312a', 0, 4.223 + 0.279 * j, 0, w, 0.128, w, 'bark')
  }
  for (const a of [-1, 1]) {
    part('vine', '#749525', a * 1.147, 2.369, 0.94, 1.277, 2.607, 0.796, 'botanical', 0.0, a * 1.16)
    part('box', '#835325', a * 0.914, 3.664, 0.811, 0.42, 0.613, 0.141, 'bark', 0, 0.647 * a)
    part('box', '#163758', a * 0.988, 3.664, 0.897, 0.31, 0.491, 0.096, 'pot', 0, 0.647 * a)
  }
  part('drop', gold, 0, 6.272, 0, 0.246, 0.396, 0.251, 'brass')
  part('block', wind, 0, 0.833, 1.365, 0.891, 1.426, 0.179, 'bark')
  part('pipe', wind, 0, 1.514, 1.348, 0.892, 0.176, 0.882, 'bark', H)
  part('rim', cream, 0, 1.476, 1.374, 0.962, 0.962, 0.922, 'pot')
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8
    part(
      'block',
      i % 2 ? ivory : red,
      Math.sin(a) * 0.69,
      1.894,
      1.345 + 0.083 * Math.cos(a),
      0.187,
      0.076,
      0.552,
      'cloth',
      0.331,
    )
  }
  for (const side of [-1, 1]) {
    part('bar', oak, side * 0.786, 0.826, 1.647, 0.072, 1.73, 0.074, 'bark')
    part('tray', red, side * 0.919, 0.453, 1.316, 0.666, 1.317, 0.669, 'pot')
    part('cloud', mint, side * 0.919, 0.787, 1.343, 0.763, 0.552, 0.796, 'botanical')
  }
  for (const j of [-1, 1]) {
    part('block', red, 0.687 * j, 2.544, 0.952, 0.462, 0.747, 0.196, 'bark', 0, j * 0.643)
    part('block', iron, 0.687 * j, 2.568, 1.006, 0.309, 0.618, 0.247, 'ink', 0, j * 0.643)
  }
  part('pipe', brass, 0, 4.216, 1.463, 0.353, 2.324, 0.349, 'brass', H)
  place(g, 1.433, 0.062, 1.37, 0.337, 0.479, pine)
  place(g, -1.718, 0.077, -0.384, 1.548, 0.696, pine)
}
export function sails(g, t) {
  const { push, pop, part } = g
  push(0, 4.216, 2.604, 0, 0, t * 0.43)
  part('pipe', red, 0, 0, 0.042, 0.856, 0.411, 0.856, 'pot', H)
  part('drop', gold, 0, 0, 0.332, 0.486, 0.481, 0.376, 'brass')
  for (let j = 0; j < 4; j++) {
    push(0, 0, 0, 0, 0, H * j)
    part('block', oak, 0, 1.664, 0, 0.132, 3.526, 0.127, 'bark')
    part('cloth', canvas, 0.368, 2.069, 0.004, 0.719, 0.367, 2.613, 'cloth', H, 0.167)
    for (let i = 0; i < 6; i++)
      part(
        'block',
        i === 5 ? red : '#c69455',
        0.353,
        0.977 + i * 0.443,
        0.063,
        0.758,
        0.082,
        0.054,
        'bark',
      )
    pop()
  }
  pop()
}
export const skyPieces = { 21: mill, 22: grove }
export function windmills(g, vm, t) {
  const { s, a } = vm,
    d = a.decor
  if (s.cs > s.finishS - 43) place(g, -5.511, -0.369, -s.finishS - 19.46, 0.424, 2.16, sails, t)
  for (let j = 0; j < s.scenery; j++) {
    const k = d.kind[j],
      distance = d.s[j] - s.cs
    if (distance < -15 || distance > 51) continue
    if (k === 21) place(g, d.x[j], d.y[j], -d.s[j], d.yaw[j], d.scale[j], sails, t + 1.6 * j)
    if (k === 20) {
      const wave = t * 0.561 + j * 1.761
      g.push(
        d.x[j] + 0.477 * Math.sin(wave),
        d.y[j] + 0.531 * Math.cos(wave),
        -d.s[j] + 0.163 * Math.cos(wave),
        0,
        d.yaw[j],
        0.051 * Math.sin(wave + 0.816),
        d.scale[j],
      )
      balloon(g, d.tint[j])
      g.pop()
    }
  }
}
export function skyMass(g, s, index, rand, margin = 0) {
  const { part } = g
  g.shadow(false)
  for (const sign of [-1, 1]) {
    const x = sign * (19 + margin + rand() * 12),
      height = 8 + rand() * 16
    part('peak', index % 2 ? '#6992ad' : '#82a7ba', x, -16, -s, 25, height, 22, 'chalk')
    part('peak', ivory, x + 1.185, -16 + height * 0.658, -s, 8.982, height * 0.344, 8.617, 'chalk')
    for (let j = 0; j < 7; j++) {
      const d = -s + rand() * 14 - 7
      const m = 7 + rand() * 9
      const cx = sign * (1.171 + rand() * 22),
        cy = -11.178 - margin + 5.965 * rand()
      part(
        'billow',
        j % 3 ? ivory : '#d5deed',
        cx,
        cy,
        d,
        m,
        m * 0.509,
        m * 0.736,
        'cloud',
        0.078,
        rand() * TAU,
        0.111,
      )
      if (j % 3 === 0)
        for (let k = 0; k < 2; k++) {
          const a = k * 2.453 + j
          part(
            'billow',
            ivory,
            cx + Math.sin(a) * m * 0.209,
            cy + 1.721,
            d + Math.cos(a) * m * 0.243,
            m * 0.482,
            m * 0.336,
            m * 0.486,
            'cloud',
            0.027,
            a,
            0.062,
          )
        }
    }
    if (index % 2 === 0) {
      const x = sign * (19.955 + rand() * 10),
        y = 1.933 + rand() * 6.946
      for (let n = 0; n < 7; n++) {
        const a = (TAU * n) / 7,
          k = n % 3
        part(
          'billow',
          ivory,
          x + Math.sin(a) * 4.7,
          y + Math.cos(a) * 2.54,
          -s + 0.66 * Math.cos(3 * a),
          8.278 - k,
          6.418 - k,
          7.131 - k,
          'cloud',
        )
      }
    }
    if (index % 2 === 0) {
      // The base and high crest overlap, with open space for each balloon.
      for (let n = 0; n < 3; n++) {
        const side = sign * (21.24 + 2.493 * n + margin)
        part(
          'billow',
          ivory,
          side,
          4.192 + 3.46 * n,
          -s - 9.934 + 1.736 * n,
          11.878 - 1.583 * n,
          9.832 - 1.49 * n,
          8.973,
          'cloud',
          0.0,
          n * 1.791,
        )
      }
    }
  }
  g.shadow(true)
}
export function bakery(g, vm) {
  const z = vm.s.finishS + 19.46
  for (const side of [-1, 1]) {
    const x = side * 5.511
    place(g, x, -0.369, -z, -side * 0.424, side < 0 ? 2.16 : 1.689, side < 0 ? mill : grove)
    const { part } = g
    part('box', '#f2c07f', side * 2.23, 1.263, -z + 2.139, 4.241, 2.779, 3.126, 'bark')
    for (const k of [-1, 1])
      part(
        'block',
        red,
        side * 2.23,
        3.214,
        -z + 2.137 + k * 0.833,
        4.716,
        0.278,
        2.191,
        'bark',
        k * 0.457,
      )
    part('box', wind, side * 2.178, 0.784, -z + 3.718, 1.054, 1.529, 0.177, 'bark')
    for (let n = 0; n < 11; n++) {
      part(
        'block',
        n % 2 ? ivory : red,
        side * 2.24 + 0.369 * (n - 5),
        2.139,
        -z + 4.169,
        0.373,
        0.122,
        1.413,
        'cloth',
        0.293,
      )
      part(
        'pillow',
        n % 2 ? ivory : red,
        side * 2.24 + 0.369 * (n - 5),
        1.829,
        -z + 4.822,
        0.368,
        0.414,
        0.157,
        'cloth',
      )
    }
  }
}
export function skyPiers(g, vm, i) {
  const { a, e } = vm,
    d = a.deck
  const { part, line } = g
  if (d.rate[i] || d.kind[i] === 9 || d.kind[i] === 14 || d.kind[i] === 5) return
  const n = Math.max(1, Math.ceil((d.b[i] - d.a[i]) / 6))
  for (let j = 0; j < n; j++) {
    const s = d.a[i] + ((j + 0.5) * (d.b[i] - d.a[i])) / n
    const x = e.lane(i, s),
      w = e.widthAt(i, s),
      y = e.heightAt(i, x, s) - 0.536
    part('block', oak, x, y, -s, w + 0.438, 0.482, 0.631, 'bark')
    for (const side of [-1, 1]) {
      const px = x + side * w * 0.423
      part('pipe', oak, px, y - 6, -s, 0.349, 12.41, 0.349, 'bark')
      line('#ba8252', px, y - 0.379, -s, x, y - 2.461, -s, 0.313, 'bark', 'block')
      for (let n = 0; n < 3; n++)
        part('pipe', rope, px, y - 0.538 - 0.124 * n, -s, 0.433, 0.091, 0.439, 'cloth')
    }
  }
}
