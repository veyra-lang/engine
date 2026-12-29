// The last five stops feature working harbour lights, candy railways,
// pearl divers, folded paper and an observatory.
import { TAU } from './kit.mjs'
import { blossom, face, lamp, puff } from './archipelago-fair.mjs'
const H = Math.PI / 2
const { sin, cos } = Math
const gold = 0xffbd36,
  brass = 0xcb6827,
  shell = 0xfff0cc,
  bone = 0xfff9ec
const red = 0xec3926,
  ruby = 0xbd1d32,
  shade = 0x822e27,
  tea = 0x56303a
const jade = 0x17987e,
  ink = 0x173455,
  blue = 0x237cc2,
  cyan = 0x5deddd
const peach = 0xff9385,
  coral = 0xf95556,
  night = 0x332454,
  violet = 0x7955bf

function schooner(g, col, trim) {
  g.skirt(tea, 0, 0.667, 0, 3.717, 0.839, 1.763, Math.PI)
  g.drum(trim, 0, 1.037, 0, 3.742, 0.23, 1.834)
  g.drum(0x9e442d, 0, 1.138, 0, 3.466, 0.119, 1.555)
  for (const s of [-1, 0, 1]) g.ball(gold, s * 0.786, 0.69, 0.748, 0.25)
  g.rod(tea, -0.223, 0.661, 0, -0.223, 4.111, 0, 0.182)
  g.pen('sail', col, 0.656, 2.489, 0.022, 1.745, 2.433, 0.18, -0.086)
  g.pen('sail', shell, -1.067, 2.122, 0.088, 1.373, 1.632, 0.14, 0.133, Math.PI)
  g.pen('flag', trim, -0.186, 3.973, 0, 1.217, 0.655, 0.177)
  g.pen('star', gold, 0.276, 2.067, 0.229, 0.695, 0.695, 0.178, -0.29)
}
function pier(g, c) {
  if (c === 0) {
    g.skirt(bone, 0, 1.467, 0, 2.498, 2.966, 2.442)
    for (const [y, d] of [
      [0.498, 2.424],
      [1.734, 1.99],
      [2.811, 1.658],
    ]) {
      g.drum(red, 0, y, 0, d + 0.066, 0.453, d + 0.015)
    }
    g.drum(ink, 0, 2.989, 0, 2.23, 0.226, 2.239)
    g.light('drum', 0xffe267, 0, 3.51, 0, 1.24, 0.941, 1.201)
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6
      g.rod(ink, 0.633 * cos(a), 3, 0.633 * sin(a), 0.633 * cos(a), 3.993, 0.633 * sin(a), 0.083)
    }
    g.cone(red, 0, 4.122, 0, 1.99, 0.693, 1.941)
    g.ball(gold, 0, 4.52, 0, 0.245)
    g.soft(ink, 0, 0.496, 1.185, 0.637, 1.076, 0.233)
    g.ball(gold, 0.167, 0.416, 1.307, 0.104)
    for (const x of [-0.472, 0.5]) g.drum(ink, x, 2.334, 0.749, 0.374, 0.168, 0.423, H, -x * 0.736)
    g.ring(gold, -1.061, 0.511, 0.807, 1.023, 1.013, 1.844, -0.362, 0.416)
    return (p, t) => {
      const a = t * 1.72
      p.light(
        'glint',
        bone,
        0.701 * cos(a),
        3.519,
        0.741 * sin(a),
        1.187,
        0.884,
        0.104,
        -0.46,
        0,
        0.17 * sin(a),
      )
      p.light('star', 0xffed86, 1.452 * cos(a), 3.519, 1.331 * sin(a), 0.276, 0.276, 0.077)
    }
  }
  if (c === 1) {
    for (let i = 0; i < 2; i++) {
      const x = i ? 0.728 : -0.826
      const h = i ? 1.961 : 0.934
      for (const s of [-1, 1])
        g.rod(tea, x + 0.575 * s, -0.113, 0.086, x + 0.575 * s, h, 0.086, 0.221)
      g.soft(i ? jade : coral, x, h + 0.521, 0, 1.383, 1.35, 1.443)
      g.block(tea, x, h + 0.449, 0.703, 0.926, 0.848, 0.158)
      g.light('box', gold, x, h + 0.497, 0.781, 0.756, 0.654, 0.116)
      g.block(brass, x, h + 0.497, 0.887, 0.075, 0.746, 0.158)
      for (const s of [-1, 1])
        g.block(i ? red : blue, x + 0.421 * s, h + 1.36, 0, 1.178, 0.23, 2.024, 0, 0, -0.626 * s)
    }
    g.block(tea, 0.195, 0.691, 0.636, 3.683, 0.258, 0.697)
    lamp(g, 1.547, 1.531, 0.777, 0.733)
    return (p, t) => {
      const a = t * 1.542
      p.ring(gold, -0.691, 0.973, 1.072, 2.036, 2.057, 2.298)
      p.ball(brass, -0.691, 0.973, 1.083, 0.533)
      for (let j = 0; j < 4; j++)
        p.block(0x954421, -0.691, 0.973, 1.07, 0.212, 2.376, 0.318, 0, 0, a + j * 0.7854)
    }
  }
  if (c === 2) {
    g.block(brass, -1.215, 0.443, 0.886, 0.862, 0.76, 0.638)
    g.block(gold, -1.215, 0.452, 0.891, 0.909, 0.126, 0.689)
    g.ball(cyan, -1.178, 0.877, 0.871, 0.513)
    return (p, t) => {
      p.push(0.217, 0.034 + 0.078 * sin(t * 1.95), -0.293, 0, 0.061 * cos(t), 0.086 * sin(t * 1.73))
      schooner(p, jade, red)
      p.pop()
    }
  }
  g.push(0, 0.1, -0.632, 0.264, -0.41, 0.481, 0.884)
  schooner(g, night, gold)
  g.pop()
  g.ball(0x5a38a3, 0.376, 1.096, 0.372, 2.112, 2.142, 1.817)
  for (let i = 0; i < 2; i++) {
    const x = i ? 0.889 : -0.093
    g.ball(shell, x, 1.457, 1.064, 0.745, 0.774, 0.594)
    g.ball(ink, x - 0.063, 1.479, 1.331, 0.418, 0.477, 0.252)
  }
  return (p, t) => {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const a = i / 8
        const x = s * (0.863 + 1.024 * sin(a * 2.15) + 0.231 * sin(t * 1.69 + a * 4.716))
        p.ball(i % 2 ? 0xa64dc1 : 0x8c44b8, x, 0.346 + 2.041 * a, 0.807 - 0.5 * a, 0.716 - 0.31 * a)
        if (i % 2 === 0) p.dot(peach, x, 0.34 + 2.036 * a, 1.09 - 0.626 * a, 0.215)
      }
    }
  }
}

