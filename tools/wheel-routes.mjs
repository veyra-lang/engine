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
export function tape(
  vm,
  id,
  {
    plan = runs[id - 1],
    period = 20,
    lead = 0.42,
    predict = 0.224,
    threshold = 0.115,
    bias = 0,
    tilt = 0.43,
    jump = id === 4 ? [33.78] : [],
    stop = [],
    trace = false,
  } = {},
) {
  vm.start(id)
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
      const leap = jump.some(q => s.cs >= q && s.cs < q + 1.53) ? 64 : 0
      const brake = stop.some(([a, b]) => tick >= a && tick < b)
      previous = brake ? 2 : 1 | steer | lean | leap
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

export function shortcut(vm, id) {
  let plan = runs[id - 1].slice()
  if (id === 2) {
    plan = plan.filter(([s]) => s < 75 || s > 100)
    plan.push([75, 1.42], [78, 2.33], [96, 2.56], [102, 0.22])
  } else if (id === 3) {
    plan = plan.filter(([s]) => s < 88 || s > 109)
    plan.push([89, -0.29], [91, -0.73], [105, -1.59], [109, -0.13])
  } else throw RangeError('The kitchen and pantry have shortcuts')
  plan.sort((a, b) => a[0] - b[0])
  return tape(vm, id, { plan, jump: id === 3 ? [95.52] : [] })
}
export function rehearsals(vm = motor()) {
  return [1, 2, 3, 4].map(level => tape(vm, level)).concat([2, 3].map(level => shortcut(vm, level)))
}
export function perform(vm, route, onStep = null) {
  vm.start(route.id)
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
  const routes = rehearsals(vm)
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
    console.log(JSON.stringify({ version: 1, hz: 120, routes: details }, null, 2))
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
