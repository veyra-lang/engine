// The axle is local X. Each face has an independent string of lights.
// Gravity is projected into the rotating wheel frame. Speed, acceleration
// and landing impulse affect the wire and the hanging fittings together.
import * as R from '@veyra-lang/engine/render'
import { clamp, TAU } from './kit.mjs'
import { frame, halos, rig, wire } from './wheel-metal.mjs'
import { mountGadget } from './wheel-gadgets.mjs'

const brass = '#eeb464',
  gold = '#ffd276',
  bronze = '#925131',
  gunmetal = '#292337'
const red = '#e94434',
  blue = '#116d82',
  cream = '#fff0c3'
const right = Math.PI / 2
const cos = Math.cos,
  sin = Math.sin

// Reduce the fixtures on each face to an irradiance-weighted position.
// The deck shader evaluates the falloff at its actual world-space surface.
// A lamp several metres up never paints an artificial patch on the road.
export function lightPools() {
  const centres = new Float32Array(8),
    colours = new Float32Array(8)
  const pos = new R.Vec3(),
    importance = new Float32Array(2)
  function clear() {
    centres.fill(0)
    colours.fill(0)
    importance.fill(0)
  }
  function add(matrix, side, x, y, z, tone, power, reach, cy) {
    const p = pos.set(x, y, z).applyMatrix4(matrix)
    const i = side < 0 ? 0 : 1,
      k = i * 4
    const facing = clamp(0.24 + (cy - p.y) * 1.44, 0.015, 1.3)
    const w = power * facing * facing
    importance[i] += w
    centres[k] += p.x * w
    centres[k + 1] += p.y * w
    centres[k + 2] += p.z * w
    centres[k + 3] = Math.max(centres[k + 3], reach)
    colours[k] += w * tone.r
    colours[k + 1] += w * tone.g
    colours[k + 2] += w * tone.b
  }
  function resolve() {
    for (let i = 0; i < 2; i++) {
      const n = importance[i],
        k = i * 4
      if (n < 0.001) {
        centres[k + 3] = 0
        continue
      }
      for (let j = 0; j < 3; j++) {
        centres[k + j] /= n
        colours[k + j] /= n
      }
      colours[k + 3] = Math.min(1.48, n)
    }
  }
  return { centres, colours, clear, add, resolve }
}

