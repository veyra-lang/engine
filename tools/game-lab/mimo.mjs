import { machine, hz } from '../../web/wheel/runtime.mjs'
import { compileWheel } from '../../web/wheel/compile.mjs'
import { coursesByName } from '../../web/wheel/records.mjs'
import { delivery, lineAt, runSettings, runs, survey } from '../wheel-routes.mjs'

const names = [
  '',
  'perfect',
  'flight',
  'close',
  'edge',
  'coins',
  'dash',
  'crumb',
  'save',
  'block',
  'rhythm',
]
export function open() {
  const vm = machine(compileWheel())
  const e = vm.e,
    s = vm.s
  const lines = new Map()
  function road(level) {
    if (!lines.has(level)) {
      const plan = survey(vm, level, { dodge: 0.4, ...runSettings[level] })
      lines.set(level, { ...plan, plan: runs[level - 1] ?? plan.plan })
    }
    return lines.get(level)
  }
  return {
    id: 'mimo',
    title: 'Mimo & the Moonwheel',
    levels: coursesByName.map((name, i) => ({ id: i + 1, name })),
    chapters: 10,
    // A ride ends at the bell, or after this many trips back to a flag.
    patience: 12,
    solve(level) {
      const run = delivery(vm, level)
      return { won: run.won, falls: s.falls, seconds: s.result / hz, rank: e.flairRank() }
    },
    play(level, hand, { rule = 0, perks = 0 } = {}) {
      const { plan, lead } = road(level)
      vm.start(level)
      if (rule || perks) e.houseRules(rule, perks)
      const events = [],
        falls = []
      let mask = 1,
        hold = 0,
        cue = 0,
        wait = 0,
        seen = 0,
        coins = 0,
        crumbs = 0,
        gone = 0,
        presses = 0,
        kinds = 0
      const limit = 180 * hz
      let tick = 0
      for (; tick < limit && s.phase !== 2; tick++) {
        if (s.phase === 1) {
          // Hands come off the keys during the fall.
          if (!gone++) {
            falls.push({ at: s.cs, t: tick / hz, why: s.fallReason })
            if (falls.length > this.patience) break
          }
          e.advance(1)
          if (s.phase === 0) {
            hand.forget()
            mask = 1
            hold = cue = wait = gone = 0
          }
          continue
        }
        const view = hand.see({
          cs: s.cs,
          cx: s.cx,
          vx: s.vx,
          vs: s.vs,
          slip: s.slip,
          lean: s.lean,
          leanV: s.leanV,
          cue: e.takeoff(),
          slow: s.nextSlow,
          limit: s.speedLimit,
        })
        if (hand.ready(tick)) {
          const late = Math.min(0.2, hand.lag)
          const at = view.cs + view.vs * late
          const x = view.cx + view.vx * (late + 0.2) + view.slip * 0.08
          const error =
            lineAt(plan, at + Math.max(1.6, view.vs * Math.min(lead, 0.4))) - x + hand.drift
          const lean = view.lean + view.leanV * (0.12 + late * 0.8)
          const slow = view.slow - view.vs * late < 3.2 && view.vs > view.limit - 0.5
          const last = mask
          mask =
            (slow ? 2 : 1) |
            (error > 0.13 ? 8 : error < -0.13 ? 4 : 0) |
            (lean > 0.38 ? 16 : lean < -0.38 ? 32 : 0)
          if (mask !== last) {
            presses++
            kinds |= mask
          }
        }
        // The game asks to hold, then to let go. Each reply is a little early
        // or a little late.
        if (view.cue !== cue) {
          cue = view.cue
          wait = Math.max(0, hand.slip())
          if (cue === 1) presses++
        }
        if (wait) wait--
        else hold = cue === 1 ? 64 : 0
        if (hold) kinds |= 64
        e.advance(mask | hold)
        const t = tick / hz
        if (s.flairSerial !== seen) {
          seen = s.flairSerial
          events.push([t, names[s.flairKind]])
        }
        if (s.pocket !== coins) {
          coins = s.pocket
          events.push([t, 'coin'])
        }
        if (s.crumbs !== crumbs) {
          crumbs = s.crumbs
          events.push([t, 'moon'])
        }
        if (s.signal === 2 && s.sequence !== this.cause) events.push([t, 'jump'])
        this.cause = s.sequence
      }
      return {
        won: s.phase === 2,
        seconds: tick / hz,
        length: s.finishS,
        reached: s.phase === 2 ? 1 : e.courseDone(),
        falls,
        events,
        presses,
        moves: [1, 2, 4, 8, 16, 32, 64].filter(k => kinds & k).length,
        score: s.flair,
        rank: s.phase === 2 ? e.flairRank() : 0,
        stars: [1, 2, 4].filter(k => e.awards() & k).length,
      }
    },
  }
}
