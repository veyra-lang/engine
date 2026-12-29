// Gadgets follow the actor or axle in world units. The simulation owns the
// charge, active interval and physical effects. The meshes read these values.
import * as R from '@veyra-lang/engine/render'
import { clamp, TAU } from './kit.mjs'
import { frame, rig } from './wheel-metal.mjs'

const brass = '#eeb464',
  gold = '#ffd276',
  bronze = '#925131',
  gunmetal = '#292337'
const red = '#e94434',
  blue = '#116d82',
  cream = '#fff0c3',
  foam = '#8affde'
const right = Math.PI / 2,
  sin = Math.sin,
  cos = Math.cos
const sides = [-1, 1]

function pack(b) {
  b.part('tile', '#523241', 0, 0, 0.068, 0.328, 0.271, 0.193, 0, 0, 0, 0.12)
  b.part('tile', blue, 0, 0.013, 0.046, 0.33, 0.222, 0.175, 0, 0, 0, 0.14)
  for (const side of sides) {
    b.part('tile', bronze, 0.097 * side, 0, 0.044, 0.035, 0.254, 0.186)
    b.part('box', gold, 0.097 * side, -0.04, -0.048, 0.053, 0.071, 0.016, 0, 0, 0, 0.81)
  }
}

// A panel has a main fold along its centre and a scallop at the outer edge.
// The radius and drop follow one fixed spoke length as the collar opens.
function canopy(b) {
  const count = 10,
    step = TAU / count
  const bands = b.low ? [0, 0.74, 0.87, 1] : [0, 0.21, 0.48, 0.74, 0.87, 0.94, 1]
  function point(index, radius, half) {
    const a = step * (index + (half ? 0.5 : 0))
    const fold = half ? 1 : 0.985
    return [
      sin(a) * radius * fold,
      -Math.pow(radius, 1.58) * (half ? 0.946 : 1),
      cos(a) * radius * fold,
    ]
  }
  for (let i = 0; i < count; i++) {
    const paper = i % 2 ? '#ffcd72' : '#f34332'
    const shade = i % 2 ? '#fff5cd' : '#ff7161'
    for (let j = 1; j < bands.length; j++) {
      const r = bands[j],
        prev = bands[j - 1]
      const a = point(i, prev, false),
        b0 = point(i, prev, true),
        c = point(i + 1, prev, false)
      const d = point(i, r, false),
        e = point(i, r, true),
        f = point(i + 1, r, false)
      const lit = r === 0.87 ? cream : r === 1 ? red : paper
      const shadow = r === 0.87 ? cream : r === 1 ? '#bd2738' : shade
      b.facet(lit, a, d, e)
      b.facet(shadow, b0, e, f)
      if (prev) {
        b.facet(lit, a, e, b0)
        b.facet(shadow, b0, f, c)
      }
      b.rod(gold, ...a, ...d, 0.015, 0.59)
      if (!b.low && r === 1) {
        b.rod('#ffc75a', ...d, ...e, 0.027, 0.41)
        b.rod('#ffc75a', ...e, ...f, 0.027, 0.41)
        b.part('pearl', gold, ...d, 0.046, 0.105, 0.046, 0, 0, 0, 0.79)
      }
    }
    if (!b.low) {
      // The centre fold carries a little rice-grain print.
      const a = point(i, 0.59, true)
      b.part('pearl', cream, ...a, 0.082, 0.046, 0.082, 0, 0, 0, 0.104)
    }
  }
}

function parasol(m) {
  m.piece('Bamboo holster', b => {
    pack(b)
    b.part('peg', bronze, 0, 0.044, -0.061, 0.093, 0.376, 0.093, 0, 0, 0, 0.47)
    b.part('peg', gold, 0, 0.188, -0.061, 0.106, 0.041, 0.106, 0, 0, 0, 0.81)
  })
  const mast = new R.Group()
  m.root.add(mast)
  mast.position.z = -0.061
  const pole = m.piece(
    'Telescopic stem',
    b => {
      b.part('peg', '#dea55f', 0, 0.5, 0, 0.043, 1, 0.043, 0, 0, 0, 0.25)
      b.part('peg', gold, 0, 0.715, 0, 0.056, 0.034, 0.056, 0, 0, 0, 0.8)
    },
    0,
    mast,
  )
  const paper = m.piece('Ten folded paper panels', canopy, 0, mast)
  paper.castShadow = !m.low
  const tip = m.piece(
    'Parasol finial',
    b => {
      b.part('peg', blue, 0, 0.008, 0, 0.116, 0.093, 0.116, 0, 0, 0, 0.26)
      b.part('ball', gold, 0, 0.064, 0, 0.086, 0.093, 0.086, 0, 0, 0, 0.8)
    },
    0,
    mast,
  )
  const spokes = m.piece(
    'Sliding umbrella stays',
    b => {
      const count = m.low ? 5 : 10
      for (let i = 0; i < count; i++) {
        const a = (TAU * i) / count
        b.rod('#c5813f', 0, 0, 0, sin(a), 1, cos(a), 0.019, 0.69)
      }
      b.part('disc', gunmetal, 0, 0, 0, 0.14, 0.12, 0.14, 0, 0, 0, 0.64)
    },
    0,
    mast,
  )
  return ({ open, still, clock, s }) => {
    const angle = 0.103 + open * 1.065
    const radius = 1.106 * sin(angle),
      depth = 1.106 * cos(angle)
    const wind = still ? 0 : 0.012 * open * sin(2.07 * clock)
    const height = 1.18 + open * 0.728 + wind
    mast.rotation.set(
      -0.31 + open * 0.331 + wind,
      0,
      -0.256 * (1 - open) - open * clamp(s.bodyLean * 0.49, -0.13, 0.13),
    )
    tip.position.y = paper.position.y = pole.scale.y = height
    paper.scale.set(radius, depth, radius)
    const collar = height - depth * 0.81
    spokes.position.y = collar
    spokes.scale.set(0.466 * radius, height - 0.466 ** 1.58 * depth - collar, 0.466 * radius)
  }
}

