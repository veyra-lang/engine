import { TAU, cream, brass, butter, red, jade, sea, cocoa, ink } from './kit.mjs'
import { place } from './market.mjs'
import {
  plates,
  teacup,
  cookware,
  blade,
  preserve,
  bundle,
  bake,
  orchard,
  breakfastBox,
  books,
} from './table.mjs'
const H = Math.PI / 2,
  C = Math.PI
const celadon = '#458780',
  fir = '#225865',
  tile = '#97b9ad',
  ivory = '#ffedcd',
  navy = '#28475a',
  oak = '#9c603d',
  glass = '#b9daf1',
  steel = '#9ebacc',
  chrome = '#e1ddc2',
  bronze = '#cd7d42',
  apricot = '#d7793d',
  cranberry = '#a92c3f'

function shutter(g, x, y, w, h, tone) {
  const { part } = g
  part('block', tone, x, y, 0.43, w, h, 0.521, 'bark')
  part('block', fir, x, y, 0.725, w - 0.57, h - 0.56, 0.132, 'bark')
  part('block', tone, x, y, 0.837, w - 0.788, h - 0.776, 0.164, 'bark')
  for (const k of [-1, 1])
    part('block', cream, x + k * (w * 0.5 - 0.122), y, 0.719, 0.086, h - 0.137, 0.081, 'bark')
  part('pipe', brass, x * 0.393, y - 0.137 * h, 0.956, 0.226, 0.261, 0.227, 'brass', H)
  part('drop', bronze, x * 0.393, y - 0.137 * h, 1.08, 0.332, 0.331, 0.236, 'brass')
}
function wall(g, index, rand) {
  const { push, pop, part, line } = g
  const c = index % 3 ? '#15505b' : '#1d4152'
  part('box', '#69423a', 0, 4.257, 0, 10.511, 19.616, 0.471)
  part('box', tile, 0, 2.489, 0.271, 10.5, 6.311, 0.43, 'tile')
  part('block', navy, 0, -0.851, 0.357, 10.495, 1.287, 1.319, 'bark')
  part('block', ivory, 0, -0.187, 1.958, 10.492, 0.531, 3.682, 'pot')
  part('block', oak, 0, 3.681, 1.036, 10.554, 0.261, 1.868, 'bark')
  if (index % 2 === 0) {
    for (const sign of [-1, 1]) shutter(g, sign * 2.568, 6.984, 5.076, 6.338, c)
    part('block', oak, 0, 10.097, 0.787, 10.557, 0.328, 1.479, 'bark')
    part('pipe', bronze, 0, 3.381, 1.721, 0.124, 10.59, 0.119, 'brass', 0, 0, H)
    for (let n = 0; n < 6; n++) {
      const x = (n - 2.5) * 1.473
      part('loop', chrome, x, 3.259, 1.732, 0.319, 0.399, 0.417, 'brass')
      push(
        x,
        1.212 + 0.43 * rand(),
        1.736,
        0.161 * Math.sin(n),
        0.176 * Math.sin(index + n),
        0,
        0.473,
      )
      if (n % 2 === 0) blade(g, true)
      else {
        part('tray', bronze, 0, 0, 0.03, 2.25, 2.813, 2.243, 'brass', H)
        part('block', navy, 0, 2.198, 0, 0.466, 3.249, 0.191, 'pot')
        part('block', bronze, 0, 1.582, 0, 0.351, 1.75, 0.26, 'brass')
      }
      pop()
    }
  } else {
    part('box', '#acf0f0', 0, 5.883, 0.51, 8.448, 8.247, 0.099, 'daylight')
    for (let j = 0; j < 4; j++) {
      const x = (j - 1.5) * 1.93
      part(
        'canopy',
        j % 2 ? '#91b147' : '#80aa73',
        x,
        3.847,
        0.57,
        3.618,
        3.113 + rand() * 0.926,
        0.248,
        'botanical',
      )
    }
    for (const k of [-2, -1, 0, 1, 2]) {
      part(
        'box',
        ivory,
        k * 2.06,
        5.903,
        0.634,
        Math.abs(k) === 2 ? 0.481 : 0.155,
        8.176,
        0.532,
        'bark',
      )
      part(
        'box',
        ivory,
        0,
        5.903 + k * 1.987,
        0.631,
        8.476,
        Math.abs(k) === 2 ? 0.409 : 0.162,
        0.537,
        'bark',
      )
    }
    part('block', ivory, 0, 1.753, 1.109, 9.3, 0.437, 1.586, 'pot')
    for (const k of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        part(
          'cloth',
          j % 2 ? cranberry : ivory,
          k * (4.844 - 0.225 * j),
          5.676,
          0.96 + 0.21 * Math.sin(j),
          0.346,
          4.66,
          9.469,
          j % 2 ? 'woven' : 'cloth',
          H,
          0.001,
          -0.07 * k,
        )
      }
      part('block', bronze, k * 4.083, 4.132, 1.099, 1.741, 0.231, 0.741, 'brass')
    }
    place(g, -2.671, 1.978, 1.163, -0.614, 0.63, bundle)
    place(g, 2.612, 1.978, 1.171, 0.337, 0.777, teacup)
  }
  const tones = [cranberry, cream, jade, apricot]
  for (let j = 0; j < 3; j++) {
    const c = tones[(index + j) % 4],
      x = (j - 1) * 3.198
    if (index % 3 === 0 && j === 0) {
      place(g, x, 0.081, 2.289, 0.341, 0.899, plates, 7, jade)
      continue
    }
    const h = 1.387 + 0.483 * rand(),
      w = 1.969 + 0.192 * rand()
    part('tin', c, x, 0.077, 2.268, w, h, w, 'pot')
    part('potLid', chrome, x, 0.081 + 0.865 * h, 2.268, w * 0.917, 0.872, w * 0.917, 'brass')
    part('drop', brass, x, 0.343 + 0.869 * h, 2.268, 0.252, 0.161, 0.252, 'brass')
    part(
      'moon',
      c === cream ? cranberry : ivory,
      x,
      h * 0.49,
      2.257 + w * 0.408,
      0.442,
      0.422,
      0.112,
      'pot',
    )
  }
}
export function cabinets(g, s, index, rand, margin = 0) {
  const { push, pop, part, line } = g
  g.shadow(false)
  for (const sign of [-1, 1]) {
    push(sign * (14.77 + margin), -0.889, -s, 0, -sign * H)
    wall(g, index + (sign < 0 ? 1 : 0), rand)
    pop()
  }
  part('box', '#543539', 0, 12.232, -s, 30.185 + 2 * margin, 0.638, 10.51, 'bark')
  part('block', '#80412d', 0, 11.347, -s + 2.883, 30.184 + 2 * margin, 1.277, 1.338, 'bark')
  g.shadow(true)
}
export function backwall(g, s, sign, rand) {
  const { push, pop, part } = g
  g.shadow(false)
  for (let x = -1; x <= 1; x++) {
    push(x * 10.51, -0.89, -s, 0, sign === 1 ? 0 : Math.PI)
    wall(g, x + 3, rand)
    pop()
  }
  g.shadow(true)
}
export function splash(g) {
  const { part, line, push, pop } = g
  // A moving turner spans a deep copper washing bowl. Its lips sit just
  // outside the playable surface, so it remains clear of the landing line.
  push(0, -2.969, -51, 0.0, 0.0)
  part('tray', steel, 0, 0, 0, 13.512, 15.243, 9.132, 'brass')
  part('pipe', '#3c8a9e', 0, 1.927, 0, 11.018, 0.117, 7.931, 'water')
  part('rim', chrome, 0, 2.425, 0, 13.75, 9.251, 7.193, 'brass', H)
  part('pipe', chrome, -7.226, 4.186, 0, 0.589, 4.909, 0.596, 'brass')
  part('arch', chrome, -5.693, 6.543, 0, 3.903, 3.688, 4.942, 'brass')
  part('pipe', chrome, -3.938, 6.163, 0, 0.479, 0.913, 0.493, 'brass')
  part('pipe', '#8fd6e2', -3.937, 3.847, 0, 0.128, 3.893, 0.132, 'water')
  part('rim', '#83d5d9', -3.937, 2.043, 0, 1.201, 1.19, 1.631, 'water', H)
  part('tray', cream, 3.681, 2.321, 0.342, 2.98, 2.683, 2.99, 'pot', -0.61, 0.231, 1.11)
  pop()
}
export function copperCounter(g, from, to) {
  const { part } = g
  if (from < 47) countertop(g, from, Math.min(to, 47))
  if (to > 55) countertop(g, Math.max(55, from), to)
  if (from <= 51 && to > 51) splash(g)
  const placeAt = (s, x, y, angle, k, fn, ...args) => {
    if (s >= from && s < to) place(g, x, y, -s, angle, k, fn, ...args)
  }
  placeAt(13, -6.59, -0.555, 0.713, 1.15, bake, true)
  placeAt(16, 4.752, -0.55, 0.18, 1.134, teacup, cranberry)
  placeAt(27, 8.107, -0.558, 0.0, 1.017, cookware, false)
  placeAt(32, -6.723, -0.556, 0.843, 1.247, preserve)
  placeAt(39, 5.733, -0.561, 0.37, 0.73, plates, 8, navy)
  placeAt(45, -5.739, -0.553, 0.64, 0.871, breakfastBox)
  placeAt(55.629, 7.481, -0.552, 0.0, 1.12, orchard, 'pear')
  placeAt(61.91, -4.267, -0.549, 0.93, 1.042, preserve, true)
  placeAt(68.749, -5.617, -0.547, 0.18, 1.253, cookware, true)
  placeAt(76.611, 6.327, -0.554, -0.337, 1.34, teacup, navy)
  placeAt(82.31, 5.471, -0.548, 0.07, 1.063, books)
  placeAt(90.127, -7.77, -0.553, 0.499, 1.211, bundle)
  placeAt(109.16, 4.965, -0.557, 0.736, 1.23, bake, true)
  placeAt(123.27, -5.726, -0.558, 0.67, 1.317, preserve)
  placeAt(130.2, -4.519, -0.555, -0.21, 1.478, cookware, false)
  for (let j = 0; j < 2; j++) {
    const z = 24 + j * 62
    if (z < from || z >= to) continue
    for (const sign of [-1, 1]) {
      const x = sign * 5.673
      part('block', navy, x, -0.454, -z, 9.092, 0.261, 10.943, 'pot')
      for (const y of [z - 2.363, z + 2.373]) {
        part('pipe', ink, x, -0.218, -y, 4.176, 0.372, 4.176, 'ink')
        for (let k = 0; k < 4; k++)
          part(
            'ring',
            k % 2 ? steel : bronze,
            x,
            -0.031,
            -y,
            1.627 + 0.65 * k,
            1.627 + 0.65 * k,
            1.673,
            'brass',
            H,
          )
      }
    }
  }
}
function countertop(g, a, b) {
  if (b <= a) return
  const { part } = g,
    d = b - a,
    s = 0.5 * (a + b)
  part('box', '#cd9971', 0, -1.511, -s, 23.588, 1.882, d, 'bark')
  for (let j = -5; j <= 5; j++) {
    part('box', j % 3 ? '#ae6240' : '#b26f43', j * 2.143, -0.621, -s, 2.139, 0.096, d, 'bark')
  }
  for (const k of [-1, 1]) {
    part('block', navy, 11.723 * k, -1.259, -s, 0.391, 1.415, d, 'bark')
    part('block', bronze, 11.844 * k, -0.693, -s, 0.314, 0.181, d, 'brass')
  }
}

