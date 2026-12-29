import { geometryLibrary, parts } from '../../packages/engine/character/parts.mjs'
import { circuit, dispatch } from './circuit.mjs'
import { frontage, panorama } from './districts.mjs'

const cream = '#fff2ca',
  red = '#d94526',
  ink = '#14384c',
  gold = '#ffc04b',
  copper = '#b06033',
  mint = '#16abac',
  blue = '#71f4f3',
  plum = '#482b63'
const tau = 2 * Math.PI
const sides = [-1, 1]
const pale = ['#f5c055', '#ffbf2e', '#ff7750', '#82dfeb']

function mill(g, x, y, z, s, i) {
  g.push(x, y, z, -s * 0.2)
  g.add('taper', cream, 0, 2.1, 0, 2.7, 4.2, 2.7)
  g.add('cone', i % 2 ? red : mint, 0, 4.87, 0, 2.68, 1.53, 2.68)
  for (const [h, w] of [
    [0.23, 2.76],
    [0.5, 2.61],
    [3.89, 2.12],
    [4.09, 2.28],
  ])
    g.add('pipe', i % 2 ? ink : copper, 0, h, 0, w, 0.17, w)
  g.add('box', ink, 0, 0.81, 1.23, 0.84, 1.57, 0.14)
  g.add('box', red, 0, 0.74, 1.31, 0.64, 1.4, 0.09)
  for (let n = 0; n < 6; n++) {
    const a = (n * tau) / 6
    g.add('box', ink, 1.05 * Math.sin(a), 2.37, 1.05 * Math.cos(a), 0.44, 0.68, 0.18, a)
    g.add(
      'block',
      gold,
      1.13 * Math.sin(a),
      2.37,
      1.13 * Math.cos(a),
      0.24,
      0.49,
      0.06,
      a,
      0,
      0,
      true,
    )
  }
  g.add('rod', copper, 0, 4.17, 0.92, 0.35, 1.79, 0.35, 0, Math.PI * 0.5)
  g.pop()
}
function sails(g, x, y, z, s, i, t) {
  g.push(x, y, z, -s * 0.2)
  g.push(0, 4.17, 1.83, 0, 0, t * (i % 2 ? 0.46 : -0.39) + i * 1.63 + 0.51)
  for (let j = 0; j < 4; j++) {
    g.push(0, 0, 0, 0, 0, j * Math.PI * 0.5)
    g.add('block', copper, 0, 1.38, 0, 0.12, 2.86, 0.13)
    g.add('block', cream, 0.28, 1.76, 0, 0.53, 1.88, 0.059)
    g.add('block', i % 2 ? red : mint, 0.28, 2.59, 0.01, 0.55, 0.31, 0.075)
    for (let k = 0; k < 4; k++) g.add('block', gold, 0.28, 0.8 + k * 0.49, 0.04, 0.54, 0.04, 0.045)
    g.pop()
  }
  g.add('ball', ink, 0, 0, 0.05, 0.62, 0.62, 0.56)
  g.add('bud', gold, 0, 0, 0.31, 0.38, 0.38, 0.18)
  g.pop()
  g.pop()
}

function tower(g, x, y, z, s, i) {
  g.push(x, y, z)
  g.add('taper', cream, 0, 2.64, 0, 2.6, 5.28, 2.6)
  for (const [h, w] of [
    [0.27, 2.63],
    [2.12, 2.25],
    [3.9, 1.87],
    [5.16, 2.64],
  ])
    g.add('pipe', red, 0, h, 0, w, 0.43, w)
  g.add('pipe', gold, 0, 6.03, 0, 1.44, 1.28, 1.44, 0, 0, 0, true)
  g.add('cone', ink, 0, 7.18, 0, 2.44, 1.4, 2.44)
  g.add('rod', copper, 0, 7.84, 0, 0.084, 1.37, 0.084)
  g.add('flag', red, 0.39, 8.29, 0, 0.83, 0.47, 0.74)
  g.add('pipe', ink, 0, 6.66, 0, 2.33, 0.16, 2.33)
  for (let j = 0; j < 9; j++) {
    const a = (tau * j) / 9
    g.add('bar', ink, 0.825 * Math.sin(a), 6, 0.825 * Math.cos(a), 0.099, 1.44, 0.099)
    g.add('bar', ink, 1.19 * Math.sin(a), 5.65, 1.19 * Math.cos(a), 0.051, 0.66, 0.051)
  }
  g.add('loop', ink, 0, 5.9, 0, 2.54, 2.54, 0.48, 0, Math.PI * 0.5)
  g.pop()
}