function lamps(m, design, radius, width) {
  const lantern = design === 'festoon',
    count = lantern ? 6 : 8,
    total = 2 * count
  const spacing = TAU / count,
    rail = radius * (lantern ? 0.709 : 0.731),
    stand = width + 0.045
  const colours = (
    lantern
      ? [0xff752b, 0xffcb49, 0xfc4329, 0xff982f, 0xffcb49, 0xff502b]
      : [0xff385a, 0xffce42, 0x13eddb, 0xff526d, 0xffcf57, 0x4ab7ff, 0xa0ff70, 0xff9941]
  ).map(c => new R.RGB(c))
  const steps = m.low ? 4 : 8
  const cord = wire(m, total, steps, lantern ? 0.01 : 0.008, lantern ? '#461f21' : '#143234')
  m.piece('Lamp eyelets', ({ part, low }) => {
    for (const side of [-1, 1])
      for (let i = 0; i < count; i++) {
        const a = i * spacing,
          y = rail * cos(a),
          z = rail * sin(a)
        part('peg', bronze, side * (width + 0.016), y, z, 0.055, 0.07, 0.055, 0, 0, right, 0.85)
        part('pearl', gold, side * (stand + 0.008), y, z, 0.039, 0.045, 0.045, 0, 0, 0, 0.91)
        if (!low)
          part('peg', gunmetal, side * (stand + 0.025), y, z, 0.017, 0.007, 0.017, 0, 0, right, 0.7)
      }
  })
  const pendants = m.piece(
    lantern ? 'Folded garden lanterns' : 'Mint glass bulbs',
    ({ part, low }) => {
      part('peg', gunmetal, 0, 0.058, 0, 0.026, 0.057, 0.026)
      if (lantern) {
        part('ball', '#ffffff', 0, 0, 0, 0.133, 0.16, 0.133, 0, 0, 0, 0, -1.18)
        for (const sign of [-1, 1]) {
          part('peg', bronze, 0, 0.069 * sign, 0, 0.075, 0.016, 0.075, 0, 0, 0, 0.85)
          if (!low) part('peg', gold, 0, 0.06 * sign, 0, 0.1, 0.006, 0.1, 0, 0, 0, 0.79)
        }
        if (!low) {
          for (const y of [-0.034, 0, 0.034]) {
            const size = y ? 0.126 : 0.138
            part('peg', '#fff3b9', 0, y, 0, size, 0.006, size, 0, 0, 0, 0.18, 0.39)
          }
          part('cone', red, 0, -0.091, 0, 0.027, 0.039, 0.027)
        }
      } else {
        part('ball', '#ffffff', 0, -0.003, 0, 0.094, 0.12, 0.094, 0, 0, 0, 0, -1.26)
        part('cone', '#264546', 0, 0.048, 0, 0.06, 0.04, 0.06, 0, 0, 0, 0.46)
        if (!low) part('peg', gold, 0, 0.038, 0, 0.065, 0.011, 0.065, 0, 0, 0, 0.8)
      }
    },
    total,
  )
  for (let i = 0; i < total; i++) pendants.setColorAt(i, colours[i % count])
  pendants.instanceColor.needsUpdate = true
  const glow = m.low ? null : halos(m.root, total)
  const angle = new Float32Array(count)
  const speed = new Float32Array(count)
  let settled = false
  return function draw(state, pools) {
    const { roll, omega, braking, clock, still, dt, reset, cy, impact } = state
    const x = stand + 0.043,
      spin = still ? 0 : clamp((omega * omega * rail) / 10, 0, 3.8)
    const flicker = still ? 1 : 1 + 0.055 * sin(clock * 2.7) + 0.1 * impact
    // Integrate an underdamped angular spring analytically. A frame gap
    // cannot explode the pendulums or detach them from their sockets.
    const drag = 13,
      rate = 16,
      oscillation = rate * rate + drag * drag
    const decay = Math.exp(-dt * drag),
      c = cos(dt * rate),
      s = sin(dt * rate) / rate
    const gravity = 1 + impact * 1.41
    m.pulse.value = flicker
    for (let i = 0; i < count; i++) {
      const phase = (i + 0.5) * spacing,
        a = phase - spacing * 0.5,
        b = phase + spacing * 0.5
      const ay = rail * cos(a),
        az = rail * sin(a),
        by = rail * cos(b),
        bz = rail * sin(b)
      const inertia = still ? 0 : braking + 0.087 * sin(clock * 2.12 + phase)
      const forceY = still ? -1 : -gravity * cos(roll) + spin * cos(phase) - inertia * sin(phase)
      const forceZ = still ? 0 : gravity * sin(roll) + spin * sin(phase) + inertia * cos(phase)
      const target = Math.atan2(-forceZ, -forceY)
      if (!settled || reset || still) {
        angle[i] = target
        speed[i] = 0
      } else if (dt > 0) {
        const diff = angle[i] - target
        const offset = Math.atan2(sin(diff), cos(diff)),
          v = speed[i]
        angle[i] = target + decay * (offset * c + (v + drag * offset) * s)
        speed[i] = decay * (v * c - (oscillation * offset + drag * v) * s)
      }
      const dy = -cos(angle[i]),
        dz = -sin(angle[i])
      const slack = lantern ? 0.052 : 0.047
      const cyMid = (ay + by) * 0.5 + dy * slack,
        czMid = (az + bz) * 0.5 + dz * slack
      const y = cyMid + dy * (lantern ? 0.083 : 0.063),
        z = czMid + dz * (lantern ? 0.083 : 0.063)
      for (let j = 0; j < 2; j++) {
        const side = j ? 1 : -1,
          id = i + j * count
        pendants.setMatrixAt(id, frame(side * x, y, z, angle[i]))
        for (let l = 0; l <= steps; l++) {
          const u = l / steps,
            w = 4 * u * (1 - u),
            tangent = 4 * (1 - 2 * u) * slack
          cord.ring(
            id * (steps + 1) + l,
            side * (stand + 0.043 * w),
            ay + (by - ay) * u + w * dy * slack,
            az + (bz - az) * u + w * dz * slack,
            side * 0.172 * (1 - 2 * u),
            by - ay + dy * tangent,
            bz - az + dz * tangent,
          )
        }
        const colour = colours[i]
        glow?.set(id, side * x, y, z, colour, flicker, lantern ? 0.227 : 0.163)
        const height = radius + y * cos(roll) - z * sin(roll)
        const focus = 0.094 / (0.063 + height * height)
        const flux = (lantern ? 1.02 : 0.86) * focus * focus
        pools.add(m.root.matrixWorld, side, side * x, y, z, colour, flux, 0.91, cy)
      }
    }
    settled = true
    pendants.instanceMatrix.needsUpdate = true
    glow?.upload()
    cord.upload()
  }
}

