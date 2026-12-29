// Stage miniatures read in course order. Each chapter changes the actual
// objects and their moving parts. The rider and the trail remain separate.
import { TAU } from './kit.mjs'
import { fairgrounds } from './archipelago-fair.mjs'
import { harbour } from './archipelago-harbour.mjs'
import { racer, regatta } from './archipelago-regatta.mjs'

const { sin, cos } = Math
const leaves = [
  [0x166d4e, 0x71ae39, 0xb7dc4a],
  [0x09655a, 0x259966, 0xaece39],
  [0x294e53, 0x218687, 0xa8ce65],
  [0x213a64, 0x188388, 0x49d5ba],
  [0x124b60, 0x13ac82, 0xd9e94c],
]
const gems = [
  0xff8234, 0xff5572, 0xffca33, 0xf5f2e7, 0xff5353, 0xffc15e, 0xfe82a7, 0xffae85, 0xf486b4,
  0x98bafa,
]

function copse(g, green, stage, tree, chapter) {
  g.shade(0, 0.006, 0, 1.98, 1.22)
  if (tree) {
    g.rod(0x743c26, 0, 0, 0, -0.116, 1.44, 0.076, 0.24)
    g.rod(0x743c26, -0.04, 0.43, 0, 0.393, 1.172, -0.074, 0.136)
    if (chapter === 1 && stage !== 9) {
      for (let j = 0; j < 7; j++) {
        const a = (TAU * j) / 7
        g.dot(
          green[j % 3],
          0.609 * cos(a),
          1.619 + 0.147 * sin(j * 4.4),
          0.601 * sin(a),
          1.833,
          0.295,
          0.88,
          0,
          -a,
          j % 2 ? 0.334 : -0.281,
        )
      }
      g.dot(0xff8222, -0.18, 1.323, 0.447, 0.472)
      g.dot(0xffb436, 0.195, 1.42, 0.335, 0.47)
    } else if (chapter === 2) {
      for (let j = 0; j < 5; j++) {
        const a = (TAU * j) / 5
        g.dot(
          j % 2 ? 0xe64257 : 0xff792f,
          0.417 * cos(a),
          1.381,
          0.528 * sin(a),
          1.075,
          1.301,
          0.856,
          0,
          -a,
          -0.353,
        )
      }
      g.dot(0xffba39, -0.159, 2.064, 0, 1.141, 1.293, 1.002)
    } else if (stage === 3 || stage === 9 || chapter === 3) {
      if (chapter === 3) {
        g.light('star', 0xffdb77, 0, 2.478, 0, 0.611, 0.608, 0.121, -0.377)
        for (let j = 0; j < 4; j++)
          g.light('bud', 0xff8c5c, 0.517 * cos(j * 2.38), 1.036 + 0.236 * j, 0.484, 0.19)
      }
      for (let j = 0; j < 3; j++)
        g.cone(green[j], 0, 1 + j * 0.459, 0, 1.51 - j * 0.31, 1.362, 1.51 - j * 0.31)
    } else {
      g.ball(green[0], -0.15, 1.374, 0, 1.466, 1.291, 1.531)
      g.ball(green[1], 0.361, 1.66, 0, 1.013, 1.114, 0.918)
      g.ball(stage === 8 ? 0xff8bab : green[2], -0.323, 1.853, 0.087, 1.239, 1.18, 1.213)
      for (let j = 0; j < 4; j++)
        g.dot(gems[stage], 0.585 * sin(j * 2.235), 1.29 + j * 0.2, 0.597, 0.339)
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = 1.558 * i
    g.dot(
      green[i % 3],
      0.86 * cos(a),
      0.154,
      0.455 * sin(a),
      0.786,
      0.745 + 0.142 * cos(a),
      0.563,
      0,
      a,
      0.586,
    )
    if (i % 2 === 0) g.dot(gems[stage], 0.725 * cos(a), 0.448, 0.483 * sin(a), 0.283)
  }
}

function ledge(g, i, c, rng) {
  const pale = [0xffdb94, 0xffc87e, 0xe8978a, 0x9274b6, 0xffde98][c]
  const stone = [0xc4704c, 0xba5541, 0x883b52, 0x4c427b, 0xbc4f53][c]
  const green = leaves[c]
  const snow = c !== 4 && (i === 3 || i === 9 || (c === 2 && i === 4))
  g.skirt(stone, 0, -0.413, 0, 3.664, 1.063, 2.944)
  for (let j = 0; j < 9; j++) {
    const a = (j * TAU) / 9
    const width = 0.82 + rng() * 0.335
    g.dot(
      j % 3 ? pale : stone,
      1.421 * cos(a),
      -0.365 - 0.135 * rng(),
      1.019 * sin(a),
      width,
      1.134 + rng() * 0.29,
      width,
      0.394 * rng(),
      a,
      0.18,
    )
  }
  g.drum(snow ? 0xdef5f4 : i === 7 ? 0xffb992 : green[1], 0, 0.068, 0, 3.54, 0.268, 2.854)
  g.shade(0.158, 0.212, 0, 3.62, 2.976)
  for (let k = 0; k < 8; k++) {
    const a = k * 2.416
    const x = 1.672 * cos(a),
      z = 1.212 * sin(a)
    g.dot(
      snow ? 0xcadfe7 : green[k % 3],
      x,
      0.212,
      z,
      0.536,
      0.695 * rng() + 0.269,
      0.517,
      0,
      a,
      0.571 * cos(a),
    )
    if (k % 2 === 0) g.dot(gems[i], x, 0.57, z, 0.312)
  }
}

// Curved route clearances keep trees and rocks outside all tyre corridors,
// including the extra turns of a tall portrait layout.
function banks(g, i, c, side, rng, vm) {
  const { dock, beach } = vm.a
  const clear = (x, z) => vm.e.clearance(i, x, z)
  const green = leaves[c]
  const seaSand = [0xffdb91, 0xf8a969, 0xb7747d, 0x69548e, 0xffc595][c]
  for (let k = 0; k < 36; k += 2) {
    const j = i * 36 + k
    const r = rng() * 0.58 - 0.071
    const x = beach.x[j] + r * beach.nx[j],
      z = beach.z[j] + r * beach.nz[j]
    if (clear(x, z) < 1.531) continue
    if (Math.hypot(x - dock.spot[i], z - dock.rear[i]) < 1.38) continue
    const dry = k % 6 !== 0
    const d = 0.47 + rng() * 0.621
    const h = 0.163 + rng() * 0.458
    g.dot(
      dry ? seaSand : green[0],
      x,
      -dock.y[i] + h * 0.58,
      z,
      d,
      1.74 * h,
      d * 0.774,
      0.31,
      k * 0.541,
      0.261,
    )
    if (dry || h < 0.21) continue
    g.dot(green[2], x - 0.102, -dock.y[i] + h * 1.561, z, 0.456, 0.875, 0.487, -0.19, 0, -0.46)
    g.dot(
      green[1],
      x + 0.268,
      -dock.y[i] + h * 1.36,
      z + 0.098,
      0.578,
      0.72,
      0.473,
      0.353,
      0.4,
      0.637,
    )
  }
  let tree = false
  for (const [x, z] of [
    [-2.67, -1.936],
    [-1.987, -2.131],
    [-3.13, -1.263],
    [-2.64, 0.36],
    [-1.412, -2.414],
    [0.14, -2.991],
    [3.173, -0.752],
  ]) {
    const space = clear(x * side, z)
    if (space < 1.842) continue
    const tall = !tree && space > 2.116
    g.push(x * side, -0.043, z, 0, 0.25 * side, 0, tall ? 0.872 : 0.482)
    copse(g, green, i, tall, c)
    g.pop()
    tree ||= tall
    if (tree) break
  }
  for (let n = 0; n < 11; n++) {
    const a = n * 2.44
    const x = 0.148 * side + 2.737 * cos(a),
      z = -0.736 + 1.938 * sin(a)
    if (clear(x, z) < 1.52 || Math.hypot(x - dock.spot[i], z - dock.rear[i]) < 1.54) continue
    g.dot(green[n % 3], x, 0.109, z, 0.576, 0.574, 0.546, 0, a, 0.73)
    g.dot(gems[i], x + 0.18, 0.291, z + 0.091, 0.202)
  }
}
export function buildStory(g, i, c, side, rng, vm) {
  banks(g, i, c, side, rng, vm)
  const x = vm.a.dock.spot[i],
    z = vm.a.dock.rear[i]
  const twist = -0.254 * side
  const size = i === 3 ? 0.94 : 1
  g.push(x, 0, z, 0, twist)
  ledge(g, i, c, rng)
  g.push(0, 0.212, 0, 0, 0, 0, size)
  const scene = i < 5 ? fairgrounds[i] : harbour[i - 5]
  const animate = c === 4 ? regatta(g, i) : scene(g, c, side)
  g.pop()
  g.pop()
  if (!animate) return null
  return (live, t, pressure) => {
    live.push(x, 0.212, z, 0, twist, 0, size)
    animate(live, t, pressure)
    live.pop()
  }
}

function skiff(g, t) {
  g.push(0, 0.176 + 0.047 * sin(t * 1.76), 0, 0.05 * sin(t * 1.658), -0.328, 0.067 * cos(t))
  g.skirt(0xb5522e, 0, 0.063, 0, 2.185, 0.528, 0.865, Math.PI)
  g.drum(0xffcd6a, 0, 0.369, 0, 2.113, 0.116, 0.856)
  g.rod(0x753323, -0.151, 0.214, 0, -0.151, 2.133, 0, 0.081)
  g.pen('sail', 0xfff8df, 0.429, 1.204, 0, 1.073, 1.414, 0.083)
  g.pen('sail', 0xff6558, -0.539, 1.036, 0, 0.69, 1.087, 0.097, 0, Math.PI)
  g.pen('flag', 0xe23631, -0.149, 2.012, 0, 0.687, 0.292, 0.081)
  g.pop()
}
function petal(g, t, j, col) {
  for (let k = 0; k < 6; k++) {
    const a = (TAU * k) / 6 + t * 0.167
    g.dot(
      col,
      0.55 * cos(a),
      0.345 + 0.03 * sin(t + k),
      0.533 * sin(a),
      1.034,
      0.333,
      0.639,
      0,
      -a,
      0.392,
    )
  }
  g.ball(j % 2 ? 0xf66b58 : 0xffcf3c, 0, 0.449, 0, 0.784, 0.687, 0.806)
}

function creature(g, t, c) {
  if (c === 4) return racer(g, t)
  if (c === 0) {
    skiff(g, t)
    return
  }
  if (c === 1) {
    g.drum(0x519643, 0, 0.048, 0, 2.362, 0.117, 2.253)
    g.push(0.12, 0, 0.133, 0, 0, 0, 1.016 + 0.069 * sin(t))
    petal(g, t, 0, 0xff8585)
    g.pop()
    return
  }
  if (c === 2) {
    g.push(0, 0.17 + 0.061 * cos(t * 1.47), 0, 0.13 * cos(t), -0.551, 0.077 * cos(t))
    g.ball(0x174f82, 0, 0.111, 0, 2.142, 1.213, 1.342)
    g.dot(0x1d7f9b, 0.759, 0.523, 0, 1.132, 0.731, 1.377, 0.212, 0, 0.428)
    for (const z of [-1, 1]) {
      g.ball(0xffedd7, -0.584, 0.367, z * 0.492, 0.235)
      g.dot(0x15344a, -0.605, 0.402, z * 0.582, 0.145)
      g.dot(0x143469, 1.312, 0.758, z * 0.284, 0.613, 0.369, 1.087, 0.604 * z, 0.173 * z)
    }
    const f = (t * 0.461) % 1
    for (let i = 0; i < 4; i++)
      g.ball(
        0xd7fbff,
        -0.241 + f * 0.42 * sin(i * 1.579),
        0.677 + f * 1.35,
        f * 0.421 * cos(i * 1.571),
        0.25 * (1 - f),
        0.468 * (1 - f),
        0.24 * (1 - f),
      )
    g.pop()
    return
  }
  g.push(0, 0.748 + 0.088 * sin(t * 2.186), 0, 0, 0.24 * sin(t), 0.086 * cos(t))
  g.light('bud', 0xffd351, 0, 0.146, 0, 0.949, 1.352, 0.927)
  for (const s of [-1, 1]) g.drum(0xbb5433, 0, 0.174 + s * 0.592, 0, 0.76, 0.176, 0.804)
  for (let j = 0; j < 4; j++) {
    const a = t + j * 1.571
    g.light(
      'glint',
      0xffefa4,
      0.867 * cos(a),
      0.636 + 0.524 * sin(2 * a + t),
      0.867 * sin(a),
      0.295,
      0.517,
      0.11,
      -0.66,
      0,
      a,
    )
  }
  g.pop()
}

export function shoals(g, vm, c, t, pressure) {
  const pool = vm.a.pool
  for (let i = 0; i < pool.size.length; i++) {
    const k = pool.size[i]
    if (k < 0.218 || (i > 1 && pressure > 2)) continue
    const a = i * 3.257 + t
    g.push(
      pool.x[i] + k * 0.201 * sin(a * 0.487),
      0,
      pool.z[i] + k * 0.379 * cos(a * 0.316),
      0,
      0,
      0,
      k * 0.946,
    )
    if (i === 0 || (c === 3 && i < 3) || (c === 4 && i % 3 === 2)) creature(g, a, c)
    else if (i === 1) {
      for (let j = 0; j < 3; j++) {
        const d = a + j * 0.67
        g.push(
          j - 1,
          1 + 0.17 * sin(d * 1.45),
          j * 0.696 - 0.43,
          0,
          0.19 * sin(d),
          0,
          0.755 + 0.067 * j,
        )
        for (const s of [-1, 1]) {
          const flap = 0.296 + 0.291 * sin(d * 3.876)
          g.rod(0xfffbe0, 0, 0, 0, s * 0.533, flap, 0, 0.157)
          g.rod(0xfffbe0, s * 0.521, flap, 0, s * 0.906, flap - 0.167, 0.13, 0.117)
        }
        g.pop()
      }
    } else {
      const motion = sin(t * 0.583 + i * 1.764)
      g.push(0.552 * motion, 0, 0, 0, 0.343 * motion)
      const fish = c < 2 ? 0xffab45 : 0x7ccfeb
      g.ball(fish, 0, 0.128, 0, 1.238, 0.467, 0.481)
      g.pen('sail', fish, 0.65, 0.107, 0, 0.493, 0.543, 0.172, 0, -0.136, 2.31)
      g.dot(0x422040, -0.329, 0.288, 0.148, 0.166)
      g.pop()
    }
    if (i !== 1 || c === 3) {
      g.shade(0.143, 0.012, 0.22, 2.496, 1.18, 0x125083)
      for (const s of [-1, 1]) {
        g.light(
          'wake',
          c === 3 ? 0x7889fa : 0xb0f9f1,
          -0.067,
          0.053,
          s * 0.117,
          2.329 + 0.211 * sin(a),
          1.097 + 0.138 * sin(a),
          0.617,
          Math.PI / 2,
          0,
          s > 0 ? 0.497 : 3.638,
        )
      }
    }
    g.pop()
  }
}