function lantern(g, x, y, z, c, d) {
  g.push(x, y, z, 0, 0, 0, d)
  g.add('taper', c, 0, 0, 0, 0.64, 0.78, 0.64, 0, 0, 0, true)
  for (const h of [-0.42, 0.42]) g.add('rod', ink, 0, h, 0, 0.52, 0.11, 0.52)
  g.add('bar', gold, 0, -0.59, 0, 0.075, 0.36, 0.076)
  g.add('cone', red, 0, -0.81, 0, 0.2, 0.27, 0.2)
  g.pop()
}
function festival(g, x, y, z) {
  g.push(x, y, z)
  for (const side of sides) {
    g.add('rod', red, side * 3.47, 3.16, 0, 0.184, 6.32, 0.184)
    g.add('bud', gold, side * 3.47, 6.37, 0, 0.25, 0.25, 0.25)
  }
  const arc = n => 5.28 + 0.86 * (n / 4) ** 2
  for (let n = -4; n < 4; n++) {
    g.line(ink, n * 0.87, arc(n), 0, (n + 1) * 0.87, arc(n + 1), 0, 0.032, 'bar')
    if (n > -4) lantern(g, n * 0.87, arc(n) - 0.39, 0, n % 2 ? gold : '#ff7042', 0.78)
  }
  g.pop()
}

function planetarium(g, x, y, z) {
  g.push(x, y, z)
  g.add('pipe', plum, 0, 1.61, 0, 2.58, 3.22, 2.58)
  g.add('dome', ink, 0, 3.2, 0, 2.84, 1.02, 2.84)
  for (const [h, w] of [
    [0.13, 2.79],
    [2.69, 2.79],
    [3.15, 2.97],
  ])
    g.add('pipe', gold, 0, h, 0, w, 0.14, w)
  for (let j = 0; j < 9; j++) {
    const a = (tau * j) / 9
    g.add(
      'box',
      blue,
      1.28 * Math.sin(a),
      2.04,
      1.28 * Math.cos(a),
      0.34,
      0.71,
      0.12,
      a,
      0,
      0,
      true,
    )
  }
  g.push(0.05, 3.81, 0, -0.63, -0.58)
  for (const [offset, d, l, c] of [
    [0.59, 0.89, 2.79, plum],
    [0.16, 1.06, 0.22, gold],
    [1.59, 1.14, 0.91, ink],
    [2.06, 1.24, 0.26, copper],
    [2.21, 0.96, 0.08, blue],
  ])
    g.add('pipe', c, 0, 0, offset, d, l, d, 0, Math.PI / 2, 0, c === blue)
  g.pop()
  g.pop()
}
function orbit(g, x, y, z, t, i) {
  g.push(x, y + 5.88, z, 0, 0.32, 0.54)
  g.add('ball', gold, 0, 0, 0, 1.18, 1.18, 1.18, 0, 0, 0, true)
  for (let j = 0; j < 2; j++) {
    const radius = 1.27 + j * 0.65,
      phi = t * (0.87 - j * 0.34) + i * 1.1
    g.push(0, 0, 0, t * 0.32, 0.75 + j * 0.47, j * 0.67)
    g.add('loop', j ? gold : cream, 0, 0, 0, radius * 2.15, radius * 2.15, 0.85, 0, 0, 0, true)
    g.add(
      'bud',
      j ? blue : '#ff675c',
      Math.sin(phi) * radius,
      Math.cos(phi) * radius,
      0,
      0.47,
      0.47,
      0.47,
      0,
      0,
      0,
      true,
    )
    g.pop()
  }
  g.pop()
}