function axle(b, side, width, radius, color) {
  const x = side * (width + 0.014)
  b.part('disc', gunmetal, x, 0, 0, 2 * radius, 0.067, 2 * radius, 0, 0, right, 0.49)
  b.part(
    'disc',
    color,
    x + side * 0.036,
    0,
    0,
    1.88 * radius,
    0.023,
    1.88 * radius,
    0,
    0,
    right,
    0.6,
  )
  b.part(
    'rim',
    gold,
    x + side * 0.047,
    0,
    0,
    1.98 * radius,
    1.98 * radius,
    0.414,
    0,
    right,
    0,
    0.92,
  )
}

// A raised enamel plate sits over the old pressed emblem. A moving planet
// or lighthouse should never have a second, stationary copy behind it.
function enamel(b, side, w, shade) {
  const x = side * (w + 0.023)
  b.part('plate', shade, x, 0, 0, 1.276, 0.031, 1.276, 0, 0, right, 0.26)
  b.part('rim', brass, x + side * 0.016, 0, 0, 1.293, 1.293, 0.278, 0, right, 0, 0.86)
  if (b.low) return
  for (let j = 0; j < 13; j++) {
    const a = j * 2.4
    const radius = 0.301 + 0.231 * ((j * 0.387) % 1)
    const d = j % 3 === 0 ? 0.032 : 0.018
    b.push(x + side * 0.019, radius * sin(a), radius * cos(a), a * 0.244)
    b.facet(cream, [0, d, 0], [0, -d, 0], [0, 0, d * 0.42], 0.28, 0.34)
    b.facet(cream, [0, d, 0], [0, -d, 0], [0, 0, -d * 0.42], 0.28, 0.34)
    b.pop()
  }
}

// A lighthouse lens uses two opposed shutters. They move with the wheel
// but rotate on a slower bearing so the two beams are legible at speed.
function beacon(m, r, w) {
  const tone = new R.RGB('#ffc354')
  const tower = m.piece('Lighthouse bezel', b => {
    for (const side of [-1, 1]) {
      enamel(b, side, w, '#192c55')
      const shaft = side * (w + 0.048)
      b.part('cone', cream, shaft, -0.337, 0, 0.022, 0.446, 0.338, 0, 0, 0, 0.07)
      for (const y of [-0.26, -0.43]) {
        const x = shaft + side * 0.012,
          width = 0.095 - y * 0.105
        b.facet(red, [x, y, -width], [x, y + 0.071, -width + 0.008], [x, y + 0.071, width - 0.008])
        b.facet(red, [x, y, -width], [x, y + 0.071, width - 0.008], [x, y, width])
      }
      b.part('tile', brass, shaft, -0.55, 0, 0.034, 0.045, 0.367, 0, 0, 0, 0.58)
      b.facet(red, [shaft, 0.145, -0.17], [shaft, 0.293, 0], [shaft, 0.145, 0.17])
      b.part('pearl', gold, shaft, 0.292, 0, 0.034, 0.052, 0.043, 0, 0, 0, 0.68)
      axle(b, side, w, 0.191, blue)
      b.part('ball', '#ffbc49', side * (w + 0.084), 0, 0, 0.12, 0.22, 0.22, 0, 0, 0, 0.18, -1.1)
      for (let j = 0; j < 4; j++)
        b.part(
          'rim',
          j % 2 ? bronze : gold,
          side * (w + 0.092 + j * 0.012),
          0,
          0,
          0.207 - j * 0.015,
          0.207 - j * 0.015,
          0.133,
          0,
          right,
          0,
          0.86,
        )
    }
  })
  const shutter = m.piece('Fresnel shutters', b => {
    for (const side of [-1, 1])
      for (const direction of [0, Math.PI]) {
        const x = side * (w + 0.078)
        b.push(0, 0, 0, direction)
        b.facet('#ffd863', [x, 0.16, -0.024], [x, 0.16, 0.024], [x, 0.585, 0.132], 0, 0.65)
        b.facet('#fff5b2', [x, 0.16, -0.024], [x, 0.585, 0.132], [x, 0.585, -0.132], 0, 0.47)
        for (const h of [-1, 1]) b.rod(brass, x, 0.15, 0.046 * h, x, 0.587, 0.144 * h, 0.018, 0.8)
        b.rod(brass, x, 0.585, -0.147, x, 0.585, 0.147, 0.025, 0.78)
        for (let i = 0; i < 3; i++)
          b.part('pearl', cream, x, 0.585, (i - 1) * 0.138, 0.038, 0.047, 0.047, 0, 0, 0, 0.2, 0.77)
        b.pop()
      }
  })
  return function draw({ roll, still, clock, cy }, pools) {
    tower.rotation.x = -roll
    const spin = right + (still ? -roll : (clock - 0.45) * 0.69 - roll * 0.74)
    shutter.rotation.x = spin
    for (const side of [-1, 1]) {
      const s = spin
      pools.add(
        m.root.matrixWorld,
        side,
        side * (w + 0.128),
        0.485 * cos(s),
        0.485 * sin(s),
        tone,
        1.06,
        1.29,
        cy,
      )
      pools.add(
        m.root.matrixWorld,
        side,
        side * (w + 0.128),
        -0.485 * cos(s),
        -0.485 * sin(s),
        tone,
        1.06,
        1.29,
        cy,
      )
    }
  }
}

