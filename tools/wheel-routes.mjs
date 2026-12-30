// Desired lines are authored in metres. Only the six steering, balance,
// brake and jump controls reach the motor. Replays use the saved bit masks
// and never set positions, checkpoints or outcomes.
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
export const runs = [
  [
    [0, 0],
    [10, 0],
    [18, 1.9],
    [29, 2.4],
    [37, 1.92],
    [47, 0.1],
    [53, -1.7],
    [64, -1.71],
    [76, 0.2],
    [86, 1.18],
    [91, 1.86],
    [102, 1.59],
    [115, 0],
    [121, 0],
  ],
  [
    [0, 0],
    [11, 0],
    [18, -1.44],
    [24, -2.62],
    [31, -2.07],
    [39, -1.27],
    [46, 0.33],
    [51, 1.31],
    [56, 0.45],
    [58, -0.61],
    [60.2, -0.61],
    [64, 2.44],
    [66.5, 3.15],
    [75, 0.68],
    [79, -0.67],
    [85, -2.5],
    [89, -1.7],
    [92.5, -1.7],
    [94, -2.16],
    [99, -1],
    [107, -0.76],
    [115, -0.7],
    [133, 1.2],
  ],
  [
    [0, 0],
    [9, 0.17],
    [16, 2.6],
    [23, 2.83],
    [27, 2.54],
    [36, 0.06],
    [42, -0.57],
    [55, -2.34],
    [60, -2.51],
    [65, -1.13],
    [70, -0.83],
    [73, -1.05],
    [79, 0.71],
    [89, 1.33],
    [93, 3.61],
    [100, 3.91],
    [106, 2.3],
    [111, 0.37],
    [119, -0.53],
    [131, -1.02],
  ],
  [
    [0, 0],
    [13, 0],
    [20, -2.04],
    [24, -2.59],
    [32, -2.46],
    [38, -2.36],
    [48, -0.41],
    [58, 1.4],
    [63, 2.15],
    [68, 1.31],
    [74, 1.1],
    [80, -0.47],
    [84, -1.03],
    [91, -2.6],
    [99, -2.55],
    [106, -1.72],
    [113, -0.23],
    [119, 1.2],
    [125, 1.84],
    [129, 1.92],
    [142, 0],
    [154, 0],
  ],
]
export function lineAt(plan, s) {
  for (let k = 1; k < plan.length; k++) {
    const [q, y] = plan[k]
    if (q >= s) {
      const [p, x] = plan[k - 1]
      return x + (y - x) * Math.max(0, (s - p) / (q - p))
    }
  }
  return plan.at(-1)[1]
}
// Walk the course definition once and plot a line in metres. Only the test
// driver sees these waypoints. The player runs solely on input masks.
export function survey(
  vm,
  id,
  {
    fast = false,
    lead = 0.425,
    period = 15,
    predict = 0.224,
    tilt = 0.43,
    threshold = 0.115,
    early = 0.0,
    cents = 0.8,
    dodge = 0,
    windup = 39,
    release = 0.12,
  } = {},
) {
  vm.start(id)
  const {
    a: { deck: d, gate: g },
    e,
    s,
  } = vm
  const plan = [],
    jump = []
  const point = (at, x) => {
    const last = plan.at(-1)
    if (last && last[0] === at) last[1] = x
    else plan.push([at, x])
  }
  for (let i = 0; i < s.pieces; i++) {
    const left = d.a[i],
      right = d.b[i]
    const alt = d.effect[i] === 3
    const split = d.effect[i + 1] === 3 && d.a[i + 1] === left
    if ((fast && split) || (!fast && alt)) continue
    const entering = (fast && alt && i > 0 && d.effect[i - 1] !== 3) || (!fast && split)
    const leaving = i > 0 && d.effect[i - 1] === 3 && d.effect[i] !== 3
    if (entering) {
      // Move into the chosen lane before the split. Hold that line through
      // the merge instead of steering at a section of track that is still air.
      const edge = e.lane(i, left) - d.x[i]
      for (let q = plan.length - 1; q >= 0 && plan[q][0] > left - 6.73; q--) {
        const u = (plan[q][0] - left + 6.73) / 6.73
        plan[q][1] += u * (edge - plan[q][1])
      }
    }
    const size = Math.max(2, Math.round((right - left) / 1.77))
    const exit = plan.at(-1)?.[1]
    for (let j = 0; j <= size; j++) {
      const at = left + ((right - left) * j) / size
      let pos = e.lane(i, at) - d.x[i]
      if (leaving) pos += (exit - pos) * Math.max(0, 1 - (at - left) / 7.67)
      for (let k = 0; k < s.gates; k++) {
        if (g.block[k] !== i) continue
        const w = Math.max(0, 1 - Math.abs(at - g.s[k]) / 5.6)
        if (g.kind[k] === 6) pos += (g.x[k] - e.lane(i, g.s[k]) + d.x[i]) * w * cents
        else if (g.kind[k] === 1 || g.kind[k] === 4 || g.kind[k] === 5)
          pos += Math.sign(pos - g.x[k]) * w * dodge
        else if (g.kind[k] === 3 || g.kind[k] === 2)
          pos += Math.sign(pos - g.x[k]) * w * (g.kind[k] === 3 ? 0.85 : 0.78)
      }
      if (d.effect[i] === 4) pos -= Math.sin((j / size) * Math.PI) * d.pull[i] * 0.37
      point(at, pos)
    }
    if (d.launch[i] < 0) {
      const velocity = s.baseSpeed + d.carry[i]
      const run = Math.min(2.23, Math.max(1.37, velocity * 0.79 + d.launch[i] + 0.93))
      jump.push(right - run - early)
    }
  }
  return { plan, jump, lead, period, predict, tilt, threshold, windup, release }
}