function yard(g, e) {
  const n = e.line.value
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? -1 : 1,
      x = e.isleX(i),
      y = e.isleY(i),
      z = e.isleZ(i)
    const a = x + s * 4.5,
      b = z - 0.08
    if (n === 1) mill(g, a, y, b, s, i)
    if (n === 2) {
      tower(g, a, y, b, s, i)
      festival(g, x, y, z - 2.6)
    }
    if (n === 3) planetarium(g, a, y, b)
    if (e.rally.value) frontage(g, e, circuit[e.rally.value - 1], i)
    for (const dir of sides) {
      for (let j = 0; j < 5; j++) {
        const w = x + dir * 1.64
        const v = z + 3.46 - j * 1.3
        g.add('bar', ink, w, y + 0.15, v, 0.105, 0.32, 0.105)
        g.add('bud', n === 3 ? blue : gold, w, y + 0.36, v, 0.18, 0.16, 0.18, 0, 0, 0, true)
      }
    }
    if (i === 3) continue
    for (const dir of sides) {
      const x0 = x + dir * 2.31
      g.add('bar', ink, x0, y + 1.01, e.departureZ(i), 0.09, 2.02, 0.09)
      g.add('bud', gold, x0, y + 2.03, e.departureZ(i), 0.18, 0.18, 0.18)
      g.add(
        'flag',
        dir > 0 ? red : cream,
        x0 + dir * 0.32,
        y + 1.67,
        e.departureZ(i),
        0.7,
        0.45,
        0.65,
        dir > 0 ? 0 : Math.PI,
      )
    }
  }
}

function paper(g, d) {
  // The marker is above the recorded soles. Ground-level markers disappear
  // behind the satchel when two flights take the same line.
  g.push(d.x, d.y + 1.86, d.z, d.heading + Math.PI, 0.17, -0.16, 0.83)
  for (const side of sides) {
    g.triangle('#64dfea', [0, 0.07, -0.76], [side * 0.91, 0.18, 0.42], [side * 0.095, 0.0, 0.27])
    g.triangle('#197397', [0, 0.07, -0.76], [side * 0.095, 0.0, 0.27], [0, -0.23, 0.42])
    g.line('#b8ffff', 0, 0.08, -0.76, side * 0.91, 0.18, 0.42, 0.04, 'bar', 0.04, true)
  }
  g.pop()
}