function magnet(m) {
  m.piece('Double-stitched magnet pouch', pack)
  const arm = new R.Group()
  m.root.add(arm)
  const anchor = m.piece('Hinged yoke', b => {
    b.part('peg', brass, 0, 0, -0.5, 0.061, 1, 0.061, right, 0, 0, 0.83)
    b.part('peg', blue, 0, 0, -0.3, 0.092, 0.52, 0.092, right, 0, 0, 0.31)
  })
  m.piece(
    'Horseshoe magnet',
    b => {
      const bow = R.torus(0.232, 0.072, b.low ? 6 : 9, b.low ? 14 : 22, Math.PI)
      b.part(bow, red, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0.45)
      bow.dispose()
      b.part('pearl', gold, 0, 0.216, 0.053, 0.095, 0.095, 0.095, 0, 0, 0, 0.64)
      for (const side of sides) {
        const x = 0.232 * side
        b.part('disc', red, x, -0.093, 0, 0.144, 0.19, 0.144, 0, 0, 0, 0.48)
        b.part('disc', gold, x, -0.154, 0, 0.154, 0.034, 0.154, 0, 0, 0, 0.82)
        b.part('tile', cream, x, -0.244, 0, 0.151, 0.148, 0.152, 0, 0, 0, 0.78, 0.096)
        b.part('box', side < 0 ? red : blue, x, -0.245, -0.077, 0.091, 0.022, 0.008)
        if (side < 0) b.part('box', red, x, -0.245, -0.077, 0.022, 0.091, 0.008)
        b.part(
          'box',
          side < 0 ? '#ff613a' : '#5adcff',
          x,
          -0.317,
          0,
          0.13,
          0.012,
          0.132,
          0,
          0,
          0,
          0.13,
          0.98,
        )
      }
    },
    0,
    arm,
  )
  const field = m.piece(
    'Magnetic arcs',
    b => {
      const divisions = b.low ? 8 : 14
      for (const side of sides) {
        let prev
        for (let i = 0; i <= divisions; i++) {
          const a = (i * Math.PI) / divisions
          const v = [
            0.232 * cos(a),
            -0.32 - (0.14 + 0.047 * side) * sin(a),
            -(0.21 + side * 0.146) * sin(a),
          ]
          if (prev) b.rod(side < 0 ? '#ff6e38' : '#4df5e0', ...prev, ...v, 0.012, 0.16, 1.36)
          prev = v
        }
      }
    },
    0,
    arm,
  )
  const filings = m.low
    ? null
    : m.piece(
        'Gold filings',
        b => {
          b.part('pearl', gold, 0, 0, 0, 0.036, 0.048, 0.036, 0, 0, 0, 0.6, 0.81)
        },
        6,
        arm,
      )
  return ({ open, charge, clock, still }) => {
    const reach = 0.17 + 0.439 * open
    const size = 0.68 + 0.41 * open
    const bob = still ? 0 : open * sin(clock * 3.4) * 0.058
    arm.position.set(0, 0.162 - reach * 0.12, -reach)
    const rise = arm.position.y + 0.205 * size - 0.109
    anchor.position.set(0, 0.109, -0.026)
    anchor.scale.z = Math.hypot(reach - 0.026, rise)
    anchor.rotation.x = Math.atan2(rise, reach - 0.026)
    arm.rotation.z = bob
    arm.scale.setScalar(size)
    m.pulse.value = 0.27 + 0.59 * charge + 0.66 * open
    field.visible = open > 0.086
    field.scale.z = 0.02 + 0.98 * open
    if (filings) {
      filings.visible = field.visible
      if (!filings.visible) return
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1
        const t = (i / 6 + (still ? 0 : clock * 1.42)) % 1
        const radius = Math.max(0.001, sin(Math.PI * t) * open)
        const u = (1 - t) * open
        filings.setMatrixAt(
          i,
          frame(
            side * (0.232 + u * 0.36),
            -0.32 - u * 0.4,
            -u * 0.37,
            0.16,
            0,
            side * t,
            radius,
            radius,
            radius,
          ),
        )
      }
      filings.instanceMatrix.needsUpdate = true
    }
  }
}