function pinwheel(m, r, w) {
  const shaft = w + 0.104
  const pin = m.piece('Folded paper sails', b => {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        b.push(0, 0, 0, k * right)
        const x = side * shaft
        b.facet(
          k % 2 ? '#f0503a' : '#ffd34c',
          [x, 0, 0],
          [x - 0.05 * side, 0.522, 0.031],
          [x + 0.027 * side, 0.411, 0.293],
        )
        b.facet(
          cream,
          [x, 0, 0],
          [x + 0.027 * side, 0.411, 0.293],
          [x + 0.045 * side, 0.148, 0.219],
        )
        b.facet(
          k % 2 ? '#c3293a' : '#ff922d',
          [x - 0.05 * side, 0.522, 0.031],
          [x - 0.063 * side, 0.226, -0.064],
          [x, 0, 0],
        )
        b.pop()
      }
      b.part('peg', bronze, side * (w + 0.043), 0, 0, 0.085, 0.15, 0.085, 0, 0, right, 0.6)
      b.part('ball', '#48ae9a', side * (shaft + 0.045), 0, 0, 0.103, 0.155, 0.155, 0, 0, 0, 0.37)
      b.part('pearl', gold, side * (shaft + 0.091), 0, 0, 0.051, 0.056, 0.056, 0, 0, 0, 0.84)
    }
  })
  return ({ roll, clock, still }) => {
    pin.rotation.x = still ? 0 : -roll * 0.48 + clock * 1.52
  }
}

function honey(m, r, w) {
  const amber = new R.RGB('#ffa32b')
  m.piece('Honey windows', b => {
    for (const side of [-1, 1]) {
      const x = side * (w + 0.036)
      for (let k = 0; k < 7; k++) {
        const a = (k * TAU) / 6,
          y = k ? 0.262 * cos(a) : 0,
          z = k ? 0.262 * sin(a) : 0
        b.part('hex', '#813d19', x, y, z, 0.307, 0.077, 0.307, 0, 0, right, 0.32)
        b.part('hex', brass, x + side * 0.046, y, z, 0.286, 0.031, 0.286, 0, 0, right, 0.78)
        b.part(
          'hex',
          k % 2 ? '#ff8b23' : '#ffd245',
          x + side * 0.066,
          y,
          z,
          0.24,
          0.017,
          0.24,
          0,
          0,
          right,
          0.12,
          k % 2 ? 0.66 : 0.43,
        )
        if (!b.low)
          b.part(
            'pearl',
            cream,
            x + side * 0.078,
            y + 0.062,
            z - 0.031,
            0.021,
            0.035,
            0.086,
            0.36,
            0,
            0,
            0,
            0.3,
          )
      }
    }
  })
  const bee = m.piece('Bumblebee counterweight', b => {
    for (const side of [-1, 1]) {
      const x = side * (w + 0.118)
      b.rod(gold, x, 0, 0, x, 0.503, 0, 0.013, 0.78)
      b.part('pearl', bronze, x, 0, 0, 0.054, 0.084, 0.084, 0, 0, 0, 0.87)
      b.part('ball', gunmetal, x, 0.504, 0, 0.123, 0.127, 0.212)
      for (const z of [-0.035, 0.035])
        b.part('peg', '#ffd422', x, 0.504, z, 0.132, 0.034, 0.132, right)
      for (const s of [-1, 1])
        b.part(
          'ball',
          '#ffecc8',
          x + side * 0.032,
          0.504 + 0.088 * s,
          -0.042,
          0.044,
          0.142,
          0.073,
          -s * 0.481,
        )
      b.part('pearl', '#291522', x, 0.504, 0.097, 0.119, 0.119, 0.117)
      b.part('pearl', cream, x + side * 0.054, 0.523, 0.11, 0.018, 0.021, 0.021)
      if (!b.low) {
        b.rod(gunmetal, x, 0.538, 0.128, x, 0.578, 0.157, 0.012)
        b.part('pearl', bronze, x, 0.578, 0.157, 0.025)
      }
    }
  })
  return ({ still, clock, roll, cy }, pools) => {
    bee.rotation.x = still ? 0.47 : clock * 0.66 - roll * 0.67
    m.pulse.value = still ? 1 : 0.92 + 0.09 * sin(clock * 2)
    for (const side of [-1, 1])
      pools.add(
        m.root.matrixWorld,
        side,
        side * (w + 0.1),
        -0.26 * cos(roll),
        0.26 * sin(roll),
        amber,
        1.04,
        1.07,
        cy,
      )
  }
}

