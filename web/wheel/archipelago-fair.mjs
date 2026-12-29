// The first five stations of each sea take their shapes from a morning
// fair, kitchen utensils, clockwork, weather and the conservatory.
import { TAU } from './kit.mjs'

const { sin, cos } = Math
const H = Math.PI / 2
const gold = 0xffbd36,
  brass = 0xcb6827,
  shell = 0xfff0cc,
  bone = 0xfff9ec
const red = 0xec3926,
  ruby = 0xbd1d32,
  shade = 0x822e27,
  tea = 0x56303a
const jade = 0x17987e,
  green = 0xa7cd3c,
  pine = 0x16634b,
  ink = 0x173455,
  blue = 0x237cc2

export function blossom(g, x, y, z, k, c = shell) {
  g.push(x, y, z, -0.48, 0.06, 0, k)
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5
    g.dot(c, 0.336 * cos(a), 0.336 * sin(a), 0, 0.553, 0.534, 0.242, 0, 0, a)
  }
  g.ball(gold, 0, 0, 0.142, 0.394)
  g.pop()
}
export function lamp(g, x, y, z, k = 1) {
  g.push(x, y, z, 0, 0, 0, k)
  g.drum(tea, 0, 0, 0, 0.433, 1.309, 0.433)
  g.light('bud', 0xffc74b, 0, 0, 0, 0.847, 1.148, 0.847)
  g.light('drum', 0xfff5aa, 0, 0, 0, 0.869, 0.23, 0.869)
  g.pop()
}
export function puff(g, t, x, y, z, k = 1, colour = bone) {
  for (let j = 0; j < 4; j++) {
    const f = (t * 0.493 + j * 0.25) % 1
    const d = (0.321 + 0.526 * f) * k * Math.min(1, f * 7, (1 - f) * 3.11)
    g.ball(
      colour,
      x + k * f * (0.742 + 0.243 * cos(f * 8 + t)),
      y + k * f * 1.94,
      z,
      d,
      d * 0.963,
      d,
    )
  }
}

function awning(g, y, w, d, c) {
  for (let j = 0; j < 7; j++) {
    const x = ((j - 3) * w) / 7
    g.block(j % 2 ? shell : c, x, y, 0, w / 7 + 0.001, 0.167, d, 0.192)
    g.ball(j % 2 ? shell : c, x, y - 0.123 * d, d * 0.465, w / 7 + 0.045, 0.4, 0.285)
  }
}
function fruit(g, x, y, z, r, c) {
  g.ball(c, x, y, z, r, r * 0.973, r)
  g.dot(green, x + 0.136 * r, y + 0.465 * r, z, r * 0.42, 0.23 * r, r * 0.317, 0, 0, 0.612)
}

