// Dawn Regatta. The ten berths echo the route mechanics, including the
// hinged deck and the two red floats that mark the braking lane.
const { cos, sin, PI } = Math
const H = PI / 2
const navy = 0x153753,
  gold = 0xffad29,
  red = 0xe43937,
  jade = 0x05a89d
const cream = 0xfff2d6,
  white = 0xfffdf3,
  sea = 0x26beda,
  wood = 0xb56438

function ensign(g, x, y, h, c, t) {
  g.rod(navy, x, y, 0, x, y + h, 0, 0.088)
  g.ball(gold, x, y + h + 0.021, 0, 0.152)
  g.pen('flag', c, x, y + h - 0.241, 0, 0.812, 0.52, 0.056, 0.12, 0.19 * sin(t * 3.1), -0.146)
}
function float(g, x, y, z, k, c) {
  g.push(x, y, z, 0, 0, 0, k)
  g.ball(navy, 0, 0.219, 0, 1.07, 0.481, 1.06)
  g.skirt(c, 0, 0.571, 0, 0.978, 0.715, 0.978)
  g.skirt(cream, 0, 0.614, 0, 0.852, 0.25, 0.852)
  g.drum(c, 0, 1.033, 0, 0.504, 0.288, 0.504)
  g.ring(gold, 0, 1.282, 0, 0.352, 0.352, 0.6)
  g.pop()
}
function surf(g, x, z, k, t) {
  g.push(x, 0.056, z, 0, -0.209, 0, k)
  g.light('wake', white, -0.066, 0.018, 0.193, 1.86, 0.98, 0.711, H, 0, 0.34 + t * 0.37)
  g.light('wake', 0xa2f9fa, 0, 0, 0, 2.1, 1.553, 0.489, H, 0, 3.8 + t * 0.33)
  g.pop()
}
function hull(g, x, y, z, k, t, spinnaker) {
  g.push(x, y, z, 0.128 * cos(t * 1.14), -0.28, 0.089 * sin(t * 1.68), k)
  g.skirt(red, 0, 0.208, 0, 2.28, 0.462, 1.026, PI)
  g.drum(cream, 0, 0.456, 0, 2.247, 0.167, 0.986)
  g.drum(navy, 0, 0.327, 0, 2.174, 0.139, 0.962)
  g.rod(wood, -0.143, 0.379, 0, -0.143, 2.686, 0, 0.105)
  g.rod(navy, -0.118, 0.672, 0, 0.99, 0.731, 0, 0.079)
  g.pen('sail', white, 0.48, 1.555, 0, 1.115, 1.73, 0.107, 0, 0.15 * sin(t), 0.042)
  g.pen('sail', gold, 0.344, 1.292, 0.081, 0.801, 1.122, 0.038, 0, 0.15 * sin(t), 0.042)
  g.pen('sail', white, 0.26, 1.118, 0.121, 0.633, 0.776, 0.02, 0, 0.15 * sin(t), 0.042)
  if (spinnaker) {
    // Curved overlapping panels of a filled sail.
    for (let i = 0; i < 6; i++) {
      const u = (i + 0.5) / 6,
        r = 0.42 * sin(PI * u)
      g.ball(
        [red, red, cream, red, jade, jade][i],
        -0.506 - r * 0.629,
        0.82 + u * 1.716,
        0.125,
        0.416 + r * 1.32,
        0.586,
        0.32 + r * 0.529,
        0,
        0,
        -0.092 + 0.796 * u,
      )
    }
  } else g.pen('sail', jade, -0.639, 1.27, 0, 0.808, 1.367, 0.117, 0, PI)
  g.pen('flag', red, -0.14, 2.674, 0, 0.608, 0.326, 0.065, 0, 0.33 * cos(t * 2.218))
  g.pop()
}

export function racer(g, t) {
  hull(g, 0, 0.06 + 0.075 * sin(t), 0, 0.856, t, false)
}

function tower(g) {
  g.drum(navy, 0, 0.095, 0, 1.84, 0.216, 1.84)
  for (let i = 0; i < 4; i++) {
    const d = 1.51 - 0.115 * i
    g.drum(i % 2 ? red : cream, 0, 0.51 + i * 0.573, 0, d, 0.61, d)
    if (i === 2) g.ball(navy, 0, 1.65, 0.632, 0.264, 0.441, 0.164)
  }
  g.soft(wood, 0, 0.647, 0.725, 0.45, 0.84, 0.127)
  g.drum(navy, 0, 2.582, 0, 1.622, 0.18, 1.622)
  g.light('drum', 0xffe671, 0, 2.969, 0, 0.881, 0.681, 0.88)
  for (let j = 0; j < 6; j++) {
    const a = (PI * j) / 3
    g.rod(navy, 0.489 * cos(a), 2.6, 0.489 * sin(a), 0.489 * cos(a), 3.284, 0.489 * sin(a), 0.062)
  }
  g.cone(red, 0, 3.543, 0, 1.53, 0.624, 1.53)
  g.dot(gold, 0, 3.89, 0, 0.192)
}

