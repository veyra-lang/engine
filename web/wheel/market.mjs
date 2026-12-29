import { TAU, cream, brass, butter, red, jade, sea, cocoa, ink } from './kit.mjs'
import {
  orchard,
  teacup,
  plates,
  bake,
  bundle,
  preserve,
  books,
  cookware,
  blade,
} from './table.mjs'
const H = Math.PI / 2,
  C = Math.PI
const spruce = '#356e4a',
  mint = '#84b665',
  ochre = '#db8732',
  terra = '#c7653c',
  wine = '#822c3e',
  oak = '#9c572d',
  dark = '#582f2c',
  steel = '#a3bece',
  ivory = '#fff4d3'
const shades = ['#c7492d', '#318f7b', '#f69937', '#be4e56']
export function place(g, x, y, z, yaw, scale, fn, ...args) {
  g.push(x, y, z, 0, yaw, 0, scale)
  fn(g, ...args)
  g.pop()
}
export function crate(g, full = true) {
  const { part, push, pop } = g
  part('block', oak, 0, 0.045, 0, 2.77, 0.091, 1.713, 'bark')
  for (const k of [-1, 1]) {
    for (const a of [-1, 1])
      part('block', dark, k * 1.229, 0.521, a * 0.759, 0.181, 1.116, 0.156, 'bark')
    for (let n = 0; n < 3; n++) {
      const y = 0.178 + n * 0.329
      part('block', n % 2 ? oak : '#c98341', 0, y, k * 0.873, 2.774, 0.261, 0.108, 'bark')
      part('block', n % 2 ? oak : '#c98341', k * 1.364, y, 0, 0.096, 0.27, 1.71, 'bark')
    }
    for (const t of [-1, 1])
      part('bar', brass, 1.223 * t, 0.788, k * 0.937, 0.073, 0.053, 0.077, 'brass', H)
  }
  if (full) {
    for (let j = 0; j < 10; j++) {
      const x = ((j % 4) - 1.5) * 0.622,
        z = j < 4 ? -0.328 : j < 8 ? 0.368 : 0
      const y = j < 8 ? 0.563 : 1.021
      part(
        'smallApple',
        j % 3 ? '#d1412c' : '#acbd37',
        x,
        y,
        z,
        0.7,
        0.706,
        0.7,
        'apple',
        0.03 * j,
        j * 0.791,
      )
      part('leaf', spruce, x, y + 0.604, z, 0.239, 0.133, 0.361, 'botanical', 0.161, 1.676 * j)
    }
  }
}
function awning(g, w, c) {
  const { part, line } = g
  const strips = 12
  for (let j = 0; j < strips; j++) {
    const x = ((j + 0.5 - strips / 2) * w) / strips
    const tone = j % 2 ? ivory : c
    part('awning', tone, x, 4.367, 2.134, w / strips + 0.006, 2.934, 5.183, 'cloth')
    part('pillow', tone, x, 4.124, 2.139, w / strips, 0.789, 0.147, 'cloth')
    part('block', j % 2 ? c : ivory, x, 3.966, 2.217, w / strips, 0.064, 0.019, 'cloth')
  }
  part('pipe', dark, 0, 4.253, 2.088, 0.123, w + 0.13, 0.123, 'bark', 0, 0, H)
  for (const x of [-w * 0.475, w * 0.475]) {
    part('block', oak, x, 1.026, 1.891, 0.173, 6.474, 0.167, 'bark')
    line(dark, x, 3.135, 1.896, x * 0.718, 4.257, 1.899, 0.143, 'bark', 'block')
    part('block', cream, x, 3.39, 1.899, 0.201, 0.341, 0.201, 'bark')
    line(oak, x, 4.351, 2.051, x, 5.817, -0.736, 0.122, 'bark')
  }
}
export function stall(g, x, s, index, rand) {
  const sign = x > 0 ? 1 : -1
  const { part, push, pop, line } = g,
    w = 9.19
  const c = shades[index % 4]
  push(x, -0.87, -s, 0, -H * sign)
  awning(g, w, c)
  part('block', oak, 0, -0.013, 0.557, w, 1.88, 2.887, 'bark')
  part('block', cream, 0, 0.957, 0.683, w + 0.172, 0.234, 3.276, 'bark')
  for (let j = -1; j < 2; j++) {
    const y = 1.071,
      x = j * 2.941,
      k = (index + j + 3) % 5
    if (k === 0) place(g, x, y, 0.515, -0.283, 0.839, bundle)
    else if (k === 1 || k === 4) place(g, x, y, 0.582, 0.05 * j, 1.01, crate)
    else if (k === 2) place(g, x, y, 0.851, 0.257, 0.804, plates, 6, c)
    else place(g, x, y, 0.747, 0.119, 0.872, preserve, true)
  }
  for (let j = 0; j < 6; j++) {
    const h = 2.992 - 0.519 * Math.sin((j / 5) * Math.PI),
      n = (j / 5 - 0.5) * 8.451
    line(dark, n, 3.91, 2.019, n, h, 2.071, 0.026)
    part('drop', '#ffdf89', n, h - 0.047, 2.071, 0.241, 0.371, 0.244, 'light')
    part('bar', brass, n, h + 0.146, 2.071, 0.147, 0.158, 0.15, 'brass')
  }
  pop()
}
function house(g, side, s, index, rand) {
  const { part, push, pop, line } = g,
    w = 8.96,
    h = 7 + rand() * 5.178
  const tone = ['#f5d399', '#e79668', '#d9af75', '#f9d79c', '#ffbd88'][index % 5]
  push(side * (17.941 + rand() * 2.9), -3.54, -s, 0, -H * side)
  part('box', tone, 0, h * 0.5, 0, w, h, 7.77)
  const shutters = index % 3 ? jade : sea
  for (let floor = 0; floor < 2; floor++)
    for (let j = -1; j <= 1; j++) {
      const y = h - 0.937 - 2.552 * floor,
        x = j * 2.681
      part('block', cream, x, y, 3.917, 1.761, 2.095, 0.215, 'bark')
      part('block', '#493842', x, y, 4.026, 1.489, 1.918, 0.167, 'ink')
      part('block', shutters, x, y, 4.118, 0.059, 1.913, 0.094, 'bark')
      for (const n of [-1, 1])
        part('block', shutters, x + n * 0.943, y, 4.283, 0.434, 2.144, 0.091, 'bark', 0, -n * 0.434)
      part('block', cream, x, y - 0.945, 4.181, 1.837, 0.178, 0.447, 'bark')
      if ((j + floor + index) % 2 === 0) {
        part('block', terra, x, y - 0.87, 4.476, 1.473, 0.446, 0.483, 'pot')
        for (let n = 0; n < 6; n++)
          part(
            'leaf',
            mint,
            x - 0.59 + 0.21 * n,
            y - 0.69,
            4.463,
            0.325,
            0.31,
            0.544,
            'botanical',
            0.952,
            n * 0.742,
          )
      }
    }
  for (const r of [-1, 1]) {
    part('box', terra, 0, h + 0.969, r * 2.202, w + 0.674, 0.33, 5.015, 'bark', r * 0.448)
    part('block', dark, 0, h - 0.074, r * 4.169, w + 0.51, 0.316, 0.291, 'bark')
    for (let j = 0; j < 12; j++) {
      const x = (j / 11 - 0.5) * w
      line('#da7048', x, h + 2.096, 0, x, h, r * 4.488, 0.346, 'bark')
    }
  }
  part('box', tone, w * 0.352, h + 1.612, 1.578, 0.991, 2.853, 0.823)
  part('block', terra, w * 0.352, h + 3.121, 1.579, 1.293, 0.327, 1.163, 'bark')
  pop()
}
function orchardTree(g, x, s, r, rand) {
  const { push, pop, part, line } = g
  push(x, -3.45, -s, 0, rand() * TAU, 0, r)
  part('taper', dark, 0, 2.415, 0, 0.708, 5.526, 0.68, 'bark')
  for (let j = 0; j < 7; j++) {
    const a = 2.4 * j,
      x = 1.446 * Math.cos(a),
      z = 1.375 * Math.sin(a),
      y = 4.428 + rand() * 1.936
    line(oak, 0, 2.8, 0, x, y, z, 0.253, 'bark', 'taper')
    part(
      'canopy',
      j % 2 ? '#9eb638' : '#72a044',
      x,
      y,
      z,
      3.513,
      3.696,
      3.264,
      'botanical',
      0.291,
      a,
    )
    for (let i = 0; i < 4; i++)
      part(
        'smallApple',
        ochre,
        x + 1.121 * Math.sin(i),
        y - 0.741,
        z + 1.178 * Math.cos(i),
        0.593,
        0.612,
        0.568,
        'apple',
      )
  }
  pop()
}
export function marketSide(g, s, index, rand, margin = 0) {
  g.shadow(false)
  for (const side of [-1, 1]) {
    if (margin) g.push(side * margin)
    const j = index + (side > 0 ? 1 : 0)
    if (j % 3 !== 1) stall(g, side * 11.37, s, j, rand)
    else {
      orchardTree(g, side * (margin ? 13.384 : 12.361), s, 1.47, rand)
      place(g, side * 9.671, -0.55, -s, side * 0.985, 1.377, crate)
    }
    house(g, side, s, j, rand)
    if (margin) g.pop()
  }
  g.shadow(true)
}
export function counter(g, kitchen, from, to) {
  const { part, push, pop } = g,
    s = (from + to) * 0.5,
    d = to - from
  const wood = kitchen ? '#c79360' : '#ba763b'
  part('box', wood, 0, -1.318, -s, 23.96, 1.448, d, 'bark')
  for (let j = -6; j <= 6; j++) {
    const x = 1.846 * j
    part('block', j % 3 ? wood : '#b66e3c', x, -0.655, -s, 1.847, 0.146, d, 'bark')
  }
  for (const side of [-1, 1]) {
    part('block', dark, side * 11.89, -1.444, -s, 0.262, 1.125, d, 'bark')
    part('block', cream, side * 11.92, -0.865, -s, 0.277, 0.112, d, 'bark')
  }
  if (!kitchen) {
    part('box', '#c44039', 0.38, -0.589, -s, 10.951, 0.087, d, 'woven')
    for (const sign of [-1, 1]) {
      const x = 0.38 + sign * 5.438
      part('box', cream, x, -0.533, -s, 0.162, 0.026, d, 'cloth')
      part('box', red, x, -0.517, -s, 0.048, 0.022, d, 'cloth')
    }
  }
}
export function welcome(g, kitchen) {
  const { push, pop, part, line } = g
  if (kitchen) {
    place(g, -7.721, -0.566, 1.671, 0.819, 1.311, cookware, false)
    place(g, -4.857, -0.557, -3.161, 0.067, 0.841, teacup, '#ed8152')
    place(g, 4.344, -0.548, -6.069, -0.46, 0.651, preserve, true)
    place(g, -5.622, -0.569, -8.781, 0.727, 0.984, blade)
    place(g, 7.14, -0.558, 2.443, -0.727, 1.21, bundle)
  } else {
    place(g, -5.347, -0.556, 1.721, 0.299, 1.219, teacup, sea)
    place(g, 5.377, -0.553, 2.454, -1.12, 1.164, books)
    place(g, -5.144, -0.556, -1.867, 0.323, 1.139, bake)
    place(g, 6.541, -0.555, -0.877, -0.228, 1.147, preserve, true)
    place(g, -8.334, -0.551, -3.127, 1.029, 1.678, bundle)
    place(g, 4.927, -0.556, -2.588, 0.413, 1.031, orchard, 'pear')
    place(g, -5.171, -0.556, -9.736, -0.117, 0.943, bundle)
    place(g, -4.031, -0.557, -7.973, 1.239, 0.677, orchard)
  }
  // Toasted oat crumbs are gathered outside the centre line.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = side * (2.741 + i * 0.32),
        z = 0.778 - i * 0.683
      part(
        'loaf',
        i % 2 ? breadTone : '#d38035',
        x,
        0.006,
        z,
        0.289 - 0.038 * i,
        0.156,
        0.286,
        'pulp',
        0,
        i * 1.221,
      )
    }
  }
}
const breadTone = '#e9ac5e'
export function crumbs(g, vm, from, to, rand) {
  const { e, a, s } = vm,
    { part } = g
  for (let j = 0; j < 38; j++) {
    const d = from + (to - from) * rand()
    if (d < -5 || d > s.finishS + 6) continue
    for (let i = 0; i < s.pieces; i++) {
      if (
        d < a.deck.a[i] ||
        d > a.deck.b[i] ||
        a.deck.rate[i] ||
        ![0, 1, 2, 12].includes(a.deck.kind[i])
      )
        continue
      const x = e.lane(i, d) + (j % 2 ? 1 : -1) * e.widthAt(i, d) * (0.278 + 0.186 * rand())
      const y = e.heightAt(i, x, d) + 0.003,
        k = 0.016 + rand() ** 2 * 0.099
      part(
        'rock',
        j % 3 ? '#edc16e' : '#c97939',
        x,
        y + k * 0.166,
        -d,
        k * 1.18,
        k * 0.706,
        k,
        'pulp',
        rand(),
        rand(),
        rand(),
      )
      break
    }
  }
}