function market(g, c) {
  if (c === 0) {
    g.soft(0xb65925, 0, 0.596, 0, 2.88, 1.195, 1.742)
    for (const x of [-1.22, 1.22]) g.rod(shade, x, 0, -0.669, x, 2.394, -0.669, 0.147)
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.86
      g.block(shell, x, 1.143, 0.256, 0.796, 0.213, 1.201)
      for (let j = 0; j < 4; j++)
        fruit(
          g,
          x + 0.177 * (j % 2 ? 1 : -1),
          1.359,
          0.529 - 0.42 * (j >> 1),
          0.447,
          [red, gold, green][i],
        )
    }
    g.block(tea, 0, 0.636, 0.866, 2.661, 0.676, 0.082)
    for (let j = 0; j < 8; j++)
      g.block(j % 2 ? gold : brass, (j - 3.5) * 0.331, 0.642, 0.941, 0.252, 0.632, 0.084)
    awning(g, 2.492, 3.407, 2.273, red)
    fruit(g, -0.47, 3.024, -0.334, 1.11, red)
    fruit(g, 0.506, 3.022, -0.28, 1.048, 0xff8423)
    g.rod(pine, -0.025, 2.854, -0.335, -0.026, 3.858, -0.32, 0.128)
    for (const x of [-1, 1])
      g.ball(x < 0 ? green : jade, x * 0.348, 3.683, -0.303, 0.927, 0.308, 0.707, -0.3, 0, 0.48 * x)
    return (p, t) => {
      p.push(-1.183, 2.436, 0.811, 0, 0, 0.19 * sin(t * 2.35))
      lamp(p, 0, -0.57, 0, 0.646)
      p.pop()
    }
  }
  if (c === 1) {
    for (let j = 0; j < 5; j++) {
      const a = j * 1.136 - 0.689
      const x = 1.026 * sin(a),
        z = 0.732 * cos(a)
      g.drum(j % 2 ? brass : shade, x, 0.186 + j * 0.158, z, 1.182, 0.372 + j * 0.316, 1.182)
      g.drum(gold, x, 0.382 + j * 0.316, z, 1.243, 0.141, 1.243)
    }
    g.ball(0xff8243, -0.487, 2.117, 0.236, 1.955, 2.169, 1.874)
    g.ball(0xffac5b, 0.543, 2.089, 0.247, 1.913, 2.107, 1.871)
    g.dot(0xffbc53, 0.065, 1.586, 0.46, 1.681, 1.782, 1.606)
    g.rod(tea, 0.04, 2.75, 0.12, 0.348, 3.778, 0.098, 0.181)
    for (const s of [-1, 1])
      g.ball(s < 0 ? pine : green, s * 0.659, 3.548, 0, 1.805, 0.567, 0.862, 0, 0.19 * s, 0.453 * s)
    blossom(g, -1.232, 1.02, 1.001, 0.656)
    return (p, t) =>
      blossom(p, 0.799 + 0.267 * cos(t), 1.855 + 0.231 * sin(t * 1.24), 1.09, 0.575, 0xffc5b3)
  }
  if (c === 2) {
    g.drum(shade, 0, 0.328, 0, 2.855, 0.683, 2.084)
    g.drum(brass, 0, 0.634, 0, 3.036, 0.205, 2.262)
    g.ball(ruby, 0, 1.993, -0.186, 2.847, 2.734, 1.968)
    g.drum(0xffc283, 0, 2.03, 0.442, 2.619, 0.274, 2.506, H)
    for (let j = 0; j < 6; j++) {
      const a = (j * TAU) / 6
      for (let n = 0; n < 5; n++) {
        const d = a + (n < 2 ? 0.256 : 0.181) * ((n < 2 ? (n % 2) - 0.5 : n - 3) * 1.95)
        const r = n < 2 ? 0.598 : 0.946
        g.dot(
          n % 2 ? 0xd11b36 : 0xff3851,
          r * sin(d),
          2.047 + r * cos(d),
          0.621,
          0.404,
          0.521,
          0.401,
          0,
          0,
          -d,
        )
      }
    }
    for (let j = -1; j < 2; j++)
      g.cone(red, j * 0.333, 3.608, -0.314, 0.555, 0.94, 0.681, 0, 0, -j * 0.392)
    blossom(g, -1.296, 0.633, 0.876, 0.659)
    return (p, t) => {
      const a = t * 1.914
      p.light(
        'glint',
        shell,
        0.88 * cos(a),
        2.03 + 0.881 * sin(a),
        0.912,
        0.359,
        0.643,
        0.066,
        -0.26,
        0,
        a,
      )
    }
  }
  // At dusk the stall folds into an illuminated bakery.
  g.soft(0x9a3e4c, 0, 1.287, 0, 2.748, 2.613, 1.746)
  for (let j = -1; j < 2; j++) {
    g.block(tea, j * 0.797, 1.241, 0.902, 0.713, 1.585, 0.108)
    g.light('box', 0xffac3c, j * 0.797, 1.334, 0.991, 0.574, 1.215, 0.096)
    g.block(shade, j * 0.797, 1.302, 1.043, 0.061, 1.34, 0.067)
    g.block(shade, j * 0.797, 1.302, 1.043, 0.663, 0.059, 0.067)
  }
  g.soft(0x253869, 0, 2.577, 0, 3.38, 0.431, 2.097)
  g.skirt(0x267d87, 0, 2.992, 0, 3.024, 0.715, 1.914)
  g.light('crescent', gold, 0, 3.668, 0.292, 1.519, 1.473, 0.29, -0.36, 0, 0.525)
  for (const s of [-1, 1]) lamp(g, 1.33 * s, 1.742, 1.046, 0.586)
  return (p, t) => {
    for (let i = -2; i <= 2; i++)
      p.light(
        'bud',
        i % 2 ? 0xff653b : 0xffea87,
        i * 0.52,
        2.186 + 0.12 * i * i + 0.06 * sin(t + i),
        1.116,
        0.221,
      )
  }
}