function lollipop(g, x, y, z, c) {
  g.rod(shell, x, 0, z, x, y, z, 0.169)
  g.drum(c, x, y, z, 1.089, 0.347, 1.066, H)
  g.ring(bone, x, y, z + 0.167, 0.914, 0.896, 0.942)
  g.ball(bone, x, y, z + 0.184, 0.341)
}
function locomotive(g, col) {
  g.block(tea, 0, 0.559, 0, 3.693, 0.405, 1.674)
  for (const x of [-1.23, -0.261, 0.991]) {
    g.drum(ink, x, 0.451, 0, 0.87, 1.861, 0.861, H)
    g.drum(red, x, 0.456, 0.926, 0.69, 0.123, 0.695, H)
    g.drum(gold, x, 0.456, 1.007, 0.251, 0.155, 0.252, H)
  }
  g.drum(col, -0.568, 1.365, 0, 1.381, 2.105, 1.357, 0, 0, H)
  for (const x of [-1.61, -0.458]) g.drum(gold, x, 1.365, 0, 1.478, 0.197, 1.457, 0, 0, H)
  g.soft(red, 1.001, 1.658, 0, 1.412, 2.194, 1.477)
  g.block(ink, 1.021, 1.939, 0.719, 1.164, 1.232, 0.119)
  g.light('box', 0xffdd85, 1.031, 1.958, 0.803, 0.94, 0.933, 0.099)
  g.block(red, 1.021, 1.936, 0.913, 0.096, 0.993, 0.112)
  g.soft(ink, 1.004, 2.818, 0, 1.941, 0.328, 1.915)
  g.drum(tea, -1.012, 2.316, 0, 0.491, 1.044, 0.548)
  g.skirt(gold, -1.009, 2.815, 0, 0.799, 0.426, 0.791, Math.PI)
  g.drum(brass, -1.754, 1.357, 0.0, 0.866, 0.292, 0.877, 0, 0, H)
  g.light('bud', 0xffe49c, -1.934, 1.444, 0, 0.433)
}
function sweets(g, c) {
  if (c === 0) {
    g.push(0.009, 0.051, 0.0, 0, 0.327)
    locomotive(g, jade)
    g.pop()
    lollipop(g, 1.052, 3.114, -0.796, peach)
    return (p, t) => puff(p, t, -1.012, 3.006, 0.277, 0.872)
  }
  if (c === 1) {
    const tones = [coral, bone]
    const radius = 1.697
    for (let j = 0; j < 26; j++) {
      const a = (j * TAU) / 26
      g.block(
        tones[j % 2],
        radius * sin(a),
        2.024 + radius * cos(a),
        0,
        0.473,
        0.492,
        0.562,
        0,
        0,
        -a,
      )
    }
    g.ring(gold, 0, 2.024, 0.245, 3.257, 3.257, 0.936)
    lollipop(g, -1.356, 1.45, 0.621, jade)
    lollipop(g, 1.279, 1.076, 0.744, violet)
    return (p, t) => {
      const a = t * 1.835
      p.push(1.696 * sin(a), 2.024 + 1.696 * cos(a), 0.524, 0, 0, -a)
      p.soft(red, 0, 0, 0, 1.254, 0.828, 0.626)
      p.block(shell, 0.0, 0.089, 0.294, 1.249, 0.191, 0.121)
      for (const x of [-0.332, 0.332]) p.drum(ink, x, -0.348, 0.31, 0.428, 0.216, 0.446, H)
      p.pop()
    }
  }
  if (c === 2) {
    for (const z of [-0.55, 0.55]) g.rod(tea, -1.842, 0.519, z, 1.774, 2.337, z, 0.234)
    for (let k = 0; k < 6; k++)
      g.block(gold, -1.611 + k * 0.62, 0.543 + 0.312 * k, 0, 0.339, 0.183, 1.995, 0, 0, 0.458)
    g.skirt(ink, 1.413, 0.954, 0, 0.586, 1.971, 0.668)
    lollipop(g, -1.327, 2.247, -0.886, coral)
    return (p, t) => {
      const f = 0.696 * sin(t * 1.82)
      p.push(0.031 + f, 1.582 + f * 0.503, 0, 0, 0, 0.469)
      p.skirt(0xe93f30, 0, 0.935, 0.0, 2.256, 1.124, 1.897, Math.PI)
      p.block(gold, 0, 1.473, 0, 2.445, 0.171, 1.693)
      for (const x of [-0.643, 0.643]) {
        p.drum(ink, x, 0.269, 0, 0.769, 1.743, 0.762, H)
        p.drum(shell, x, 0.264, 0.871, 0.496, 0.104, 0.489, H)
        p.ball(x < 0 ? peach : cyan, x * 0.814, 1.647, 0, 0.919)
      }
      p.pen('star', shell, 0, 0.986, 0.939, 0.695, 0.696, 0.22, -0.284, 0, t)
      p.pop()
    }
  }
  g.soft(0x43357f, 0, 1.611, -0.331, 3.533, 3.043, 1.692)
  g.drum(ink, 0, 1.393, 0.534, 2.956, 0.478, 2.995, H)
  g.ring(gold, 0, 1.474, 0.631, 3.176, 3.201, 1.654)
  const hands = face(g, 0, 3.299, 0.181, 1.693, true)
  for (const s of [-1, 1]) lamp(g, 1.587 * s, 2.725, 0.899, 0.654)
  g.push(-0.073, -0.097, 0.989, 0, 1.201, 0, 0.668)
  locomotive(g, blue)
  g.pop()
  return (p, t) => {
    hands(p, t)
    p.light('glint', bone, -0.583, 1.096, 2.364, 1.073 + 0.182 * sin(t * 4.036), 1.14, 0.28, -0.48)
  }
}