export function tape(
  vm,
  id,
  {
    gear = 0,
    plan = runs[id - 1],
    period = id === 2 ? 21 : 20,
    lead = id === 2 ? (gear === 3 ? 0.425 : 0.4) : 0.42,
    predict = 0.224,
    threshold = 0.115,
    bias = 0,
    tilt = 0.43,
    jump = id === 1 ? [100.06] : id === 2 ? [112.46] : id === 4 ? [33.78] : [],
    stop = [],
    windup = 39,
    release = 0.12,
    followFlags = id >= 41,
    trace = false,
  } = {},
) {
  startRide(vm, id, gear)
  const { e, s, a } = vm
  const actions = [],
    marks = [],
    faults = [],
    touches = []
  let cause = -1,
    previous = 0,
    maxLean = 0,
    minMargin = 1e6,
    jumps = 0,
    leapIndex = 0,
    chargeTicks = 0,
    maxSpeed = 0,
    maxGap = 0,
    prevGround = true,
    maxVertical = 0,
    off = 0
  let time = 0
  for (let tick = 0; tick < 6000 && s.phase === 0; tick++) {
    if (tick % period === 0) {
      const target = lineAt(plan, s.cs + Math.max(1.63, s.vs * lead))
      const forecast = s.cx + s.vx * predict + s.slip * 0.08
      const error = target - forecast + bias
      const steer = error > threshold ? 8 : error < -threshold ? 4 : 0
      const balance = s.lean + s.leanV * 0.133
      const lean = balance > tilt ? 16 : balance < -tilt ? 32 : 0
      // Pulse the brake at the red floats just as a player would.
      // Keep reading the road and steering during each braking interval.
      const slow = s.nextSlow < 3.2 && s.vs > s.speedLimit - 0.53
      const brake = slow || stop.some(([a, b]) => tick >= a && tick < b)
      previous = (brake ? 2 : 1) | steer | lean
    }
    // Line up with the takeoff mark, then release the button. Steering
    // remains on its own cadence, just like holding a thumb on Jump.
    previous &= ~64
    if (followFlags) {
      // Hold exactly while the game tells the rider to hold.
      if (e.takeoff() === 1) previous |= 64
    } else if (
      leapIndex < jump.length &&
      (chargeTicks || s.cs >= jump[leapIndex] - s.vs * (windup / 120 - release))
    ) {
      if (chargeTicks < windup) {
        previous |= 64
        chargeTicks++
      } else {
        chargeTicks = 0
        leapIndex++
      }
    }
    const last = actions.at(-1)
    if (last && last[1] === previous) last[0]++
    else actions.push([1, previous])
    const before = s.cy
    e.advance(previous)
    if (s.grounded && s.cs > 0) minMargin = Math.min(minMargin, s.edgeGap)
    if (!s.grounded) off++
    else {
      maxGap = Math.max(maxGap, off)
      off = 0
    }
    if (s.grounded && prevGround) maxVertical = Math.max(maxVertical, Math.abs(s.cy - before))
    prevGround = s.grounded
    maxLean = Math.max(maxLean, Math.abs(s.lean))
    maxSpeed = Math.max(maxSpeed, s.pace)
    if (s.sequence !== cause) {
      cause = s.sequence
      if (s.signal === 2) jumps++
      if ([4, 5].includes(s.signal))
        faults.push([s.clock, +s.cs.toFixed(2), +s.cx.toFixed(2), s.signal, s.marker, s.support])
      if ([1, 3, 7].includes(s.signal)) touches.push([s.clock, s.signal, s.marker])
    }
    if (trace && tick % 30 === 0)
      marks.push([
        s.clock,
        s.support,
        +s.cs.toFixed(2),
        +s.cx.toFixed(2),
        +s.lean.toFixed(3),
        +s.edgeGap.toFixed(2),
        previous,
      ])
  }
  return {
    id,
    ...(gear ? { gear } : {}),
    ticks: s.clock,
    won: s.phase === 2,
    clean: s.clean,
    crumbs: s.crumbs,
    jumps,
    par: s.par,
    short: s.skipPath,
    touches,
    faults,
    maxLean,
    minMargin,
    maxSpeed,
    maxGap,
    maxVertical,
    actions,
    marks,
  }
}
export const motor = () => machine(compileWheel())