function handle(g, x, y, z, r, c) {
  g.ring(c, x, y, z, r, r, 0.933 * r, 0, 0.182, 0)
}
function pan(g) {
  for (const s of [-1, 1]) handle(g, s * 1.41, 1.48, 0.112, 1.064, tea)
  g.drum(tea, 0, 0.22, 0, 2.618, 0.364, 2.372)
  g.skirt(0xc45623, 0, 1.026, 0, 3.13, 1.71, 2.741, Math.PI)
  g.drum(0xf9842d, 0, 1.795, 0, 3.213, 0.27, 2.843)
  g.drum(shade, 0, 1.931, 0, 2.879, 0.095, 2.498)
  g.drum(0xffda7d, 0, 1.994, 0, 2.64, 0.087, 2.286)
  g.ring(gold, 0, 1.945, 0, 3.225, 2.857, 1.18, H)
  for (const x of [-1, 1]) g.ball(gold, x * 0.794, 1.237, 0.984, 0.278)
  g.rod(brass, 0.213, 1.932, 0.131, 1.054, 3.523, -0.191, 0.185)
  g.ball(0xde8536, 1.054, 3.51, -0.191, 0.875, 1.169, 0.341, -0.26, -0.097, -0.458)
  g.block(bone, -0.454, 2.097, 0.087, 0.678, 0.297, 0.583, 0, 0.53)
}
function kitchen(g, c) {
  if (c === 0) {
    pan(g)
    return (p, t) => puff(p, t, -0.877, 2.062, -0.026, 0.93)
  }
  if (c === 1) {
    const steel = 0x9eddeb
    g.skirt(jade, 0, 1.023, 0, 2.307, 1.841, 2.211, Math.PI)
    for (const y of [0.196, 1.503, 1.878])
      g.drum(y > 1.8 ? gold : shell, 0, y, 0, 1.762 + y * 0.375, 0.165, 1.746 + y * 0.34)
    g.drum(tea, 0, 1.996, 0, 1.933, 0.133, 1.871)
    for (let k = -1; k <= 1; k++) {
      g.push(k * 0.584, 1.861, k === 0 ? -0.275 : 0.168, 0, 0, -k * 0.437)
      g.rod(k === 0 ? gold : steel, 0, 0, 0, 0, 1.876, 0, 0.188)
      if (k < 0) {
        g.soft(steel, 0, 1.53, 0, 0.911, 0.527, 0.261)
        for (let j = 0; j < 4; j++) g.block(steel, (j - 1.5) * 0.246, 2.036, 0, 0.141, 0.948, 0.232)
      } else if (k === 0) g.ball(gold, 0, 2.046, 0, 1.148, 1.528, 0.405, -0.35)
      else g.soft(bone, -0.139, 1.729, 0, 0.531, 1.812, 0.205)
      g.pop()
    }
    blossom(g, -0.274, 0.91, 0.968, 0.762)
    return (p, t) =>
      p.light('glint', bone, -0.232 + 0.36 * sin(t), 4.101, 0.21, 0.457, 0.65, 0.117, -0.28, 0, t)
  }
  if (c === 2) {
    g.drum(shell, 0, 0.146, 0, 3.236, 0.214, 2.822)
    g.ring(gold, 0, 0.248, 0, 3.198, 2.795, 0.907, H)
    for (let j = 0; j < 3; j++) {
      const s = j === 1 ? -1 : 1
      g.push(j === 2 ? -0.365 : 0, 0.321 + j * 0.902, 0.0, 0, 0.225, -s * 0.174)
      handle(g, s * 1.106, 0.544, 0, 1.064, j === 0 ? jade : gold)
      g.skirt([jade, shell, blue][j], 0, 0.491, 0, 2.096, 1.05, 2.02, Math.PI)
      g.drum(gold, 0, 0.937, 0, 2.175, 0.149, 2.098)
      if (j === 2) g.drum(tea, 0, 1.026, 0, 1.986, 0.079, 1.851)
      else blossom(g, 0, 0.571, 0.95, 0.454, j ? red : shell)
      g.pop()
    }
    return (p, t) => puff(p, t, -0.717, 3.118, 0, 0.669)
  }
  g.drum(ruby, 0, 0.862, 0, 2.905, 1.678, 2.656)
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * TAU
    g.rod(red, 1.417 * cos(a), 0.183, 1.301 * sin(a), 1.46 * cos(a), 1.481, 1.348 * sin(a), 0.276)
  }
  g.drum(shell, 0, 1.572, 0, 3.277, 0.274, 2.975)
  g.ball(0xee8524, 0, 1.978, 0, 3.268, 1.635, 2.975)
  g.drum(0xffab31, 0, 2.318, 0, 3.018, 0.676, 2.752)
  g.ball(0xffdd8d, 0.015, 2.64, 0, 3.031, 0.561, 2.768)
  for (let k = 0; k < 8; k++)
    g.ball(bone, 0.921 * cos(k * 0.783), 2.832, 0.864 * sin(k * 0.783), 0.592, 0.452, 0.696)
  fruit(g, 0, 3.223, 0, 1.056, ruby)
  return (p, t) => puff(p, t, -0.327, 3.282, -0.764, 0.516)
}