// A crank pin follows the rolling wheel. The crosshead can only slide
// horizontally. Solving the rod triangle avoids a rubber connecting rod.
function crank(m, r, w) {
  const pin = 0.143,
    length = 0.379
  const x = w + 0.077
  m.piece('Driver and crank pin', b => {
    for (const side of [-1, 1]) {
      axle(b, side, w, 0.226, red)
      for (let j = 0; j < 7; j++) {
        b.push(0, 0, 0, (j * TAU) / 7)
        b.part('peg', bronze, side * (w + 0.049), 0.156, 0, 0.065, 0.016, 0.065, 0, 0, right, 0.85)
        b.pop()
      }
      b.part('peg', brass, side * x, pin, 0, 0.075, 0.077, 0.075, 0, 0, right, 0.84)
    }
  })
  const guides = m.piece('Steam chests', b => {
    for (const side of [-1, 1]) {
      b.part('tile', gunmetal, side * (x - 0.033), 0, 0.41, 0.068, 0.228, 0.401, 0, 0, 0, 0.57)
      b.part('tile', blue, side * (x + 0.005), 0, 0.41, 0.052, 0.17, 0.334, 0, 0, 0, 0.36)
      b.part('disc', red, side * (x + 0.009), 0, 0.573, 0.145, 0.127, 0.145, right, 0, 0, 0.41)
      for (const sign of [-1, 1]) {
        b.part(
          'peg',
          brass,
          side * (x + 0.01),
          0,
          0.573 + 0.053 * sign,
          0.168,
          0.03,
          0.168,
          right,
          0,
          0,
          0.8,
        )
        b.rod(
          brass,
          side * (x + 0.012),
          sign * 0.102,
          0.215,
          side * (x + 0.012),
          sign * 0.102,
          0.583,
          0.028,
          0.79,
        )
      }
    }
  })
  const crosshead = m.piece('Polished crosshead', b => {
    for (const side of [-1, 1]) {
      b.part('tile', gold, side * (x + 0.045), 0, 0, 0.072, 0.149, 0.124, 0, 0, 0, 0.83)
      b.part('peg', red, side * (x + 0.093), 0, 0, 0.077, 0.037, 0.077, 0, 0, right, 0.61)
    }
  })
  const rod = m.piece('Connecting rod', b => {
    for (const side of [-1, 1]) {
      b.part('tile', cream, side * (x + 0.051), 0.5 * length, 0, 0.045, length, 0.06, 0, 0, 0, 0.91)
      b.part(
        'box',
        bronze,
        side * (x + 0.078),
        0.5 * length,
        0,
        0.014,
        length * 0.57,
        0.025,
        0,
        0,
        0,
        0.62,
      )
      b.part('peg', gold, side * (x + 0.09), 0, 0, 0.064, 0.023, 0.064, 0, 0, right, 0.84)
    }
  })
  return ({ roll }) => {
    const y = pin * cos(roll),
      z = pin * sin(roll)
    const advance = Math.sqrt(length * length - y * y)
    guides.rotation.x = crosshead.rotation.x = -roll
    crosshead.position.set(0, (z + advance) * sin(roll), (z + advance) * cos(roll))
    rod.position.set(0, pin, 0)
    rod.rotation.x = Math.atan2(advance, -y) - roll
  }
}

