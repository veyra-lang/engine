// A player sees the road late, misjudges it a little and sometimes misses a
// beat. All three hands are seeded, so a bad course fails the same way twice.
export function dice(seed) {
  let a = seed >>> 0 || 1
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    bell: () => (next() + next() + next() + next() - 2) * 1.73,
  }
}
// delay: seconds between an event and the hand. aim: metres of error in the
// chosen line. rhythm: seconds between decisions. timing: seconds of error
// on a jump. lapse: chance that one decision is skipped.
export const players = Object.freeze({
  expert: { delay: 0.06, aim: 0.03, rhythm: 0.11, timing: 0.01, lapse: 0 },
  regular: { delay: 0.15, aim: 0.13, rhythm: 0.15, timing: 0.04, lapse: 0.012 },
  newcomer: { delay: 0.23, aim: 0.24, rhythm: 0.2, timing: 0.08, lapse: 0.045 },
})
export function hand(name, seed, hz) {
  const skill = players[name]
  if (!skill) throw RangeError('Unknown player: ' + name)
  const luck = dice(seed)
  const lag = Math.round(skill.delay * hz)
  const memory = []
  let next = 0,
    drift = 0
  return {
    name,
    skill,
    luck,
    lag: skill.delay,
    // Returns what this player believes is happening now.
    see(view) {
      memory.push(view)
      if (memory.length > lag + 1) memory.shift()
      return memory[0]
    },
    forget() {
      memory.length = 0
      next = 0
    },
    ready(tick) {
      if (tick < next) return false
      next = tick + Math.max(1, Math.round(skill.rhythm * hz * (1 + 0.18 * luck.bell())))
      drift += (luck.bell() * skill.aim - drift) * 0.3
      return luck.next() >= skill.lapse
    },
    get drift() {
      return drift
    },
    slip: () => Math.round(luck.bell() * skill.timing * hz),
  }
}