export function face(g, x, y, z, k, night = false) {
  const tone = night ? ink : bone
  g.drum(brass, x, y, z, k, 0.291 * k, k, H)
  g.drum(tone, x, y, z + 0.118 * k, 0.908 * k, 0.096 * k, 0.908 * k, H)
  g.ring(gold, x, y, z + 0.153 * k, k, k, k)
  for (let j = 0; j < 12; j++) {
    const a = (TAU * j) / 12
    g.block(
      night ? creamGold : tea,
      x + sin(a) * 0.367 * k,
      y + cos(a) * 0.367 * k,
      z + 0.176 * k,
      0.048 * k,
      (j % 3 ? 0.061 : 0.106) * k,
      0.065 * k,
      0,
      0,
      -a,
    )
  }
  return (p, t) => {
    for (let i = 0; i < 2; i++) {
      const a = i ? t * 0.716 : 1.04 + t * 0.063
      const d = (i ? 0.303 : 0.216) * k
      p.rod(
        night ? gold : ink,
        x,
        y,
        z + 0.198 * k,
        x + d * sin(a),
        y + d * cos(a),
        z + 0.198 * k,
        0.063 * k,
      )
    }
    p.ball(red, x, y, z + 0.246 * k, 0.133 * k)
  }
}
const creamGold = 0xffdb8e
function clockwork(g, c) {
  if (c === 0) {
    g.soft(jade, 0, 1.56, 0, 2.526, 3.01, 1.622)
    g.soft(0x196761, 0, 0.131, 0, 2.865, 0.342, 1.897)
    for (const s of [-1, 1]) {
      g.block(red, s * 0.762, 3.363, 0, 2.09, 0.348, 2.327, 0, 0, -s * 0.55)
      g.rod(brass, s * 1.025, 0.214, 0.817, s * 1.025, 2.726, 0.817, 0.149)
    }
    g.drum(brass, 0, 3.325, 0, 1.184, 1.572, 1.184, H)
    g.drum(0x522e3a, 0, 3.32, 0.865, 0.677, 0.174, 0.677, H)
    g.ball(gold, 0, 3.275, 1.024, 0.428)
    g.pen('peak', red, 0, 3.244, 1.262, 0.232, 0.389, 0.24, H)
    const hands = face(g, 0, 2.024, 0.914, 1.969)
    return (p, t) => {
      hands(p, t)
      const x = 0.539 * sin(t * 2.7),
        y = 0.383 + x * x * 0.426
      p.rod(brass, 0, 1.193, 1.045, x, y, 1.068, 0.103)
      p.ball(gold, x, y, 1.09, 0.483, 0.483, 0.271)
    }
  }
  if (c === 1) {
    g.drum(jade, 0, 0.195, 0, 3.342, 0.297, 2.918)
    for (let j = 0; j < 4; j++) {
      const x = 0.149 * cos(j * 2.51)
      g.drum(j % 2 ? 0xe89331 : 0xf39a33, x, 0.523 + j * 0.409, 0, 2.798, 0.419, 2.297)
      g.drum(j === 3 ? 0xffbe40 : shell, x, 0.698 + j * 0.409, 0, 2.788, 0.126, 2.336)
      g.ball(0xbc5f25, x + 0.86, 0.616 + j * 0.409, 0.917, 0.474, 0.487, 0.336)
    }
    g.soft(gold, 0, 2.124, 0.71, 1.142, 0.268, 0.819, 0, 0.61)
    g.push(0.023, 2.099, -0.373, -0.314, 0, 0.164)
    for (const x of [-1, 1]) g.ball(red, x * 0.814, 1.741, 0, 1.016, 0.583, 0.721, 0, 0, -x * 0.763)
    const hands = face(g, 0, 1, 0.0, 2.197)
    g.pop()
    return (p, t) => {
      p.push(0.023, 2.099, -0.373, -0.314, 0, 0.164)
      hands(p, t)
      p.pop()
    }
  }
  if (c === 2) {
    g.skirt(blue, 0, 0.364, 0, 2.717, 0.712, 1.523)
    g.drum(brass, 0, 0.716, 0, 2.049, 0.276, 1.44)
    g.rod(tea, 0, 0.61, 0, 0, 3.583, 0, 0.398)
    g.ring(gold, 0, 3.626, 0, 0.86, 0.852, 1.471)
    g.drum(gold, 0, 2.965, 0.337, 0.965, 0.528, 0.964, H)
    g.drum(ink, 0, 2.965, 0.617, 0.627, 0.111, 0.627, H)
    return (p, t) => {
      const a = 0.328 * sin(t * 1.527)
      p.block(brass, 0, 2.995, 0.081, 3.746, 0.185, 0.245, 0, 0, a)
      for (const s of [-1, 1]) {
        const x = s * 1.503 * cos(a),
          y = 2.995 + s * 1.503 * sin(a)
        for (const z of [-1, 1]) p.rod(tea, x, y, 0.12, x, y - 1.446, z * 0.586, 0.063)
        p.skirt(0xe38b23, x, y - 1.482, 0.0, 1.456, 0.41, 1.368, Math.PI)
        fruit(p, x, y - 1.064, 0, 0.946, s === 1 ? red : green)
      }
    }
  }
  g.soft(ink, 0, 0.424, 0, 3.148, 0.843, 2.217)
  for (const s of [-1, 1]) {
    g.drum(0x494481, s * 1.15, 1.982, 0, 0.62, 3.198, 0.61)
    for (const y of [0.849, 3.196]) g.drum(gold, s * 1.15, y, 0, 0.883, 0.293, 0.856)
    g.cone(jade, s * 1.15, 3.86, 0, 1.113, 1.419, 1.066)
  }
  g.block(brass, 0, 3.275, 0, 2.271, 0.256, 0.43)
  for (let j = 0; j < 5; j++)
    g.light('star', creamGold, -1.208 + j * 0.61, 0.462, 1.142, 0.323, 0.32, 0.022)
  return (p, t) => {
    p.push(0, 3.231, 0.0, 0, 0, 0.548 * sin(t * 2.28))
    p.ball(gold, 0, -0.726, 0, 1.293, 1.074, 1.277)
    p.skirt(0xe98423, 0, -1.115, 0, 1.769, 1.23, 1.781)
    p.drum(gold, 0, -1.678, 0.0, 2.095, 0.24, 2.018)
    p.ball(creamGold, 0, -1.882, 0, 0.616)
    p.pop()
    p.light('crescent', gold, 0, 3.898, 0.0, 1.244, 1.304, 0.185, -0.352, 0, 0.463)
  }
}