// A pocket speedometer reads the absolute speed, even when rolling in
// reverse. Its scale is mounted on the axle, separate from the rolling rind.
function dial(m, r, w) {
  const x = w + 0.053
  const plate = m.piece('Diving gauge', b => {
    for (const side of [-1, 1]) {
      axle(b, side, w, 0.43, bronze)
      b.part('disc', '#053e52', side * x, 0, 0, 0.684, 0.043, 0.684, 0, 0, right, 0.43)
      b.part(
        'rim',
        '#67eedb',
        side * (x + 0.021),
        0,
        0,
        0.689,
        0.689,
        0.192,
        0,
        right,
        0,
        0.4,
        0.52,
      )
      for (let j = 0; j < 17; j++) {
        const a = (j - 8) * 0.271
        b.push(0, 0, 0, a)
        const major = j % 4 === 0
        b.part(
          'box',
          j < 13 ? cream : red,
          side * (x + 0.026),
          0.27,
          0,
          0.018,
          major ? 0.081 : 0.039,
          major ? 0.024 : 0.014,
          0,
          0,
          0,
          0.27,
          0.11,
        )
        b.pop()
      }
      for (let j = 0; j < 8; j++) {
        b.push(0, 0, 0, (j * TAU) / 8)
        b.part('pearl', gold, side * (x + 0.014), 0.373, 0, 0.034, 0.046, 0.046, 0, 0, 0, 0.77)
        b.pop()
      }
      b.part('tile', blue, side * (x + 0.031), -0.18, 0, 0.027, 0.093, 0.198, 0, 0, 0, 0.3)
      for (let k = 0; k < 3; k++)
        b.part(
          'box',
          gold,
          side * (x + 0.047),
          -0.172,
          (k - 1) * 0.046,
          0.01,
          0.025 * (k + 1),
          0.023,
        )
    }
  })
  const needle = m.piece('Speed needle', b => {
    for (const s of [-1, 1]) {
      const p = s * (x + 0.062)
      b.facet('#ff6634', [p, 0.289, 0], [p, -0.074, 0.042], [p, -0.074, -0.042], 0.33, 0.4)
      b.part('pearl', gold, p + s * 0.015, 0, 0, 0.068, 0.093, 0.093, 0, 0, 0, 0.83)
    }
  })
  return ({ roll, omega }) => {
    plate.rotation.x = -roll
    needle.rotation.x = clamp(Math.abs(omega) * 0.293 - 2.168, -2.168, 2.168) - roll
  }
}

function orrery(m, r, w) {
  const tone = new R.RGB('#50e8ff')
  const x = w + 0.122
  const stars = m.piece('Ringed planet', b => {
    for (const side of [-1, 1]) {
      enamel(b, side, w, '#201643')
      b.part('globe', '#41addc', side * (w + 0.067), 0, 0, 0.223, 0.572, 0.572, 0, 0, 0, 0.19, 0.23)
      // Coloured bands follow the visible half of the oblate globe.
      const bands = b.low
        ? [[0.2, 0.19, '#7df3db']]
        : [
            [-0.58, 0.143, '#3596db'],
            [-0.326, 0.054, '#8bdff1'],
            [0.222, 0.129, '#74f7e3'],
            [0.408, 0.036, '#ffeeb1'],
          ]
      const latitude = (v, t) => {
        const k = Math.sqrt(1 - v * v)
        return [side * (w + 0.067 + 0.116 * k * cos(t)), 0.287 * v, 0.287 * k * sin(t)]
      }
      const steps = b.low ? 8 : 16
      for (const [v, h, shade] of bands)
        for (let j = 0; j < steps; j++) {
          const a = (j / steps - 0.5) * Math.PI,
            d = ((j + 1) / steps - 0.5) * Math.PI
          const p = latitude(v, a),
            q = latitude(v, d),
            r = latitude(v + h, a),
            s = latitude(v + h, d)
          b.facet(shade, p, q, r, 0.12, 0.17)
          b.facet(shade, r, q, s, 0.12, 0.17)
        }
      for (let i = 0; i < 3; i++) {
        b.push(side * (w + 0.104), 0, 0, 0.336)
        b.push(0, 0, 0, 0, 0, -0.478 * side)
        b.part(
          'rim',
          [cream, gold, '#cae6ff'][i],
          0,
          0,
          0,
          1.118 - i * 0.07,
          0.386 - i * 0.026,
          0.296,
          0,
          right,
          0,
          0.61,
          0.31,
        )
        b.pop()
        b.pop()
      }
      b.part('rim', gold, side * (w + 0.055), 0, 0, 1.236, 1.236, 0.186, 0, right, 0, 0.75)
    }
  })
  const moon = m.piece('Moon on an orbital rail', b => {
    for (const side of [-1, 1]) {
      b.part('peg', bronze, side * (w + 0.064), 0.583, 0, 0.047, 0.097, 0.047, 0, 0, right, 0.74)
      b.part('ball', '#ffe09d', side * x, 0.583, 0, 0.147, 0.147, 0.147, 0, 0, 0, 0.18, 0.51)
      if (!b.low)
        for (let k = 0; k < 3; k++)
          b.part(
            'pearl',
            '#e48e47',
            side * (x + 0.064),
            0.594 - 0.017 * k,
            (k - 1) * 0.032,
            0.02,
            0.034,
            0.03,
          )
    }
  })
  return ({ roll, still, clock, cy }, pools) => {
    stars.rotation.x = still ? 0 : -roll * 0.81
    moon.rotation.x = still ? -0.67 : clock * 0.83 - roll * 1.35
    for (const side of [-1, 1])
      pools.add(m.root.matrixWorld, side, side * x, 0, 0, tone, 4.7, 1.6, cy)
  }
}