// Input cadence and chosen lines for the two sides of each fork.
export const runSettings = {
  7: { period: 12, early: 0.13 },
  17: { lead: 0.33, dodge: 0.24 },
  19: { lead: 0.4, dodge: 0.24 },
  26: { early: 0.13, lead: 0.33, windup: 38, dodge: 0.24 },
  30: { lead: 0.4, dodge: 0.24 },
  31: { lead: 0.34, dodge: 0.46 },
  35: { lead: 0.34, dodge: 0.46 },
  36: { period: 13, early: -0.25 },
  38: { period: 16 },
  40: { period: 12, lead: 0.36 },
  41: { dodge: 0.66 },
  43: { period: 14, lead: 0.36 },
  44: { period: 16, lead: 0.33, dodge: 0.66 },
  47: { lead: 0.33 },
  49: { lead: 0.36, dodge: 0.66 },
  48: { lead: 0.33, dodge: 0.42 },
}
const quickSettings = {
  26: { period: 14 },
  35: { lead: 0.425, dodge: 0.24, release: 0.22 },
  44: { period: 17, lead: 0.4, dodge: 0.66 },
}

// Fitting the hub changes lean through a turn. In these runs the rider
// leads a corner differently to meet the same flag or moving moon.
const gyroLine = {
  25: { lead: 0.36, dodge: 0.66 },
  30: { lead: 0.38, dodge: 0.24 },
  40: { period: 10, lead: 0.33, dodge: 0.66 },
  44: { period: 16, lead: 0.38, dodge: 0.66 },
}