function cloud(g, x, y, z, w = 1) {
  g.push(x, y, z, 0, 0, 0, w)
  g.ball(0xaccdea, 0, 0, 0, 2.775, 0.875, 1.41)
  g.ball(bone, -0.667, 0.28, 0.128, 1.431, 1.126, 1.171)
  g.ball(0xe1faff, 0.073, 0.629, -0.024, 1.381, 1.525, 1.368)
  g.ball(bone, 0.855, 0.264, 0.058, 1.218, 1.073, 1.171)
  g.pop()
}
function weather(g, c) {
  cloud(g, -0.468, 0.318, -0.23, 0.99)
  cloud(g, 0.937, 0.091, 0.406, 0.783)
  if (c === 0) {
    return (p, t) => {
      p.push(0.101, 1.008 + 0.159 * sin(t * 1.463), 0, 0, 0.08 * sin(t), 0.037 * cos(t))
      p.skirt(brass, 0, 0.186, 0.0, 0.929, 0.651, 0.873, Math.PI)
      p.drum(gold, 0, 0.454, 0, 1.037, 0.134, 0.96)
      for (const s of [-1, 1]) p.rod(tea, s * 0.402, 0.371, 0.21, s * 0.768, 1.442, 0.366, 0.069)
      p.ball(red, 0, 2.255, 0, 2.64, 2.986, 2.597)
      for (let j = 0; j < 10; j++) {
        const a = (TAU * j) / 10
        p.ball(
          j % 2 ? 0xff4930 : shell,
          0.642 * cos(a),
          2.345,
          0.635 * sin(a),
          1.58,
          2.995,
          1.071,
          0,
          -a,
        )
      }
      p.drum(gold, 0, 1.073, 0, 1.635, 0.244, 1.572)
      p.ball(gold, 0, 3.835, 0, 0.557, 0.297, 0.543)
      p.pop()
    }
  }
  if (c === 1) {
    cloud(g, 0.834, 3.381, -0.487, 0.73)
    g.push(-0.816, 0.39, 0.933, -0.4, 0, -0.447)
    for (const s of [-1, 1]) g.rod(shade, s * 0.654, 0, 0, s * 0.654, 4.124, 0, 0.174)
    for (let k = 0; k < 8; k++) g.block(gold, 0, 0.29 + 0.483 * k, 0, 1.58, 0.146, 0.263)
    g.pop()
    return (p, t) => {
      for (let j = 0; j < 3; j++) {
        const y = (t * 0.912 + j * 1.17) % 3.51
        p.light(
          'star',
          gold,
          -0.917 + 0.423 * y,
          y + 0.294,
          0.985 - 0.347 * y,
          0.453,
          0.453,
          0.176,
          -0.34,
          t * 1.917,
          0,
        )
      }
    }
  }
  if (c === 2) {
    g.skirt(shell, 0, 1.792, 0, 1.867, 2.689, 1.762)
    g.cone(blue, 0, 3.387, 0, 1.991, 1.811, 2.046)
    for (const a of [-0.38, 0.38]) g.block(ink, a, 1.423, 0.792, 0.361, 0.687, 0.12)
    return (p, t) => {
      for (let j = 0; j < 4; j++) {
        const a = t * 1.416 + j * H
        p.push(0, 2.574, 1, 0, 0, a)
        p.block(shade, 0, 0.984, 0, 0.143, 1.878, 0.132)
        p.block(j % 2 ? shell : 0xa8e5fb, 0.227, 1.242, 0, 0.58, 1.398, 0.081, 0, 0.341)
        p.block(blue, 0.227, 1.835, 0, 0.592, 0.197, 0.133, 0, 0.341)
        p.pop()
      }
      p.ball(gold, 0, 2.574, 1.157, 0.619)
    }
  }
  g.cone(0x526394, 0.021, 1.227, 0, 2.441, 3.866, 1.721)
  g.cone(0xa6e9ff, 0.021, 2.752, 0, 1.024, 2.672, 0.791)
  g.ring(gold, 0, 3.683, 0, 1.124, 1.672, 1.586)
  g.ring(0xff7432, 0.0, 3.691, 0, 3.196, 1.952, 0.695, 1.011, 0.568, 0.627)
  return (p, t) => {
    for (let j = 0; j < 4; j++) {
      const a = t * 1.399 + j * 1.571
      p.light(
        'star',
        j % 2 ? gold : bone,
        1.492 * cos(a),
        3.7 + 0.66 * sin(a),
        sin(a),
        0.516,
        0.542,
        0.171,
        -0.468,
        0,
        a,
      )
    }
  }
}

