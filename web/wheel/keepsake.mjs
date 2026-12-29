// A stage prop is built only for the current baker. The skeleton supplies
// the two anchors and prop channels. Nothing is cached per combination.
import { rig } from './wheel-metal.mjs'

const brass = 0xffc15c,
  wood = 0x7d3924,
  cream = 0xffefd3,
  cherry = 0xef4537

function sprig(b) {
  b.rod(0x526d27, 0, -0.009, 0, 0.051, 0.112, 0, 0.007)
  for (let i = 0; i < 5; i++) {
    const y = 0.035 + i * 0.016,
      x = y * 0.45
    for (const side of [-1, 1])
      b.part(
        'pearl',
        i % 2 ? 0x85ab48 : 0x407552,
        x + 0.011 * side,
        y,
        0,
        0.013,
        0.046,
        0.017,
        0,
        0,
        -side * 0.82,
      )
  }
}
function strawberry(b) {
  b.part('ball', cherry, 0, 0, 0, 0.084, 0.093, 0.083)
  b.part('hex', 0x648e34, 0, 0.041, 0, 0.062, 0.015, 0.062)
  for (let i = 0; i < 7; i++)
    b.part(
      'pearl',
      brass,
      0.04 * Math.sin(i),
      0.012 * Math.cos(i * 2),
      0.04 * Math.cos(i),
      0.008,
      0.012,
      0.008,
    )
}
function drop(b) {
  b.part('ball', 0x3bc3ed, 0, 0, 0, 0.083, 0.086, 0.083, 0, 0, 0, 0.17, -0.41)
  b.part('cone', 0x68dafa, 0, 0.034, 0, 0.065, 0.044, 0.065, 0, 0, 0, 0.17, -0.41)
  b.part('pearl', 0xfffdee, 0.021, 0.015, 0.032, 0.016, 0.027, 0.014, 0, 0, -0.51, 0, 0.58)
}
function candle(b) {
  b.part('disc', brass, 0, 0.0, 0, 0.103, 0.015, 0.103, 0, 0, 0, 0.65)
  b.part('disc', cream, 0, 0.021, 0, 0.051, 0.035, 0.051)
  b.part('ball', 0xff932d, 0, 0.066, 0, 0.039, 0.065, 0.038, 0, 0, -0.148, 0, -1.34)
}
function baton(b) {
  b.rod(wood, 0, -0.046, 0, 0, 0.026, 0, 0.023)
  b.rod(cream, 0, 0.023, 0, 0, 0.173, 0, 0.012)
  for (const y of [-0.046, 0.029, 0.173])
    b.part('ball', brass, 0, y, 0, 0.03, 0.021, 0.03, 0, 0, 0, 0.91)
}
function cane(b) {
  for (let i = 0; i < 11; i++)
    b.part('disc', i % 2 ? cherry : cream, 0, (i - 5) * 0.021, 0, 0.027, 0.021, 0.027)
  for (let i = 0; i < 8; i++) {
    const angle = (Math.PI * i) / 7
    b.part(
      'ball',
      i % 2 ? cherry : cream,
      0.037 * (1 - Math.cos(angle)),
      0.11 + 0.037 * Math.sin(angle),
      0,
      0.027,
    )
  }
}
function scoop(b) {
  b.part('ball', 0xff9a9e, 0, 0, 0, 0.101, 0.092, 0.103)
  for (let i = 0; i < 8; i++)
    b.part('pearl', 0xe1738c, 0.039 * Math.sin(i), -0.027, 0.039 * Math.cos(i), 0.028, 0.021, 0.028)
  b.part('ball', cherry, 0.012, 0.044, 0, 0.032)
}
function pearl(b) {
  b.part('ball', 0xffdbc3, 0, 0, 0, 0.096, 0.096, 0.096, 0, 0, 0, 0.33, -0.54)
  b.part('pearl', cream, 0.021, 0.023, 0.036, 0.027, 0.018, 0.02, 0, 0, 0, 0.26, 0.7)
}
function bubble(b) {
  b.part('rim', 0x79e8ec, 0, 0, 0, 0.105, 0.105, 0.105, 0, 0.34, 0, 0.29, 0.45)
  b.part('pearl', cream, 0.02, 0.031, 0, 0.023, 0.012, 0.012, 0, 0, -0.56, 0.32, 0.82)
}
function fan(b) {
  for (let i = 0; i < 8; i++) {
    const t = -0.96 + i * 0.24
    const a = [0.139 * Math.sin(t), 0.139 * Math.cos(t), 0]
    const c = [0.139 * Math.sin(t + 0.24), 0.139 * Math.cos(t + 0.24), 0]
    b.facet(i % 2 ? 0xdf303b : 0xff774d, [0, 0, 0], c, a)
    b.rod(brass, 0, 0, 0, ...a, 0.008, 0.73)
    b.rod(cream, ...a, ...c, 0.008)
  }
  b.part('pearl', brass, 0, 0, 0.004, 0.03, 0.03, 0.02, 0, 0, 0, 0.68)
}
function stick(b) {
  b.rod(wood, 0, -0.052, 0, 0, 0.119, 0, 0.014)
  b.part('ball', brass, 0, 0.126, 0, 0.039, 0.042, 0.039, 0, 0, 0, 0.56)
  b.part('peg', cherry, 0, 0.09, 0, 0.021, 0.028, 0.021)
}
const parts = {
  2: sprig,
  4: strawberry,
  14: drop,
  15: candle,
  16: baton,
  19: cane,
  20: scoop,
  22: pearl,
  25: bubble,
  29: fan,
  32: stick,
}
export function keepsake(owner, id, { a, s }) {
  const shape = parts[id]
  if (!shape) return null
  const support = rig(owner, 'Mimo · keepsake', true)
  const item = support.piece('Mimo · token', shape)
  const second = id === 32 ? support.piece('Mimo · reply', shape) : null
  const { handX: x, handY: y, handZ: z } = a.limb
  function update() {
    const scale = s.propScale
    support.root.visible = scale > 0.01
    if (!support.root.visible) return
    const arc = s.propArc
    item.scale.setScalar(scale)
    if (id === 2) {
      item.position.set(x[0], y[0], z[0] + 0.022)
      item.rotation.z = 1.14
    } else if (id === 4) {
      item.position.set(x[0], y[0] + 0.044, z[0] + 0.027)
    } else if (id === 14) {
      item.position.set(x[0] - 0.009, y[0] + 0.076 + 0.28 * arc, z[0] + 0.025)
      item.scale.y *= 1 + 0.34 * arc
    } else if (id === 15) {
      item.position.set(x[0] + 0.022, y[0] + 0.038, z[0] + 0.047)
      item.rotation.z = arc * 5
    } else if (id === 16) {
      item.position.set(x[0], y[0], z[0] + 0.021)
      item.rotation.z = 0.53 + s.propRoll
    } else if (id === 19) {
      item.position.set(x[1], y[1], z[1] + 0.047)
      item.rotation.z = s.propRoll
    } else if (id === 20 || id === 22) {
      const t = id === 20 ? 0.5 + 0.5 * arc : 0.5
      const lift = id === 20 ? 0.125 * (1 - arc * arc) : arc
      item.position.set(
        x[0] + t * (x[1] - x[0]),
        y[0] + t * (y[1] - y[0]) + 0.081 + lift,
        z[0] + t * (z[1] - z[0]) + 0.046,
      )
    } else if (id === 25) {
      item.position.set(x[1] + 0.034 + 0.25 * arc, y[1] + 0.074 + 0.414 * arc, z[1] + 0.049)
      item.scale.multiplyScalar(1 - arc * arc * arc)
    } else if (id === 29) {
      item.position.set(x[1], y[1], z[1] + 0.036)
      item.rotation.z = -0.44 + s.propRoll
    } else if (id === 32) {
      item.position.set(x[0], y[0], z[0] + 0.026)
      item.rotation.set(0.34 + arc, -0.12, -0.41 - arc * 0.39)
      second.position.set(x[1], y[1], z[1] + 0.026)
      second.scale.setScalar(scale)
      second.rotation.set(0.34 + s.propRoll, 0.12, 0.41 + s.propRoll * 0.39)
    }
  }
  return { update, dispose: support.dispose }
}