// Each address has its own postmaster. The letter crosses the last few
// metres as an envelope, with a folded flap and a red wax seal.
function receive(g, e, s, time, delivery) {
  if (s.pz > e.isleZ(3) + 18) return
  const n = e.line.value,
    hare = n === 3,
    puffin = n === 2
  const x = e.isleX(3) + 1.62,
    y = e.isleY(3),
    z = e.isleZ(3) - 2.36
  const coat = hare ? plum : puffin ? ink : mint
  const fur = hare ? '#f2dfc5' : puffin ? ink : '#ba683e'
  g.push(x, y, z, -0.48)
  g.add('bud', '#665744', 0, 0.015, 0, 0.84, 0.022, 0.51)
  g.add('round', coat, 0, 0.56, 0, 0.67, 0.68, 0.51)
  g.add('round', fur, 0, 1.08, 0, 0.76, 0.71, 0.67)
  for (const side of sides) {
    g.add('round', puffin ? '#ed642e' : ink, 0.17 * side, 0.12, 0.064, 0.24, 0.21, 0.38)
    if (!puffin) {
      const length = hare ? 0.61 : 0.24
      g.add(
        'ball',
        fur,
        side * 0.228,
        1.39 + length * 0.18,
        -0.034,
        0.23,
        length,
        0.18,
        0,
        0.14,
        -side * 0.22,
      )
      g.add(
        'bud',
        '#dc8867',
        side * 0.228,
        1.4 + length * 0.18,
        0.018,
        0.137,
        length * 0.76,
        0.13,
        0,
        0.14,
        -side * 0.22,
      )
    }
    const cheek = side * 0.16
    g.add('ball', cream, cheek, 1.05, 0.271, puffin ? 0.32 : 0.27, puffin ? 0.42 : 0.263, 0.177)
    g.add('bud', ink, cheek, 1.11, 0.36, 0.078, 0.115, 0.076)
    g.add('bud', cream, cheek - 0.013, 1.132, 0.396, 0.026, 0.031, 0.023, 0, 0, 0, true)
    g.add('bud', '#ea8154', side * 0.233, 0.98, 0.343, 0.097, 0.045, 0.051)
    if (hare) g.add('loop', gold, cheek, 1.104, 0.391, 0.24, 0.232, 0.17)
  }
  if (puffin) {
    g.add('taper', '#f0792e', 0, 0.997, 0.428, 0.14, 0.29, 0.21, 0, Math.PI * 0.5)
    g.add('dome', gold, 0, 1.36, 0, 0.77, 0.24, 0.72)
    g.add('pipe', gold, 0, 1.36, 0, 0.93, 0.073, 0.82)
  } else {
    g.add('bud', cream, 0, 0.953, 0.342, 0.26, 0.18, 0.16)
    g.add('bud', ink, 0, 0.998, 0.419, 0.101, 0.065, 0.076)
  }
  g.add('round', puffin ? red : gold, 0, 0.785, 0.04, 0.68, 0.13, 0.54)
  g.add('box', gold, -0.145, 0.618, 0.31, 0.149, 0.27, 0.11, 0, 0, -0.4)
  g.push(0.31, 0.67, 0, 0, 0.12, 0.84 + 0.33 * Math.sin(time * 5.7))
  g.add('round', coat, 0.172, 0.07, 0, 0.34, 0.22, 0.21)
  g.add('bud', fur, 0.386, 0.034, 0, 0.22, 0.229, 0.23)
  g.pop()
  g.add('bud', fur, -0.338, 0.63, 0.213, 0.216, 0.247, 0.25)
  g.pop()
  if (delivery < 0) return
  const t = delivery
  g.push(
    s.px + (x - 0.32 - s.px) * t,
    s.py + 1.1 + (y - s.py - 0.48) * t + Math.sin(Math.PI * t) * 1.3,
    s.pz + (z + 0.31 - s.pz) * t,
    0.3 * t,
    0.05,
    t * 0.28,
    0.83,
  )
  g.add('box', cream, 0, 0, 0, 0.68, 0.47, 0.084)
  for (const dir of sides) g.line(copper, dir * 0.319, 0.21, 0.046, 0, 0, 0.047, 0.021, 'bar')
  g.add('bud', red, 0, 0, 0.048, 0.118, 0.115, 0.045)
  g.pop()
}
function spring(g, e, i, t) {
  const dive = e.job(i) === 5
  const x = e.ringX(i),
    y = e.isleY(i) - (dive ? 2.16 : 0.03),
    z = e.ringZ(i) - (dive ? 0.835 : 0.96)
  // The spring is a real pad. Rising strips trace the volume it affects.
  for (let k = 0; k < 10; k++) {
    const phase = (k * 0.613 + t * 0.71) % 1
    const a = t + k * 2.4
    g.add(
      'bar',
      k % 2 ? blue : cream,
      x + Math.sin(a) * 2.34,
      y + 0.27 + phase * (dive ? 3.93 : 2.53),
      z + 0.33 * Math.cos(a),
      0.04,
      0.43 * Math.sin(Math.PI * phase),
      0.04,
      0,
      0,
      0.12,
      true,
    )
  }
  for (const side of sides)
    g.add('brim', blue, x + side * 2.22, y - 0.08, z, 0.67, 0.67, 0.8, 0, Math.PI / 2, 0, true)
}