// Decorative rail and dowels meet at the handles of the hanging pans.
// There are openings in the upper shutters for angled morning sunlight.
function herbs(g) {
  const { part, line, push, pop } = g
  part('pipe', oak, 0, 0.441, 0, 0.083, 1.108, 0.081, 'cloth')
  part('ring', bronze, 0, 0.19, 0, 0.334, 0.333, 0.541, 'brass', H)
  for (let j = 0; j < 7; j++) {
    const a = (TAU * j) / 7
    push(0, 0, 0, 0, a, 0.13 + 0.27 * Math.sin(a))
    const y = 0.43 + 0.267 * Math.sin(a * 2)
    line('#708b33', 0, 0.273, 0, 0.113, -0.55 - y, 0.064, 0.027, 'botanical')
    for (let i = 0; i < 5; i++)
      part(
        'leaf',
        '#78893b',
        0.069,
        -0.143 * i,
        0,
        0.276,
        0.478,
        0.472,
        'botanical',
        -0.831,
        2.77 * i,
      )
    for (let i = 0; i < 4; i++)
      part(
        'bead',
        i % 2 ? '#9b69a1' : '#795081',
        0.087,
        -0.343 - y - i * 0.106,
        0.046,
        0.16,
        0.193,
        0.162,
        'pulp',
      )
    pop()
  }
}
export function copperRow(g, s, sign, rand) {
  const { push, pop, part, line } = g
  push(sign * 8.637, -0.497, -s, 0, -H * sign)
  part('box', '#25505c', 0, 4.647, -0.093, 13.119, 12.377, 0.497, 'tile')
  part('block', oak, 0, 0.17, 0.676, 13.347, 1.261, 2.037, 'bark')
  part('block', '#bb7d46', 0, 0.893, 0.718, 13.632, 0.232, 2.225, 'bark')
  for (const x of [-4.841, -1.621, 1.621, 4.841]) {
    part('arch', '#40757b', x, 5.291, 0.167, 3.148, 3.513, 4.223, 'pot')
    for (const side of [-1, 1])
      part('block', '#40757b', x + side * 1.444, 3.06, 0.169, 0.252, 4.739, 0.347, 'pot')
    part('pipe', brass, x, 5.336, 0.68, 0.197, 1.391, 0.182, 'brass', H)
  }
  part('pipe', bronze, 0, 5.312, 1.298, 0.178, 13.189, 0.173, 'brass', 0, 0, H)
  for (const s of [-1, 1]) {
    part('box', oak, 4.54 * s, 7.127, 1.281, 4.676, 0.276, 2.409, 'bark')
    part('block', brass, 4.54 * s, 7.188, 2.413, 4.772, 0.232, 0.114, 'brass')
    for (let n = 0; n < 4; n++) {
      const x = (2.86 + n * 0.941) * s
      part('tea', '#fce2b9', x, 7.159, 1.843, 0.7, 0.971, 0.693, 'pot')
      part('herb', n % 2 ? '#8aab3f' : '#708b25', x, 7.721, 1.818, 1.282, 1.02, 1.216, 'botanical')
      part(
        'vine',
        n % 2 ? '#67822e' : '#8caa4a',
        x,
        7.749,
        2.269,
        1.811,
        2.37 + 0.49 * Math.sin(n),
        1.297,
        'botanical',
      )
    }
  }
  for (let j = 0; j < 5; j++) {
    const x = (j - 2) * 2.381,
      r = 1.859 + 0.514 * rand(),
      y = 3.298 - 0.381 * rand()
    if (j === 3) {
      place(g, x, 4.562, 1.343, 0.241, 1.481, herbs)
      continue
    }
    const tone = j % 3 ? '#c86d38' : '#a8532d'
    part('loop', chrome, x, 5.078, 1.308, 0.371, 0.457, 0.562, 'brass')
    part('block', tone, x, (y + 4.96) * 0.5, 1.326, 0.371, 5.039 - y, 0.181, 'brass')
    part('block', navy, x, 4.721, 1.337, 0.422, 0.573, 0.271, 'ink')
    part('pot', tone, x, y, 0.783, r, 1.468, r, 'brass', H)
    part('rim', gold, x, y, 1.636, r * 1.06, r * 1.056, 1.313, 'brass')
    part('rim', bronze, x, y, 0.941, r * 0.932, r * 0.936, 1.19, 'brass')
    for (const end of [-1, 1])
      part('drop', chrome, x + 0.094 * end, y + 0.41 * r, 1.193, 0.141, 0.15, 0.142, 'brass')
  }
  place(g, -3.742, 1.014, 0.791, 0.316, 0.704, preserve)
  place(g, -2.323, 1.014, 0.826, -0.72, 0.497, preserve, true)
  part('tea', '#fce2b9', -5.643, 1.014, 0.973, 1.223, 1.255, 1.24, 'flowered')
  part('herb', '#758b24', -5.61, 1.718, 0.973, 1.853, 1.784, 1.919, 'botanical')
  part('vine', '#778c35', -5.653, 1.767, 1.598, 2.491, 2.023, 1.627, 'botanical')
  place(g, 0.794, 1.019, 0.872, 0.657, 0.577, teacup, cream)
  place(g, 4.839, 1.017, 0.781, 0.44, 0.61, bundle)
  pop()
}
const gold = '#efa348'
export function stew(g) {
  const { part, push, pop, line } = g
  const copper = '#d57a40'
  part('pot', copper, 0, -1.869, 0, 5.712, 3.851, 5.72, 'brass')
  part('rim', gold, 0, 0.368, 0, 6.042, 6.041, 2.817, 'brass', H)
  part('pipe', '#d46c24', 0, 0.069, 0, 5.355, 0.13, 5.359, 'sweet')
  for (let j = 0; j < 27; j++) {
    const a = j * 2.39,
      r = 2.383 * Math.sqrt(j / 27)
    push(Math.sin(a) * r, 0.104, Math.cos(a) * r, 0, a, 0.235 * Math.sin(a))
    if (j % 3 === 0) part('leaf', '#498435', 0, 0, 0, 0.39, 0.39, 0.617, 'botanical')
    else if (j % 3 === 1) part('block', '#ec962e', 0, 0, 0, 0.382, 0.226, 0.389, 'sweet')
    else part('drop', '#f6d69d', 0, 0.0, 0, 0.21, 0.18, 0.26, 'sweet')
    pop()
  }
  for (const sign of [-1, 1]) {
    part(
      'lug',
      bronze,
      sign * 2.676,
      -0.29,
      0,
      1.319,
      1.484,
      1.797,
      'brass',
      H,
      sign > 0 ? 0 : Math.PI,
    )
    for (const k of [-1, 1])
      part('drop', brass, 2.79 * sign, -0.282, k * 0.639, 0.263, 0.266, 0.248, 'brass')
  }
}
export function cookery(g, t, vm) {
  const { s } = vm
  for (const [x, z, r] of [
    [-5.06, 9.82, 1],
    [4.899, 25.89, 0.94],
    [-3.748, 114.773, 0.87],
  ]) {
    const dist = z - s.cs
    if (dist > 23 || dist < -8) continue
    for (let i = 0; i < 13; i++) {
      const age = (t * 0.557 + i * 0.489) % 1
      const a = 2.39 * i + 0.327 * Math.sin(age * 3.1)
      const u = (i % 3) * 0.491 * r + 0.563
      const y = 0.191 + 0.269 * Math.sin(age * 3.141)
      const k = 0.189 * (1 - age) + 0.021
      g.part('bead', '#ffe4a8', x + Math.sin(a) * u, y, -z + Math.cos(a) * u, k, k, k, 'sweet')
      const cloud = 0.319 + 0.807 * age
      g.part(
        'felt',
        '#ffe5bb',
        x + Math.sin(a) * u + age * 0.283,
        0.433 + age * 3.486,
        -z + Math.cos(a) * u,
        cloud,
        cloud * 1.62,
        0.061,
        'steam',
        0,
        0.132,
        age * 0.296,
      )
    }
  }
}