function berry(g, x, y, z, d) {
  g.push(x, y, z, 0, 0, 0, d)
  g.skirt(0xe22232, 0, -0.137, 0, 1.057, 0.769, 1.053, Math.PI)
  g.ball(red, 0, 0.072, 0, 1.121, 0.876, 1.121)
  g.ball(0xef2332, 0, -0.371, 0, 0.773, 0.635, 0.773)
  for (let j = 0; j < 11; j++) {
    const a = 2.218 * j
    const l = 0.541 - (j % 3) * 0.035
    g.dot(gold, l * cos(a), 0.228 - 0.258 * (j % 3), l * sin(a), 0.094, 0.157, 0.096)
  }
  for (let j = 0; j < 6; j++) {
    const a = (j * TAU) / 6
    g.dot(
      j % 2 ? green : jade,
      0.286 * cos(a),
      0.493,
      0.286 * sin(a),
      0.736,
      0.268,
      0.393,
      0,
      -a,
      0.169,
    )
  }
  g.pop()
}

function conservatory(g, c) {
  if (c === 0) {
    g.push(0, 1.934, 0, -0.376, 0, -0.284)
    berry(g, 0, 0, 0, 2.797)
    g.rod(pine, 0, 1.354, 0, 0.031, 2.128, 0, 0.269)
    g.ball(green, 0.57, 1.972, 0.02, 1.327, 0.51, 0.972, 0, 0, 0.484)
    g.pop()
    blossom(g, -1.293, 0.692, 0.719, 0.837)
    blossom(g, 1.155, 0.473, 0.757, 0.632)
    return (p, t) => blossom(p, -0.802, 3.424, -0.131, 0.756 + sin(t * 2.15) * 0.084)
  }
  if (c === 1) {
    for (const x of [-1.439, 1.439]) {
      g.rod(brass, x, 0.0, 0, x, 3.649, 0, 0.247)
      g.rod(gold, x, 3.443, 0.0, 0, 4.334, 0.0, 0.196)
      for (let j = 0; j < 5; j++)
        g.dot(
          j % 2 ? pine : green,
          x + 0.211 * sin(j * 1.452),
          0.368 + 0.763 * j,
          0.129,
          0.582,
          0.716,
          0.387,
        )
    }
    g.block(shade, 0, 3.517, 0, 3.744, 0.257, 0.41)
    g.ball(jade, 0, 3.591, 0, 3.793, 0.381, 1.061)
    for (let j = -1; j < 2; j++) blossom(g, j * 1.288, 3.658, 0.417, 0.609, j ? 0xff9696 : shell)
    return (p, t) => {
      for (let k = -1; k <= 1; k++) {
        p.push(k * 0.907, 3.358, 0, 0, 0, 0.117 * sin(t * 1.84 + k))
        const h = k === 0 ? 2.611 : 1.592
        p.rod(pine, 0, 0, 0, 0, -h, 0, 0.073)
        berry(p, 0, -h, 0, k === 0 ? 1.189 : 0.983)
        p.pop()
      }
    }
  }
  if (c === 2) {
    for (let j = 0; j < 8; j++) {
      const a = (j * TAU) / 8
      const h = 1.61 + 1.159 * cos(a * 3.1)
      g.push(1.195 * cos(a), 0.13, 0.895 * sin(a), 0.285 * sin(a), 0, -0.314 * cos(a))
      g.pen('bar', j % 2 ? blue : 0x84e7ee, 0, 0.417 * h, 0, 0.759, 0.845 * h, 0.651)
      g.cone(j % 2 ? 0x4caade : bone, 0, 1.025 * h, 0, 0.771, 0.61 * h, 0.651)
      g.pop()
    }
    g.ball(0xc3eeff, 0, 1.091, 0, 2.146, 1.96, 2.131)
    g.skirt(0x4788c5, 0, 1.832, 0, 1.497, 1.407, 1.52)
    g.ring(shell, 0, 3.118, 0, 2.237, 2.107, 1.151, -0.241)
    return (p, t) => {
      p.push(0.031, 3.141, 0.089, -0.39, t, 0)
      berry(p, 0, 0, 0, 1.177)
      p.pop()
      p.light('glint', bone, -0.972, 3.373, 0.573, 0.53, 0.974, 0.092, -0.44, 0, t)
    }
  }
  for (let k = 0; k < 6; k++) {
    const y = 0.235 + k * 0.397
    g.push(0, y, 0, 0, k * 0.46, 0, 1 - k * 0.09)
    for (let i = 0; i < 4; i++) {
      g.push(0, 0, 0, 0, i * H)
      g.block(i % 2 ? pine : jade, 0.214, 0, 1.083, 2.452, 0.543, 0.541)
      g.cone(0xff9998, 0.49, 0.446, 1.081, 0.341, 0.864, 0.344, 0, 0, -0.389)
      g.pop()
    }
    g.pop()
  }
  berry(g, 0, 3.089, 0, 1.604)
  return (p, t) => {
    const a = t * 0.98
    for (let j = 0; j < 3; j++)
      blossom(
        p,
        1.026 * cos(a + j * 2.094),
        2.811 + 0.117 * sin(t + j),
        0.984 * sin(a + j * 2.094),
        0.414,
      )
  }
}

export const fairgrounds = [market, kitchen, clockwork, weather, conservatory]
