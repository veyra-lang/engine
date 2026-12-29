import { TAU, cream, brass, butter, red, jade, sea } from './kit.mjs'
import { place, crate } from './market.mjs'
import { teacup, preserve, plates, orchard, bundle, bake } from './table.mjs'

const H = Math.PI / 2,
  C = Math.PI
const oak = '#a26031',
  dark = '#623622',
  leaf = '#557626',
  mint = '#99af39',
  lemon = '#ffb814',
  orange = '#eb8e1c',
  ivory = '#fff0ce'
function sunflowers(g) {
  const { push, pop, part, line } = g
  part('felt', '#553017', 0, 0.061, 0, 2.17, 2.06, 0.1, 'shade', -H)
  part('tea', '#a3512d', 0, -0.047, 0, 1.614, 1.136, 1.594, 'pot')
  part('rim', '#cf794a', 0, 0.624, 0, 1.651, 1.642, 2.21, 'pot', H)
  part('pipe', '#51301b', 0, 0.643, 0, 1.466, 0.071, 1.455, 'bark')
  for (let j = 0; j < 4; j++) {
    const a = 2.44 * j,
      y = 1.84 + 0.557 * Math.sin(a)
    push(0.498 * Math.sin(a), 0, 0.498 * Math.cos(a), 0, a * 0.12)
    line(leaf, 0, 0.523, 0, 0.082, y, 0.01, 0.063, 'botanical')
    for (let k = 0; k < 4; k++)
      part(
        'leaf',
        k % 2 ? mint : leaf,
        0.029,
        0.615 + k * 0.171,
        0,
        0.61,
        0.834,
        1.016,
        'botanical',
        0.181 + k * 0.069,
        j * 0.781 + 2.214 * k,
      )
    push(0.082, y, 0.01, -0.371 + 0.128 * Math.cos(a), a * 0.267 - 0.326, 0.113 * a)
    for (let k = 0; k < 19; k++) {
      push(0, 0, 0, 0, 0, (k * TAU) / 19)
      part(
        'petal',
        k % 2 ? lemon : orange,
        0,
        0.113,
        0.039,
        0.184,
        0.284,
        k % 2 ? 0.409 : 0.368,
        'botanical',
        1.287 + (k % 3) * 0.124,
      )
      pop()
    }
    part('drop', '#51331c', 0, 0, 0.072, 0.428, 0.431, 0.184, 'pulp')
    for (let n = 0; n < 27; n++) {
      const r = 0.178 * Math.sqrt(n / 27)
      part(
        'chip',
        n % 2 ? '#9c6527' : '#6c430d',
        r * Math.sin(n * 2.399),
        r * Math.cos(n * 2.399),
        0.165 - 0.917 * r * r,
        0.057,
        0.061,
        0.061,
        'pulp',
      )
    }
    part('ring', '#e0981d', 0, 0, 0.067, 0.484, 0.485, 0.431, 'pulp')
    pop()
    pop()
  }
}
function berries(g) {
  const { part } = g
  part('cord', '#a15e21', 0, 0.067, 0, 0.846, 0.864, 0.847, 'braid')
  part('tea', '#b67938', 0, 0, 0, 1.99, 1.231, 2.01, 'wovenReed')
  part('cord', '#df924e', 0, 0.774, 0, 2.147, 2.154, 2.147, 'braid')
  part('cord', '#cb8138', 0, 0.645, 0, 2.071, 2.074, 2.071, 'braid', 0, 0.135)
  part('felt', '#411f11', 0, 0.048, 0, 2.52, 2.36, 0.1, 'shade', -H)
  for (let j = 0; j < 15; j++) {
    const a = (TAU * j) / 11,
      r = j < 11 ? 0.761 : 0.34,
      y = j < 11 ? 0.678 : 0.901
    part(
      'berry',
      j % 3 ? '#bd1b2c' : '#d83632',
      r * Math.sin(a),
      y,
      r * Math.cos(a),
      0.521,
      0.469,
      0.521,
      'rasp',
      0.051 * j,
      1.27 * j,
      0.127,
    )
    if (j % 4 === 0)
      part(
        'leaf',
        mint,
        r * Math.sin(a),
        y + 0.24,
        r * Math.cos(a),
        0.233,
        0.498,
        0.533,
        'botanical',
        0.23,
        1.45 * j,
      )
  }
  part('berry', '#dc2227', -0.09, 1.041, -0.236, 0.543, 0.461, 0.477, 'rasp', -0.103)
}
function branch(g, c) {
  const { push, pop, part, line } = g
  line(dark, 0, 0, 0, 0.572, 0.043, -2.729, 0.147, 'bark', 'taper')
  for (let j = 0; j < 5; j++) {
    const x = 0.093 * j,
      z = -0.491 * j - 0.188
    const sign = j % 2 ? 1 : -1
    line(oak, x, 0.063, z, x + 0.716 * sign, -0.215, z - 0.673, 0.061, 'bark', 'taper')
    for (let k = 0; k < 4; k++) {
      const a = 0.571 * k + 0.914
      part(
        'leaf',
        k % 3 ? c : leaf,
        x + sign * 0.131 * k,
        -0.079 - 0.019 * k,
        z - k * 0.109,
        0.441,
        0.437,
        0.627,
        'botanical',
        -0.681 + 0.12 * Math.sin(a),
        -sign * a,
        0.157,
      )
    }
  }
}
function tree(g, rand) {
  const { part, push, pop, line } = g
  part('taper', dark, 0, 2.21, 0, 0.577, 5.386, 0.589, 'bark', -0.058)
  for (let j = 0; j < 7; j++) {
    const a = j * 2.39,
      y = 4.972 + rand() * 1.367,
      x = 1.136 * Math.cos(a),
      z = 1.111 * Math.sin(a)
    line(oak, 0, 3.141, 0, x, y, z, 0.213, 'bark', 'taper')
    part(
      'canopy',
      j % 2 ? '#749523' : '#b9c534',
      x,
      y,
      z,
      3.437,
      2.348,
      3.451,
      'botanical',
      0.13,
      a,
    )
    push(x, y - 0.861, z, 0.157, a, -0.061, 0.841)
    branch(g, j % 2 ? '#bdb83c' : '#84a332')
    pop()
  }
}
function servingBoard(g) {
  const { push, pop, part } = g
  crate(g, false)
  part('block', oak, 0, 1.129, 0, 3.047, 0.182, 2.101, 'bark')
  part('towel', ivory, 0.361, 1.249, 1.219, 1.622, 1.174, 1.898, 'towel')
  for (const [form, finish] of [
    ['dough', 'bread'],
    ['open', 'sponge'],
  ])
    part(form, '#e58f31', -0.036, 1.219, -0.083, 1.727, 1.283, 2.094, finish, 0, 0.619)
  for (let i = 0; i < 32; i++) {
    const u = i / 31
    const x = 0.361 + (u - 0.5) * 1.702
    const fold = 0.013 * Math.sin(17.86 * u + 0.45 * Math.sin(7.93)) + 0.007 * Math.sin(u * 32)
    const end = 1.219 + 1.898 * (0.089 + fold)
    g.line(
      ivory,
      x,
      0.274 + fold,
      end,
      x + 0.009 * Math.sin(37 * u),
      0.162 + fold + 0.021 * Math.sin(47 * u),
      end - 0.027,
      0.019,
      'cloth',
    )
  }
}
export function courtyard(g, from, to, rand) {
  const { part } = g,
    d = to - from
  for (const sign of [-1, 1]) {
    part('box', cream, 8.361 * sign, -0.731, -0.5 * (from + to), 7.785, 0.274, d + 0.016, 'stone')
    part('box', dark, sign * 12.01, -1.27, -0.5 * (from + to), 0.411, 1.146, d + 0.016, 'bark')
  }
  if (from === 0 || to === 0 || from >= 105) {
    if (from === 0 || to === 0)
      part('box', cream, 0, -0.639, -0.5 * (from + to), 23.78, 0.103, d, 'stone')
    // Keep the entire shop orbit clear, including the outer petals, the
    // towel and the loaf on the near end of the board.
    if (to === 0) {
      part('box', cream, 0, -0.117, 13.99, 14.064, 0.202, 14.196, 'stone')
      place(g, 6.537, -0.025, 4.933, -2.656, 1.723, preserve)
      place(g, 5.064, -0.028, 3.714, -0.68, 1.228, berries)
      place(g, 6.362, -0.037, 0.616, 2.183, 1.062, sunflowers)
      place(g, 0.118, -0.033, 7.183, -2.533, 1.194, servingBoard)
      place(g, -5.398, -0.023, 8.638, -1.216, 1.237, teacup, cream)
      place(g, 6.433, -0.021, 10.367, -1.684, 1.678, bundle)
      place(g, -4.412, 0.0, 4.817, -2.192, 1.036, sunflowers)
      place(g, -4.975, -0.018, 12.634, 0.213, 1.19, tree, rand)
      place(g, 6.72, -0.028, 6.128, 0.48, 1.129, tree, rand)
      place(g, 0.261, 0.0, 16.743, 3.1, 1.006, serving[26])
    }
    if (from === 0) {
      place(g, 5.739, 0.002, -2.931, 0.418, 0.86, sunflowers)
      place(g, -5.068, 0.0, -3.276, 0.641, 1.079, berries)
      place(g, -6.775, -0.021, -7.263, 0.548, 1.236, tree, rand)
      place(g, 5.924, -0.012, -8.768, -0.582, 1.12, tree, rand)
      place(g, -4.393, -0.044, -8.614, 0.858, 1.026, sunflowers)
    }
  }
  for (const side of [-1, 1]) {
    if (from === 0 || to === 0) {
      part('box', cream, side * 7.267, -0.131, -0.5 * (from + to), 6.757, 0.202, d + 0.023, 'stone')
      for (let j = 0; j < 6; j++) {
        const x = (4.124 + rand() * 1.61) * side,
          s = from + d * rand()
        for (let n = 0; n < 6; n++)
          part(
            'leaf',
            n % 2 ? mint : leaf,
            x,
            -0.036,
            -s,
            0.127,
            0.144,
            0.289 * rand() + 0.136,
            'botanical',
            0.917 * rand(),
            (TAU * n) / 6,
          )
        part('rock', '#998571', x, -0.016, -s, 0.336, 0.111, 0.251, 'matte')
      }
    }
  }
}
import { serving } from './table.mjs'