function anemone(g, x, y, z, k, col) {
  g.push(x, y, z, 0, 0, 0, k)
  for (const s of [-1, 1]) {
    g.rod(col, 0, 0.224, 0, 0.381 * s, 0.712, 0.0, 0.203)
    g.rod(col, 0.381 * s, 0.712, 0, 0.428 * s, 1.154, 0, 0.216)
    g.dot(col, 0.428 * s, 1.154, 0, 0.241)
  }
  g.rod(col, 0, 0, 0, 0, 1.511, 0, 0.271)
  g.dot(peach, 0, 1.511, 0, 0.342)
  g.pop()
}
function reef(g, c) {
  for (const s of [-1, 1])
    anemone(g, 1.404 * s, 0, 0.567, s < 0 ? 0.792 : 1.034, s > 0 ? coral : violet)
  if (c === 0) {
    g.push(0, 0.333, -0.165, 0.213)
    for (let j = -4; j <= 4; j++) {
      const a = j * 0.245
      const d = 1 - 0.047 * Math.abs(j)
      g.ball(
        j % 2 ? peach : coral,
        1.927 * d * sin(a),
        1.977 * d * cos(a),
        0,
        1.067,
        3.575 * d,
        0.646,
        -0.039,
        0,
        -a,
      )
      g.rod(shell, 0, 0.276, 0, 3.401 * d * sin(a), 3.431 * d * cos(a), 0.292, 0.116)
    }
    g.pop()
    g.ball(coral, 0, 0.227, 0.162, 3.693, 0.845, 2.284)
    g.ball(peach, 0, 0.516, 0.13, 3.692, 0.641, 2.323)
    return (p, t) => {
      const y = 1.617 + 0.136 * cos(t * 1.976)
      p.ball(0xd0ffff, 0, y, 0.697, 1.957)
      p.light(
        'glint',
        bone,
        -0.492,
        y + 0.629,
        1.419,
        0.624,
        0.884,
        0.164,
        -0.557,
        0,
        0.12 * sin(t),
      )
    }
  }
  if (c === 1) {
    g.skirt(0xb46721, 0, 0.563, 0, 3.449, 1.064, 2.741)
    g.ball(0xd17a2a, 0, 2.137, 0, 2.899, 3.127, 2.492)
    g.drum(gold, 0, 3.593, 0, 1.041, 0.394, 1.125)
    for (const s of [-1, 1]) g.drum(shade, s * 1.406, 2.044, 0, 1.357, 0.561, 1.267, 0, 0, H)
    g.drum(gold, 0, 2.24, 1.046, 2.292, 0.447, 2.358, H)
    g.drum(ink, 0, 2.237, 1.252, 1.847, 0.321, 1.91, H)
    g.ball(0x169da3, 0, 2.279, 1.385, 1.648, 1.667, 0.478)
    for (let j = 0; j < 8; j++) {
      const a = (j * TAU) / 8
      g.dot(shade, 1.02 * cos(a), 2.24 + 1.049 * sin(a), 1.281, 0.172)
    }
    g.ball(bone, -0.308, 2.678, 1.591, 0.614, 0.294, 0.13, -0.451, 0.212, 0.392)
    return (p, t) => {
      for (let j = 0; j < 4; j++) {
        const f = (t * 0.383 + j * 0.25) % 1
        p.light(
          'hoop',
          0xbcffff,
          1.432 + 0.285 * sin(f * 8),
          2.375 + f * 2.35,
          0.2,
          0.214 + 0.36 * f,
          0.214 + 0.36 * f,
          0.386,
          -0.504,
        )
      }
    }
  }
  if (c === 2) {
    for (let j = 0; j < 14; j++) {
      const a = j * 0.353
      const r = 1.708 - j * 0.051
      const x = -r * sin(a),
        y = 1.756 - r * cos(a)
      g.ball(j < 7 ? 0x137cb8 : 0x42d7d6, x, y, 0, 1.077, 1.116, 2.372)
      if (j >= 6) g.ball(j % 2 ? bone : 0xacebf0, x + 0.076, y + 0.364, 0.262, 0.832, 0.796, 2.14)
      g.ball(j % 2 ? cyan : blue, x, y, 1.062, 0.573, 0.66, 0.387)
    }
    return (p, t) => {
      const a = t * 2.431
      p.push(0.406 + 0.933 * sin(a), 2.187 + 1.258 * cos(a), 0.798, 0, 0, -a)
      p.ball(0xff8238, 0, 0, 0, 1.556, 0.857, 0.829)
      p.ball(tea, 0.418, 0.087, 0.316, 0.14)
      p.pen('sail', gold, -0.847, 0, 0, 0.716, 0.702, 0.247, 0, 0, -0.806)
      p.pop()
    }
  }
  g.drum(0x4c468a, 0, 1.97, 0, 3.53, 1.854, 3.533, H)
  g.drum(jade, 0, 1.962, 0.891, 3.227, 0.466, 3.243, H)
  g.ring(gold, 0, 1.967, 1.014, 3.573, 3.548, 2.108)
  for (let j = 0; j < 8; j++) {
    const a = (TAU * j) / 8
    g.drum(ink, 1.334 * cos(a), 1.969 + 1.334 * sin(a), 1.127, 0.37, 0.325, 0.378, H)
    g.light('bud', cyan, 1.334 * cos(a), 1.969 + 1.334 * sin(a), 1.307, 0.188)
  }
  g.drum(ink, 0, 1.974, 1.2, 2.152, 0.379, 2.173, H)
  g.ball(cyan, 0, 1.984, 1.356, 1.647, 1.713, 0.969)
  return (p, t) => {
    p.light('star', bone, 0, 1.966, 1.872, 1.079, 1.061, 0.144, 0, 0, t * 0.84)
    p.light('glint', bone, 0.417 * sin(t * 2), 2.481, 1.903, 0.731, 0.679, 0.097, -0.431)
  }
}