function eclipse(m, r, w) {
  const tone = new R.RGB('#ff8c35')
  const corona = m.piece('Solar prominences', b => {
    for (const side of [-1, 1]) {
      const x = side * (w + 0.038)
      b.part('disc', '#ffb43f', x, 0, 0, 0.77, 0.075, 0.77, 0, 0, right, 0.08, 0.91)
      b.part('rim', '#fff1ac', x + side * 0.04, 0, 0, 0.807, 0.807, 0.452, 0, right, 0, 0.08, 1.74)
      for (let i = 0; i < 16; i++) {
        b.push(0, 0, 0, (i * TAU) / 16)
        const h = i % 2 ? 0.487 : 0.574
        b.facet(
          i % 2 ? gold : '#f87436',
          [x, 0.374, -0.063],
          [x, h, 0.018],
          [x, 0.374, 0.072],
          0.071,
          0.81,
        )
        if (!b.low)
          b.part('pearl', cream, x, h + 0.037, 0.026, 0.031, 0.047, 0.035, 0, 0, 0, 0, 0.93)
        b.pop()
      }
    }
  })
  const moon = m.piece('Eclipse clock', b => {
    for (const side of [-1, 1]) {
      const x = side * (w + 0.132)
      b.part('disc', '#190e35', x, 0, 0, 0.739, 0.064, 0.739, 0, 0, right, 0.14)
      b.part('rim', '#81547d', x + side * 0.029, 0, 0, 0.731, 0.731, 0.287, 0, right, 0, 0.45)
      for (const [y, z, d] of [
        [0.171, -0.114, 0.144],
        [0.112, 0.153, 0.083],
        [-0.182, 0.104, 0.125],
        [-0.081, -0.144, 0.049],
      ]) {
        b.part('peg', '#402555', x + side * 0.034, y, z, d, 0.016, d, 0, 0, right, 0.19)
      }
    }
  })
  return ({ still, clock, roll, cy }, pools) => {
    const phase = still ? 0.56 : sin(roll * 0.32 + clock * 0.61)
    moon.position.z = 0.192 * phase
    corona.rotation.x = still ? 0 : -roll * 0.52 + clock * 0.156
    m.pulse.value = 0.83 + 0.24 * Math.abs(phase)
    for (const side of [-1, 1])
      pools.add(
        m.root.matrixWorld,
        side,
        side * (w + 0.11),
        -0.316 * cos(roll),
        0.316 * sin(roll),
        tone,
        1.36 * m.pulse.value,
        1.24,
        cy,
      )
  }
}

const fittings = {
  garland: (m, r, w) => lamps(m, 'garland', r, w),
  festoon: (m, r, w) => lamps(m, 'festoon', r, w),
  honey,
  beacon,
  pinwheel,
  crank,
  dial,
  orrery,
  eclipse,
}
const light = {
  garland: 0x42ebbf,
  festoon: 0xff7428,
  honey: 0xff9f22,
  beacon: 0xffda73,
  orrery: 0x6decff,
  eclipse: 0xff8046,
}

// Project the current deck normal onto the axle, as in the contact
// calculation. Turning on a slope changes which end carries the load.
function axleTilt({ s, e, a }) {
  if (!s.grounded || s.support < 0) return s.lean
  const p = a.deck.tilt[s.support]
  const q = e.grade(s.support, s.pressureS)
  if (!p && !q) return s.lean
  const sy = sin(s.yaw),
    cy = cos(s.yaw)
  const sn = sin(s.lean),
    cs = cos(s.lean)
  const cross = p * cy - q * sy
  return Math.atan2(sn + cs * cross, Math.hypot(cs - sn * cross, p * sy + q * cy))
}

// As the wheel tips, the mounting on the loaded side slides into its
// recess. As Mimo steps onto the upper face, the other mount folds away
// too. This follows the motor's pose without changing the contact model.
function retract(node, state, outer, radius) {
  const { tilt } = state
  const sn = Math.abs(sin(tilt)),
    cs = Math.abs(cos(tilt))
  let compression = 0
  const pivot = state.s.halfWidth - 0.015
  if (sn > 0.12) {
    const support = state.reach(Math.atan2(sn, cs))
    const room = (support - radius * cs) / sn
    compression = clamp(outer - room, 0, outer) / (outer + pivot)
  }
  const { deployed } = state
  // Pivot just under the opposite face so its bolts never pull free.
  node.scale.x = 0.16 + deployed * (0.84 - compression)
  node.position.x = Math.sign(sin(tilt)) * pivot * compression * deployed
  node.visible = deployed > 0.001
}