function flywheel(m, vm) {
  const w = vm.s.halfWidth
  const supports = m.piece('Brass spindle', b => {
    b.part('disc', gunmetal, 0, 0, 0, 0.112, 2 * (w + 0.26), 0.112, 0, 0, right, 0.53)
    for (const side of sides) {
      b.part('disc', gold, side * (w + 0.158), 0, 0, 0.199, 0.037, 0.199, 0, 0, right, 0.78)
    }
  })
  const gimbals = m.piece(
    'Levelling rings',
    b => {
      b.part('curl', blue, 0, 0, 0, 0.762, 0.762, 0.516, 0, right, 0, 0.59)
      for (const dir of sides) {
        b.part('rim', gold, 0.025 * dir, 0, 0, 0.744, 0.744, 0.29, 0, right, 0, 0.81)
        b.part('pearl', gold, 0, 0.336 * dir, 0, 0.125, 0.11, 0.129, 0, 0, 0, 0.82)
        for (let j = 0; j < 3; j++) {
          b.push(0, 0, 0, j * 0.22 - 0.22)
          b.part('tile', foam, 0, 0, dir * 0.327, 0.093, 0.047, 0.119, 0, 0, 0, 0.14, 0.95)
          b.pop()
        }
      }
    },
    2,
  )
  const rotors = m.piece(
    'Counter-rotating weights',
    b => {
      b.part('disc', gold, 0, 0, 0, 0.161, 0.161, 0.161, 0, 0, right, 0.77)
      for (const dir of sides)
        b.part('pearl', '#d12c20', dir * 0.071, 0, 0, 0.085, 0.097, 0.097, 0, 0, 0, 0.42)
      for (let i = 0; i < 3; i++) {
        b.push(0, 0, 0, (i * TAU) / 3)
        b.part('tile', brass, 0, 0.15, 0, 0.053, 0.235, 0.058, 0, 0, 0, 0.83)
        b.part('tile', '#c73a22', 0, 0.211, 0, 0.096, 0.083, 0.192, 0, 0, 0, 0.61)
        b.part('tile', '#ffaf3d', 0, 0.231, 0, 0.103, 0.057, 0.118, 0, 0, 0, 0.42, 0.68)
        b.pop()
      }
    },
    2,
  )
  const cage = m.piece(
    'Deploying stabilizer hoops',
    b => {
      b.part('curl', gunmetal, 0, 0, 0, 0.899, 0.899, 0.313, 0, right, 0, 0.69)
      for (const dir of sides) {
        b.part('rim', foam, 0.018 * dir, 0, 0, 0.837, 0.837, 0.179, 0, right, 0, 0.28, 1)
        b.part('peg', brass, 0, 0.374 * dir, 0, 0.051, 0.092, 0.051, 0, 0, 0, 0.84)
      }
    },
    2,
  )
  let spin = 0
  return ({ open, charge, dt, reset, still, s, omega }) => {
    if (reset || still) spin = 0
    else spin = (spin + (1.99 + Math.abs(omega) * 0.691 + open * 10.8) * dt) % TAU
    const tilt = clamp(s.lean, -1, 1) * (0.106 + 0.39 * open)
    const span = w + 0.229 + 0.139 * open
    supports.scale.x = 1 + 0.24 * open
    cage.visible = open > 0.08
    for (let i = 0; i < 2; i++) {
      const side = sides[i]
      const bearing = frame(span * side, 0, 0, 0, 0, -tilt)
      gimbals.setMatrixAt(i, bearing)
      if (cage.visible) {
        const k = 0.78 + 0.22 * open
        cage.setMatrixAt(i, frame(span * side, 0, 0, 0, -0.372 * open * side, -tilt, k, k, k))
      }
      // Local X spins inside a gimbal whose plane follows the stabilizer.
      rotors.setMatrixAt(
        i,
        frame(span * side, 0, 0, 0, 0, -tilt).multiply(turn.makeRotationX(side * spin)),
      )
    }
    m.pulse.value = 0.04 + 0.29 * charge + open * 1.21
    if (cage.visible) cage.instanceMatrix.needsUpdate = true
    gimbals.instanceMatrix.needsUpdate = rotors.instanceMatrix.needsUpdate = true
  }
}

const turn = new R.Mat4()
const make = { parasol, magnet, flywheel }

export function mountGadget(key, wheel, actor, vm, low) {
  const carrier = key === 'flywheel' ? wheel.parent : actor
  if (!Object.hasOwn(make, key) || !carrier) throw RangeError('Unknown Moonwheel gadget')
  const m = rig(carrier, 'Mimo · ' + key, low)
  const move = make[key](m, vm)
  if (carrier === actor) m.root.scale.setScalar(1 / vm.s.actorScale)
  return {
    ...m,
    draw(state) {
      if (carrier === actor) {
        const { pelvisX, pelvisY, pelvisZ } = vm.s
        m.root.position.set(pelvisX, pelvisY + 0.054, pelvisZ - 0.216)
      }
      move(state)
    },
  }
}