function festival(g, c) {
  if (c === 0) {
    for (let i = 0; i < 2; i++) {
      const d = 1 - 0.228 * i
      g.push(0, 0.202 + i * 1.796, 0, 0, 0, 0, d)
      for (const x of [-1, 1]) {
        for (const z of [-0.618, 0.618]) g.rod(red, x, -0.179, z, x, 1.441, z, 0.244)
        lamp(g, x * 1.4, 0.849, 0.639, 0.557)
      }
      g.block(red, 0, 1.383, 0, 3.257, 0.254, 1.958)
      for (const s of [-1, 1]) {
        g.block(jade, 0, 1.783, 0.584 * s, 3.577, 0.257, 1.533, 0.435 * s)
        g.block(ink, 0, 1.517, 1.216 * s, 3.881, 0.122, 0.267)
        g.block(ink, 1.877 * s, 1.664, 0, 0.369, 0.256, 2.489, 0, 0, 0.52 * s)
      }
      g.block(gold, 0, 2.113, 0, 3.648, 0.19, 0.261)
      g.pop()
    }
    g.drum(brass, 0, 0.037, 0, 3.401, 0.326, 2.414)
    return (p, t) => {
      p.push(0, 1.417, 0.181, 0, 0, 0.175 * sin(t * 2.236))
      lamp(p, 0, -0.483, 0, 0.846)
      p.pop()
    }
  }
  if (c === 1) {
    g.skirt(ink, 0, 0.495, 0, 2.534, 0.859, 1.788)
    g.soft(gold, 0, 0.883, 0, 2.798, 0.222, 1.487)
    for (const s of [-1, 1]) blossom(g, s * 0.887, 0.571, 0.772, 0.794, coral)
    return (p, t) => {
      const factor = 0.832 + 0.126 * sin(t * 1.536)
      p.push(0, 0.934, 0, -0.273)
      for (let j = -5; j <= 5; j++) {
        p.push(0, 0, 0, 0, 0, j * 0.199 * factor)
        p.block(j % 2 ? red : peach, 0, 1.854, 0, 0.542, 1.936, 0.124, 0, j % 2 ? 0.331 : -0.331)
        p.block(gold, 0, 2.756, 0, 0.588, 0.152, 0.213)
        p.rod(tea, 0, 0, 0.166, 0, 1.446, 0.166, 0.11)
        p.pop()
      }
      p.ball(gold, 0, 0.18, 0.219, 0.51)
      p.pop()
    }
  }
  if (c === 2) {
    g.rod(shade, -1.074, 0, 0, -1.074, 3.837, 0, 0.154)
    g.ball(gold, -1.074, 3.937, 0.0, 0.424)
    g.rod(brass, -1.083, 3.69, 0, -0.594, 3.055, 0, 0.083)
    g.rod(brass, -1.083, 2.747, 0, -0.594, 3.055, 0, 0.083)
    for (let j = 0; j < 3; j++)
      blossom(g, j * 0.644 - 0.56, 0.191 + 0.155 * j, 0.271, 0.747, j % 2 ? gold : peach)
    return (p, t) => {
      for (let row = 0; row < 2; row++) {
        const c = row ? blue : red
        const k = row ? 0.756 : 1
        p.push(-0.685, 3.179 - row * 1.344, 0.037, 0, 0, 0.057 + 0.127 * sin(t * 2.291 + row), k)
        p.drum(c, 0.411, 0, 0, 1.129, 0.808, 1.109, 0, 0, H)
        p.ring(shell, 0.023, 0, 0, 1.186, 1.167, 0.827, 0, H)
        p.ball(bone, 0.366, 0.057, 0.502, 0.332)
        p.ball(tea, 0.364, 0.089, 0.656, 0.205)
        for (let j = 0; j < 6; j++) {
          const r = 0.938 - j * 0.096
          const jolt = 0.058 * j * sin(t * 3.411 + j * 0.711)
          p.drum(j % 2 ? c : shell, 0.942 + j * 0.22, jolt, 0, r, 0.361, r, 0, 0, H)
        }
        p.pen('sail', c, 2.344, 0.175 * sin(t * 3.11), 0, 1.007, 0.881, 0.28, 0, 0, 2.349)
        p.pop()
      }
    }
  }
  g.soft(0x5d284c, 0, 0.432, 0, 2.731, 0.804, 2.034)
  for (const s of [-1, 1]) {
    g.rod(brass, s * 1.04, 0.529, 0, s * 0.714, 3.366, 0, 0.192)
    g.rod(gold, s * 1.157, 0.619, -0.264, s * 0.316, 1.728, -0.264, 0.131)
  }
  g.light('bud', 0xffaf39, 0, 2.034, 0, 1.936, 2.389, 1.903)
  g.light('bud', 0xffdf72, 0, 2.062, 0.137, 1.828, 2.199, 1.739)
  g.skirt(night, 0, 3.211, 0, 2.701, 0.599, 2.546)
  g.ring(gold, 0, 3.7, 0, 0.87, 0.914, 1.113, -0.217)
  for (const s of [-1, 1]) blossom(g, s * 0.902, 0.728, 0.898, 0.832, s > 0 ? peach : coral)
  return (p, t) => {
    for (let i = 0; i < 10; i++) {
      const a = i * 2.399 + t * (i % 2 ? 0.726 : -0.476)
      const d = 1.859 + 0.23 * sin(t * 2.142 + i * 1.31)
      const y = 2.546 + 1.267 * cos(t * 1.163 + i * 1.71)
      p.light('bud', 0xffec6b, d * cos(a), y, d * sin(a), 0.156)
      if (i % 3 === 0)
        p.light('glint', shell, d * cos(a), y, 0.087 + d * sin(a), 0.633, 0.661, 0.092, -0.44, 0, a)
    }
  }
}