function startRide(vm, id, gear = 0) {
  if (!Number.isInteger(gear) || gear < 0 || gear > 3) throw RangeError('Choose a valid attachment')
  vm.start(id)
  if (gear && !vm.e.equip(gear)) throw Error('Cannot equip a moving wheel')
}

export function delivery(vm, id, fast = false, gear = 0) {
  if (id <= 4) return fast ? shortcut(vm, id, gear) : tape(vm, id, { gear })
  const options = (fast && quickSettings[id]) || runSettings[id]
  let trim = gear === 3 ? gyroLine[id] : undefined
  if (gear === 3 && fast && id === 44) trim = { period: 16, lead: 0.38, dodge: 0.8 }
  const plan = survey(vm, id, { ...options, ...trim, fast })
  if (fast && !vm.s.splits) throw RangeError('This route has no split.')
  return tape(vm, id, { ...plan, gear })
}

export function shortcut(vm, id, gear = 0) {
  let plan = runs[id - 1].slice()
  if (id === 2) {
    plan = plan.filter(([s]) => s < 75 || s > 100)
    plan.push([75, 1.42], [78, 2.33], [96, 2.56], [102, 0.22])
  } else if (id === 3) {
    plan = plan.filter(([s]) => s < 88 || s > 109)
    plan.push([89, -0.29], [91, -0.73], [105, -1.25], [109, -1.4])
  } else throw RangeError('The kitchen and pantry have shortcuts')
  plan.sort((a, b) => a[0] - b[0])
  return tape(
    vm,
    id,
    id === 3 ? { plan, jump: [95.52], gear } : { plan, period: 13, lead: 0.33, gear },
  )
}
export function rehearsals(vm = motor(), gear = 0) {
  return [1, 2, 3, 4]
    .map(level => tape(vm, level, { gear }))
    .concat([2, 3].map(level => shortcut(vm, level, gear)))
}
export function tour(vm = motor(), gear = 0) {
  const rides = rehearsals(vm, gear)
  for (let i = 5; i <= 50; i++) {
    rides.push(delivery(vm, i, false, gear))
    if (vm.s.splits) rides.push(delivery(vm, i, true, gear))
  }
  return rides
}

export function perform(vm, route, onStep = null) {
  startRide(vm, route.id, route.gear)
  const { s, e } = vm
  for (const [count, mask] of route.actions) {
    if (
      !Number.isInteger(count) ||
      count <= 0 ||
      count > 6000 ||
      !Number.isInteger(mask) ||
      mask < 0 ||
      mask > 127
    )
      throw RangeError('Invalid control tape')
    for (let i = 0; i < count; i++) {
      e.advance(mask)
      if (onStep) onStep(vm, mask)
    }
  }
  return {
    stage: s.level,
    ticks: s.result,
    won: s.phase === 2,
    awards: e.awards(),
    crumbs: s.crumbs,
    falls: s.falls,
    bumps: s.bumps,
    shortcut: s.skipPath,
    flags: s.flags,
    finish: s.cs,
  }
}
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vm = motor()
  const routes = tour(vm)
  const details = routes.map(route => {
    const report = perform(vm, route)
    if (
      !report.won ||
      report.awards !== 7 ||
      report.ticks !== route.ticks ||
      report.shortcut !== route.short
    )
      throw Error('Replay mismatch')
    return { ...report, actions: route.actions }
  })
  if (process.argv.includes('--json'))
    console.log(JSON.stringify({ version: 2, hz: 120, routes: details }, null, 2))
  else
    for (const entry of details) {
      const time = (entry.ticks / 120).toFixed(3)
      const lane = entry.shortcut ? 'shortcut' : 'main'
      console.log(
        'Course ' +
          entry.stage +
          ' · ' +
          lane +
          ' · ' +
          time +
          ' s · ' +
          entry.crumbs +
          ' crumbs · ' +
          entry.falls +
          ' falls · ' +
          entry.bumps +
          ' bumps · ' +
          entry.actions.length +
          ' input spans',
      )
    }
}