const noExtras = Object.freeze({})
export function wheelEffects(wheel, vm) {
  const pools = lightPools(),
    edge = { value: new R.Vec3() }
  const state = { s: vm.s, reach: vm.e.reach }
  const ink = new R.RGB()
  let mode = null,
    gear = null,
    fitting = null,
    gadget = null
  let stamp,
    options = noExtras,
    previous = NaN,
    lastRun = -1,
    lastOmega = 0,
    braking = 0,
    open = 0
  let lower = false

  function style(key) {
    if (mode === key) return
    if (key != null && !Object.hasOwn(fittings, key)) throw RangeError('Unknown Moonwheel fitting')
    fitting?.dispose()
    fitting = null
    mode = key
    pools.clear()
    ink.set(light[mode] ?? 0)
    edge.value.set(ink.r, ink.g, ink.b)
  }
  function frame(time, config) {
    stamp = time
    options = config ?? noExtras
  }
  function update(actor, pressure, distance) {
    const { s } = vm
    const clock = stamp ?? s.time
    const selected = options.gadget ?? null
    if (selected !== gear) {
      gadget?.dispose()
      gadget = null
      gear = selected
      open = 0
      edge.value.set(ink.r, ink.g, ink.b)
    }
    if (!gear && !mode) return
    const elapsed = clock - previous
    const reset = !Number.isFinite(elapsed) || elapsed < 0 || elapsed > 0.32 || vm.runId !== lastRun
    const dt = reset ? 0 : elapsed
    const still = !!options.reducedMotion
    const omega = clamp(s.spin, -28, 28)
    if (reset || still) braking = 0
    else if (dt > 0) {
      const drag = clamp(((lastOmega - omega) * 0.032) / dt, -0.82, 0.82)
      braking += (drag - braking) * (1 - Math.exp(-dt * 12))
    }
    const target = options.active ? 1 : 0
    if (reset || still) open = target
    else open += (target - open) * (1 - Math.exp(-dt * (target ? 16 : 12)))
    if (Math.abs(target - open) < 0.001) open = target
    previous = clock
    lastRun = vm.runId
    lastOmega = omega
    state.clock = clock
    state.dt = dt
    state.still = still
    state.reset = reset
    state.roll = s.rolling
    state.omega = omega
    state.braking = braking
    state.cy = s.cy
    state.impact = s.impact * clamp(s.touchdown / 32, 0, 1)
    state.tilt = mode || gear === 'flywheel' ? axleTilt(vm) : s.lean
    const unfold = clamp(1 - 2.45 * s.sideStep, 0, 1)
    state.deployed = unfold * unfold * (3 - 2 * unfold)
    state.open = open * open * (3 - 2 * open)
    state.charge = Number.isFinite(options.charge) ? clamp(options.charge, 0, 1) : 0
    lower = pressure >= 2 || distance > (lower ? 7.4 : 9)
    pools.clear()
    if (mode) {
      if (fitting?.low !== lower) {
        fitting?.dispose()
        fitting = rig(wheel, 'Moonwheel · ' + mode, lower)
        fitting.draw = fittings[mode](fitting, s.wheelRadius, s.halfWidth)
      }
      retract(fitting.root, state, s.halfWidth + 0.197, s.wheelRadius * 0.913)
      fitting.root.updateWorldMatrix(true, false)
      if (fitting.root.visible) {
        fitting.draw(state, pools)
        pools.resolve()
        pools.colours[3] *= state.deployed
        pools.colours[7] *= state.deployed
      }
      edge.value.set(ink.r, ink.g, ink.b).multiplyScalar(fitting.pulse.value)
    }
    if (gear) {
      if (gadget?.low !== lower) {
        gadget?.dispose()
        gadget = mountGadget(gear, wheel, actor, vm, lower)
      }
      if (gear === 'flywheel') {
        retract(gadget.root, state, s.halfWidth + 0.585, 0.465)
        // The stabilizer's light transfers to the two rim grooves when
        // the mechanism tucks into the axle for recovery.
        const lamp = (1 - state.deployed) * (0.42 + state.open * 0.95)
        if (!mode) edge.value.set(0, 0, 0)
        edge.value.y += 0.82 * lamp
        edge.value.z += lamp
      }
      gadget.draw(state)
    }
  }
  function dispose() {
    fitting?.dispose()
    gadget?.dispose()
    fitting = gadget = null
    pools.clear()
  }
  return { style, frame, update, dispose, pools, edge }
}