function stars(g, c) {
  g.drum(ink, 0, 0.242, 0, 3.451, 0.47, 2.876)
  g.drum(gold, 0, 0.52, 0, 3.519, 0.161, 2.943)
  if (c === 0) {
    g.ring(night, 0, 2.139, 0, 3.674, 3.751, 5.483)
    g.ring(gold, 0, 2.138, 0.352, 3.562, 3.685, 1.541)
    g.drum(0x2764a1, 0, 2.144, 0.136, 3.276, 0.144, 3.274, H)
    g.light('crescent', 0xffdb4d, 0, 2.493, 0.541, 2.537, 2.398, 0.361, -0.201, 0.053, 0.492)
    for (let i = 0; i < 3; i++)
      g.block(
        i % 2 ? 0x2d8197 : violet,
        0,
        0.621 + 0.151 * i,
        0.985 - 0.317 * i,
        2.599 - i * 0.399,
        0.255,
        0.561,
      )
    return (p, t) => {
      for (let j = 0; j < 4; j++) {
        const a = t * 0.621 + j * H
        const r = j % 2 ? 0.885 : 1.591
        p.light(
          'star',
          bone,
          r * sin(a),
          2.156 + r * cos(a),
          0.893,
          0.474,
          0.442,
          0.165,
          -0.17,
          0,
          -a,
        )
      }
    }
  }
  if (c === 1) {
    g.skirt(0x5c4984, 0, 0.918, 0, 2.163, 0.826, 2.071)
    g.push(0, 2.414, 0, -0.259, 0, 0.418)
    g.ball(0xeb772d, 0, 0, 0, 2.799)
    for (let k = -1; k <= 1; k++) {
      const d = k === 0 ? 2.846 : 2.726
      g.drum(k === 0 ? 0xffbe5b : 0xfea64a, 0, k * 0.456, 0, d, k === 0 ? 0.493 : 0.23, d)
    }
    g.ring(bone, 0, 0, 0, 4.658, 4.633, 1.703, H)
    g.ring(gold, 0, 0, 0, 3.981, 3.981, 0.962, H)
    g.pop()
    return (p, t) => {
      const a = t * 0.739
      p.push(0, 2.414, 0, -0.259, 0, 0.418)
      p.ball(cyan, 1.882 * cos(a), 0, 1.882 * sin(a), 0.652)
      p.pop()
    }
  }
  if (c === 2) {
    g.rod(brass, 0, 0.463, 0, 0, 2.476, 0, 0.372)
    g.light('bud', 0xff9f22, 0, 2.473, 0, 2.819, 2.792, 0.834)
    g.light('hoop', 0xffda6a, 0, 2.477, 0.275, 2.856, 2.829, 1.657)
    for (let j = 0; j < 14; j++) {
      const a = (j * TAU) / 14
      g.cone(
        j % 2 ? gold : 0xff7731,
        1.601 * cos(a),
        2.479 + 1.601 * sin(a),
        0,
        0.46,
        j % 2 ? 0.667 : 1.135,
        0.454,
        0,
        0,
        a - H,
      )
    }
    return (p, t) => {
      const x = 0.683 * sin(t * 0.762)
      p.ball(night, x, 2.485, 0.675, 2.512, 2.513, 0.657)
      p.light('glint', bone, x - 0.964, 3.26, 1.047, 0.931, 1.035, 0.166, -0.324, 0, t)
    }
  }
  g.drum(0xf39b60, 0, 1.417, 0, 3.09, 1.608, 2.748)
  for (let k = 0; k < 11; k++) {
    const a = (TAU * k) / 11
    g.push(1.517 * sin(a), 1.464, 1.344 * cos(a), 0, a)
    g.soft(ink, 0, 0, 0, 0.623, 1.316, 0.223)
    g.light('box', 0xffcc55, 0, 0.054, 0.107, 0.342, 0.91, 0.162)
    g.pop()
  }
  g.drum(ink, 0, 2.222, 0, 3.536, 0.284, 3.186)
  g.ball(blue, 0, 2.313, 0, 3.259, 3.216, 3.172)
  g.ring(gold, 0, 2.467, 0, 3.541, 3.437, 0.895, H)
  g.light('crescent', gold, -0.601, 4.282, -0.251, 1.574, 1.717, 0.304, -0.368, 0, 0.587)
  return (p, t) => {
    p.push(0, 2.741, 0.121, -0.491 + 0.068 * cos(t), 1.144 + 0.437 * sin(0.73 * t))
    p.drum(ink, 0, 0, 0.491, 1.026, 3.177, 1.039, H)
    for (const s of [-0.853, 0.563, 1.932]) p.drum(gold, 0, 0, s, 1.246, 0.244, 1.238, H)
    p.ball(cyan, 0, 0, 2.147, 0.898, 0.899, 0.388)
    p.light('glint', bone, 0.0, 0.174, 2.326, 0.827, 0.964, 0.144, -0.26, 0, t)
    p.pop()
    for (let j = 0; j < 4; j++) {
      const a = t + j * 1.57
      p.light(
        'star',
        j % 2 ? gold : bone,
        1.749 * cos(a),
        3.431 + 0.747 * sin(a),
        1.191 * sin(a),
        0.586,
        0.556,
        0.142,
        -0.39,
        0,
        a,
      )
    }
  }
}
export const harbour = [pier, sweets, reef, festival, stars]
