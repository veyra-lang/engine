// A tape stores what the hands did, never where the wheel went. The motor
// turns the same tape into the same ride, so a few hundred bytes in a link
// are enough to race someone on the other side of the world.
import { controls as K } from './runtime.mjs'

const FINE = 40
const LANES = 81
const limit = 120 * 240
const version = 1
const clip = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const quantize = v => Math.round(clip(Number(v) || 0, -1, 1) * FINE)

// Codes below 256 are button masks. Larger codes carry the analog controls
// in steps of 1/40. Live input goes through the same rounding as playback.
export function analog(throttle, steer, lean, brake, jump) {
  const t = Math.max(0, quantize(throttle)),
    b = Math.max(0, quantize(brake))
  return (
    256 +
    Number(!!jump) +
    2 * (t + 41 * (b + 41 * (quantize(steer) + FINE + LANES * (quantize(lean) + FINE))))
  )
}
// Two commands take no time: a jump to the last flag and a released jump
// after a pause. They use masks that hands cannot hold.
export const RETRY = 255
export const RELEASE = 254
const instant = code => code === RETRY || code === RELEASE
export function feed(engine, code) {
  if (code === RETRY) return engine.retry()
  if (code === RELEASE) return engine.cancelJump()
  if (code < 256) return engine.advance(code)
  let n = code - 256
  const jump = n % 2 === 1
  n = Math.floor(n / 2)
  const t = n % 41
  n = Math.floor(n / 41)
  const b = n % 41
  n = Math.floor(n / 41)
  const steer = (n % LANES) - FINE
  const lean = Math.floor(n / LANES) - FINE
  engine.drive(t / FINE, steer / FINE, lean / FINE, b / FINE, jump)
}
const highest = analog(1, 1, 1, 1, true)

export function recorder() {
  let runs = [],
    ticks = 0
  return {
    push(code) {
      const last = runs.at(-1)
      if (last && last[1] === code) last[0]++
      else runs.push([1, code])
      if (!instant(code)) ticks++
    },
    clear() {
      runs = []
      ticks = 0
    },
    get runs() {
      return runs
    },
    get ticks() {
      return ticks
    },
  }
}

function varint(out, n) {
  while (n >= 128) {
    out.push((n % 128) | 128)
    n = Math.floor(n / 128)
  }
  out.push(n)
}
const text = bytes => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.slice(i, i + 4096))
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function encode(ride) {
  const out = [version]
  for (const n of [ride.level, ride.gear, ride.rule, ride.perks, ride.baker, ride.cheese])
    varint(out, n)
  varint(out, ride.result)
  // Most steps repeat a small set of commands. Name each once.
  const names = [...new Set(ride.runs.map(run => run[1]))]
  varint(out, names.length)
  for (const code of names) varint(out, code)
  varint(out, ride.runs.length)
  for (const [count, code] of ride.runs) {
    varint(out, count)
    varint(out, names.indexOf(code))
  }
  return text(out)
}

// Links come from strangers. Refuse anything that is not a short, complete
// tape before a single step reaches the motor.
export function decode(value) {
  if (typeof value !== 'string' || value.length > 48000 || !/^[\w-]+$/.test(value)) return null
  let bytes
  try {
    bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c =>
      c.charCodeAt(0),
    )
  } catch {
    return null
  }
  let at = 0
  function next(max) {
    let n = 0,
      scale = 1
    for (;;) {
      if (at >= bytes.length || scale > 2 ** 42) throw RangeError('Short tape')
      const b = bytes[at++]
      n += (b & 127) * scale
      if (b < 128) break
      scale *= 128
    }
    if (n > max) throw RangeError('Out of range')
    return n
  }
  try {
    if (next(255) !== version) return null
    const ride = {
      level: next(50),
      gear: next(3),
      rule: next(5),
      perks: next(255),
      baker: next(39),
      cheese: next(39),
      result: next(limit * 4),
    }
    if (ride.level < 1 || ride.result < 1) return null
    const names = Array.from({ length: next(20000) }, () => next(highest))
    const count = next(20000)
    const runs = []
    let ticks = 0
    for (let i = 0; i < count; i++) {
      const n = next(limit)
      const id = next(names.length - 1)
      ticks += n
      if (n < 1 || ticks > limit) return null
      runs.push([n, names[id]])
    }
    if (at !== bytes.length) return null
    return { ...ride, runs, ticks }
  } catch {
    return null
  }
}

// Start with the recorded house rules, equipment and wheel.
export function rig(vm, ride) {
  vm.start(ride.level)
  if (ride.gear) vm.e.equip(ride.gear)
  if (ride.rule || ride.perks) vm.e.houseRules(ride.rule, ride.perks)
}

export function player(vm, ride) {
  let run = 0,
    used = 0
  rig(vm, ride)
  function skip() {
    while (run < ride.runs.length && used >= ride.runs[run][0]) {
      run++
      used = 0
    }
  }
  return {
    step() {
      while (run < ride.runs.length) {
        const code = ride.runs[run][1]
        feed(vm.e, code)
        used++
        skip()
        if (!instant(code)) return true
      }
      vm.e.advance(0)
      return false
    },
    get done() {
      return run >= ride.runs.length
    },
  }
}

// Replay the whole tape once. A claimed time that the motor cannot
// reproduce never becomes a rival.
export function survey(vm, ride) {
  const reel = player(vm, ride)
  const road = []
  while (!reel.done && road.length < limit) {
    reel.step()
    if (vm.s.phase === 2) break
    // A retry goes back. Keep the furthest point so the search stays ordered.
    road.push(Math.max(vm.s.cs, road.at(-1) ?? 0))
  }
  return {
    valid: vm.s.phase === 2 && vm.s.result === ride.result,
    done: vm.s.phase === 2,
    result: vm.s.result,
    flair: vm.s.flair,
    road: Float32Array.from(road),
  }
}

export const fromMasks = (level, actions, result, extra = {}) => ({
  level,
  gear: 0,
  rule: 0,
  perks: 0,
  baker: 0,
  cheese: 0,
  result,
  runs: actions.map(([count, mask]) => [count, mask & ~K.retry]),
  ...extra,
})