function bell(g, x, y, z, k, t) {
  g.push(x, y, z, 0, 0, 0.284 * sin(t * 1.986), k)
  g.ring(navy, 0, 0, 0, 0.403, 0.366, 0.361)
  g.ball(gold, 0, -0.561, 0, 1.08, 1.308, 1.08)
  g.skirt(0xffbb39, 0, -0.964, 0, 1.494, 0.73, 1.494)
  g.drum(0xe27121, 0, -1.34, 0, 1.464, 0.122, 1.464)
  g.rod(navy, 0, -0.94, 0, 0.181 * cos(t * 1.99), -1.544, 0, 0.081)
  g.ball(navy, 0.206 * cos(t * 1.99), -1.513, 0, 0.318)
  g.pop()
}

function wave(g, x, z, k, colour, t) {
  g.push(x, 0.046, z, 0, -0.13, 0, k)
  for (let j = 0; j < 5; j++) {
    const a = 0.198 + j * 0.45
    const f = j / 4
    g.ball(
      j === 4 ? white : colour,
      0.648 * cos(a) + 0.11 * sin(t + f),
      0.13 + 0.498 * j,
      0,
      1.18 - f * 0.44,
      0.972,
      0.977 - f * 0.37,
      0,
      0,
      a * 0.685,
    )
  }
  for (let i = 0; i < 3; i++)
    g.ball(
      cream,
      -0.678 - i * 0.224,
      1.982 - 0.382 * i + 0.129 * cos(t * 2.551 + i),
      0,
      0.369 - 0.059 * i,
    )
  g.pop()
}