export function landmarks(parent, id) {
  const card = dispatch(id)
  const lib = geometryLibrary(true),
    fixed = parts(parent, lib, true),
    moving = parts(parent, lib)
  const spot = {}
  let last = -1,
    deliveredAt = -1
  function update(e, motor, time, pace = null, reduced = false) {
    if (e.line.value !== last) {
      fixed.begin()
      if (e.line.value > 0) yard(fixed, e)
      fixed.finish()
      last = e.line.value
    }
    const n = e.line.value,
      s = motor.s
    moving.begin()
    if (n > 0) {
      if (s.victory && deliveredAt < 0) deliveredAt = time
      receive(
        moving,
        e,
        s,
        time,
        deliveredAt < 0 ? -1 : reduced ? 1 : Math.min(1, (time - deliveredAt) / 0.89),
      )
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? -1 : 1,
          x = e.isleX(i) + side * 4.5,
          y = e.isleY(i),
          z = e.isleZ(i) - 0.08
        if (card && s.pz > z - 14 && s.pz < z + 54) panorama(moving, e, card, i, reduced ? 0 : time)
        if (n === 1) sails(moving, x, y, z, side, i, time)
        if (n === 3) orbit(moving, x, y, z, time, i)
        if (n === 2) {
          const a = time * 0.8 + i
          moving.add('cone', gold, x, y + 6.03, z, 1.04, 4.83, 1.04, a, Math.PI / 2, 0, true)
          for (let j = 0; j < 3; j++)
            lantern(
              moving,
              x - side * (8 + j * 4.1),
              y + 5.15 + Math.sin(a + j),
              z + j * 1.46,
              j === 2 ? gold : '#ff7a56',
              1.24,
            )
        }
        if (i < 3 && e.spring(i)) spring(moving, e, i, time)
        if (i < 3 && !e.marked(i) && e.ringZ(i) < s.pz + 0.5) {
          const x = e.ringX(i),
            y = e.ringY(i),
            z = e.ringZ(i),
            w = e.sealWidth(i)
          for (let k = 0; k < 12; k++) {
            const phi = (tau * k) / 12 + time * 0.33
            moving.add(
              'petal',
              k % 3 ? cream : gold,
              x + Math.sin(phi) * w * 0.5,
              y + Math.cos(phi) * w * 0.5,
              z,
              0.063,
              0.17,
              0.052,
              0,
              0,
              -phi + 1.57,
              true,
            )
          }
          moving.add(
            'bud',
            card && !e.mandatory(i) ? mint : '#e94a29',
            x,
            y,
            z,
            0.42,
            0.42,
            0.14,
            0,
            0,
            0,
            true,
          )
          if (card && e.job(i) === 11)
            for (let j = 0; j < 5; j++) {
              const a = (j * tau) / 5
              moving.add(
                'petal',
                gold,
                x + Math.sin(a) * 0.32,
                y + Math.cos(a) * 0.32,
                z,
                0.13,
                0.35,
                0.13,
                0,
                0,
                -a,
                true,
              )
            }
          for (const d of sides)
            moving.line(
              cream,
              x,
              y - 0.025,
              z + 0.087,
              x + d * 0.13,
              y + 0.066,
              z + 0.088,
              0.05,
              'bar',
              0.05,
              true,
            )
        }
      }
      if (n === 3)
        for (let k = 0; k < 34; k++) {
          const z = 4 - k * 2.36,
            y = 4.6 + Math.sin(k * 237 + time) * 1.48
          const x =
            6 * Math.sin(k * 123) +
            1.4 * Math.cos(k) +
            ((time * e.crosswind() + k * 0.19) % 3) -
            1.5
          moving.add(
            'petal',
            k % 3 ? blue : gold,
            x,
            y,
            z,
            0.082,
            0.35,
            0.08,
            time,
            0.13,
            -0.82,
            true,
          )
        }
      if (!s.victory) {
        // The small pennant always points to the next physical target.
        const x = e.bearingX(s.px, s.pz, !s.grounded),
          z = e.bearingZ(s.px, s.pz, !s.grounded)
        const target = e.target(s.px, s.pz, !s.grounded)
        const y =
          (target === 3
            ? e.ringY(e.section()) + 2.61
            : target === 2
              ? e.isleY(e.section()) + 1.14
              : e.isleY(e.split.value) + (target === 4 ? 3.13 : 1.55)) +
          0.11 * Math.sin(time * 4)
        for (const side of sides)
          moving.line(pale[n], x, y, z, x + 0.21 * side, y + 0.22, z, 0.112, 'bar', 0.106, true)
      }
    }
    if (
      pace &&
      pace.position(e.elapsed.value, spot) &&
      Math.hypot(s.px - spot.x, s.py - spot.y, s.pz - spot.z) > 0.94
    )
      paper(moving, spot)
    if (e.lastMark.value >= 0 && e.elapsed.value - e.lastStamp.value < 89) {
      const i = e.lastMark.value,
        t = (e.elapsed.value - e.lastStamp.value) / 89
      for (let j = 0; j < 13; j++) {
        const a = (tau * j) / 13,
          r = 1.42 + 0.27 * t
        moving.add(
          'petal',
          j % 3 ? cream : gold,
          e.ringX(i) + r * Math.sin(a),
          e.ringY(i) + r * Math.cos(a) - t * t,
          e.ringZ(i) - 4.5 * t,
          0.145,
          0.32,
          0.104,
          a,
          a,
          a + t * 3,
          true,
        )
      }
    }
    moving.finish()
    // Ambient detail needs no second shadow pass. The base islands, pilot
    // and buildings retain the renderer's standard adaptive shadows.
    for (const mesh of moving.group.children) mesh.castShadow = false
  }
  return {
    update,
    dispose() {
      fixed.dispose()
      moving.dispose()
      lib.dispose()
    },
  }
}