export function regatta(g, i) {
  const water = i !== 4 && i !== 5 && i !== 8 && i !== 9
  if (water) {
    g.drum(jade, 0, 0.043, 0, 3.201, 0.12, 2.383)
    g.drum(sea, 0, 0.108, 0, 2.94, 0.07, 2.224)
    g.shade(0.046, 0.154, 0.05, 2.032, 1.1, 0x145570)
  }
  if (i === 0) {
    float(g, -0.515, 0.16, 0, 1.39, red)
    float(g, 0.702, 0.161, 0.358, 0.72, jade)
    return (p, t) => {
      ensign(p, -0.52, 1.622, 1.365, red, t)
      surf(p, -0.24, 0.32, 0.938, t)
    }
  }
  if (i === 1) {
    g.rod(wood, -1.27, 0, 0.61, -1.27, 0.922, 0.61, 0.173)
    g.ring(cream, -1.27, 0.769, 0.61, 0.36, 0.291, 0.394, H)
    return (p, t) => hull(p, 0, 0.217 + 0.055 * cos(t * 1.5), 0, 1.123, t, true)
  }
  if (i === 2) {
    g.ring(gold, -0.15, 1.521, -0.392, 2.366, 2.366, 1.061)
    return (p, t) => {
      wave(p, -0.634, 0.394, 0.852, 0x369ed0, t)
      wave(p, 0.65, -0.264, 1.09, 0x1979bd, t + 2.18)
    }
  }
  if (i === 3) {
    for (let j = 0; j < 5; j++) {
      const x = j * 0.467 - 1,
        h = 0.873 + ((j * 7) % 5) * 0.394,
        c = j % 2 ? 0xe13262 : 0xfe7148
      g.rod(c, x, 0.128, -0.158, x, h, -0.158, 0.205)
      for (const s of [-1, 1]) {
        g.rod(c, x, 0.51 * h, -0.158, x + s * 0.331, h * 0.78, -0.158, 0.132)
        g.ball(0xffaca2, x + s * 0.331, h * 0.78, -0.158, 0.211)
      }
      g.ball(c, x, h, -0.158, 0.216)
    }
    return (p, t) => {
      for (let j = 0; j < 3; j++) {
        const a = t * 0.98 + j * 2.094
        p.push(1.101 * sin(a), 0.98 + 0.362 * sin(a * 2), 0.818 * cos(a), 0, a)
        p.ball(j === 1 ? gold : cream, 0, 0, 0, 0.661, 0.414, 0.319)
        p.pen('sail', red, -0.341, 0, 0, 0.291, 0.312, 0.126, 0, 0, -0.63)
        p.dot(navy, 0.168, 0.044, 0.116, 0.085)
        p.pop()
      }
    }
  }
  if (i === 4) {
    g.drum(sea, 0, 0.065, 0, 3.26, 0.146, 2.512)
    for (const s of [-1, 1]) {
      g.soft(cream, s * 1.038, 0.806, 0, 0.545, 1.586, 1.501)
      g.cone(red, s * 1.038, 1.947, -0.358, 0.868, 0.81, 0.97)
      g.soft(navy, s * 1.038, 1.19, 0.74, 0.248, 0.456, 0.144)
    }
    return (p, t) => {
      const a = 0.126 + 0.929 * (0.5 + 0.5 * cos(t * 1.083))
      for (const s of [-1, 1]) {
        p.push(s * 1.064, 0.622, 0.366, 0, 0, -s * a)
        p.soft(wood, -s * 0.534, 0.005, 0, 1.132, 0.182, 1.012)
        for (let j = 1; j <= 4; j++)
          p.block(0xffd06a, -s * j * 0.226, 0.093, 0, 0.132, 0.049, 0.946)
        p.pop()
        p.rod(
          navy,
          s * 1.04,
          1.812,
          -0.115,
          s * (1.042 - 0.819 * cos(a)),
          0.719 + 0.815 * sin(a),
          -0.116,
          0.047,
        )
      }
    }
  }
  if (i === 5) {
    tower(g)
    return (p, t) => {
      const a = 2.01 * t
      p.light('bud', white, 0.52 * cos(a), 2.977, 0.52 * sin(a), 0.366)
      p.light('glint', cream, 0.68 * cos(a), 2.977, 0.68 * sin(a), 0.543, 0.694, 0.076, 0, 0, -a)
    }
  }
  if (i === 6) {
    for (let j = 0; j < 3; j++) {
      const k = 0.687 + 0.143 * j
      wave(g, j * 0.815 - 0.792, 0.356 - 0.326 * j, k, j % 2 ? jade : 0x1485b8, 2 * j)
    }
    return (p, t) => {
      for (let j = 0; j < 4; j++) {
        const a = (t * 0.674 + j * 0.25) % 1
        p.dot(white, 1.219 - a * 2.349, 1.422 + 1.412 * sin(a * PI), 0.45, 0.298 - 0.139 * a)
      }
    }
  }
  if (i === 7) {
    for (let j = 0; j < 5; j++)
      g.soft(
        navy,
        -0.981 + 0.485 * j,
        0.378,
        -0.332,
        0.512,
        1.406 - 0.284 * (j % 2),
        0.741,
        0,
        0,
        -0.184,
      )
    return (p, t) => {
      for (const s of [-1, 1]) {
        const a = t * 2 + s
        float(p, s * 0.758, 0.247 + 0.096 * sin(a), 0.409, 1.119, red)
        p.light('bud', gold, s * 0.758, 1.66 + 0.097 * sin(a), 0.409, 0.212)
      }
    }
  }
  if (i === 8) {
    for (const s of [-1, 1]) g.rod(wood, s * 1.252, 0, 0, s * 1.252, 2.488, 0, 0.273)
    g.soft(red, 0, 2.419, 0, 3.024, 0.33, 0.514)
    g.pen('star', gold, 0, 2.758, 0, 0.782, 0.782, 0.196)
    return (p, t) => {
      bell(p, -0.589, 2.27, 0, 0.913, t)
      bell(p, 0.568, 2.27, 0, 0.615, t + 1.08)
    }
  }
  g.drum(navy, 0, 0.119, 0, 1.544, 0.264, 1.544)
  g.drum(gold, 0, 0.384, 0, 1.174, 0.213, 1.174)
  g.skirt(gold, 0, 0.686, 0, 0.689, 0.45, 0.689)
  for (const s of [-1, 1]) g.ring(gold, 0.92 * s, 1.756, 0, 0.919, 1.042, 1.456, 0, 0, -s * 0.524)
  g.ball(0xf28a25, 0, 1.417, 0, 1.803, 1.464, 1.803)
  g.skirt(gold, 0, 1.784, 0, 2.048, 0.934, 2.048, PI)
  g.drum(0xffda56, 0, 2.259, 0, 2.121, 0.155, 2.121)
  g.pen('star', cream, 0, 1.802, 0.947, 0.822, 0.822, 0.126)
  return (p, t) => {
    p.push(0, 2.929 + 0.081 * cos(t * 2.397), 0, 0, t * 1.333)
    p.pen('crescent', gold, 0, 0, 0, 1.339, 1.32, 0.328, 0, 0, 0.183)
    p.light('star', white, 0.325, 0, 0.14, 0.586, 0.547, 0.093)
    p.pop()
  }
}
