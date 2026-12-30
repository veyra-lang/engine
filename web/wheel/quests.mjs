// Three small errands a day, chosen from the calendar and never from a
// server. Missing a day costs nothing already earned. One rest day a week
// keeps a streak alive.
const key = 'moonwheel.errands.v1'
export const errands = [
  { id: 'coins', text: n => 'Pick up ' + n + ' coins', goals: [60, 90, 140], read: r => r.coins },
  { id: 'deliver', text: n => 'Deliver to ' + n + ' islands', goals: [2, 3, 5], read: r => r.won },
  {
    id: 'perfect',
    text: n => 'Land ' + n + ' jumps dead centre',
    goals: [4, 6, 10],
    read: r => r.count[1] + r.count[10],
  },
  { id: 'flight', text: n => 'Make ' + n + ' long jumps', goals: [3, 5, 8], read: r => r.count[2] },
  {
    id: 'close',
    text: n => 'Skim past ' + n + ' hazards',
    goals: [2, 4, 6],
    read: r => r.count[3],
  },
  {
    id: 'edge',
    text: n => 'Ride the edge ' + n + ' times',
    goals: [1, 2, 3],
    read: r => r.count[4],
  },
  {
    id: 'dash',
    text: n => 'Hold a sprint ' + n + ' times',
    goals: [2, 3, 5],
    read: r => r.count[6],
  },
  { id: 'crumbs', text: n => 'Find ' + n + ' moon crumbs', goals: [6, 9, 12], read: r => r.crumbs },
  {
    id: 'flow',
    text: n => 'Reach a ×' + n + ' streak',
    goals: [4, 6, 8],
    read: r => r.flow,
    best: true,
  },
  {
    id: 'style',
    text: n => 'Score ' + n.toLocaleString('en-US') + ' style in one ride',
    goals: [1200, 2000, 3000],
    read: r => r.flair,
    best: true,
  },
  {
    id: 'clean',
    text: n => 'Finish ' + n + ' rides without a scratch',
    goals: [1, 2, 3],
    read: r => Number(r.won && r.clean),
  },
  {
    id: 'rival',
    text: n => 'Beat a rival ' + (n === 1 ? 'once' : n + ' times'),
    goals: [1, 2, 3],
    read: r => Number(!!r.beat),
  },
  {
    id: 'night',
    text: n => 'Reach stop ' + n + ' on a Night Shift',
    goals: [2, 4, 6],
    read: r => r.stop,
    best: true,
  },
]
const pay = [20, 30, 45]
const byId = new Map(errands.map(e => [e.id, e]))
const int = (v, hi) => (Number.isSafeInteger(v) && v >= 0 && v <= hi ? v : 0)

// A small mixer with a full period. Every browser draws the same three.
export function draw(day, nights = true) {
  let seed = Math.imul(day ^ 0x5bd1e995, 0x27d4eb2d) >>> 0 || 1
  const next = n => {
    seed ^= seed << 13
    seed >>>= 0
    seed ^= seed >>> 17
    seed ^= seed << 5
    seed >>>= 0
    return seed % n
  }
  const pool = errands.filter(e => nights || e.id !== 'night')
  return [0, 1, 2].map(level => {
    const [e] = pool.splice(next(pool.length), 1)
    return { id: e.id, level, goal: e.goals[level], pay: pay[level], text: e.text(e.goals[level]) }
  })
}
export const chestFor = streak => 40 + 10 * Math.min(7, Math.max(1, streak))

export function errandBook(
  storage = () => localStorage,
  { day = () => Math.floor(Date.now() / 86400000), nights = () => true } = {},
) {
  let state = {
    nights: false,
    day: 0,
    have: [0, 0, 0],
    paid: 0,
    streak: 0,
    last: 0,
    rest: 0,
    longest: 0,
  }
  try {
    const old = JSON.parse(storage().getItem(key) ?? '{}')
    state = {
      nights: old.nights === true,
      day: int(old.day, 1e7),
      have: [0, 1, 2].map(i => int(old.have?.[i], 1e6)),
      paid: int(old.paid, 15),
      streak: int(old.streak, 1e5),
      last: int(old.last, 1e7),
      rest: int(old.rest, 1e7),
      longest: int(old.longest, 1e5),
    }
  } catch {}
  function save() {
    try {
      storage().setItem(key, JSON.stringify(state))
    } catch {}
  }
  function turn() {
    const now = day()
    if (state.day !== now) {
      state.day = now
      // The list is fixed for the day, even if the shift opens at noon.
      state.nights = nights()
      state.have = [0, 0, 0]
      state.paid = 0
    }
    return now
  }
  // A single missed day is forgiven once every seven days.
  function alive(now = day()) {
    const away = now - state.last
    return state.last > 0 && (away <= 1 || (away === 2 && now - state.rest >= 7))
  }
  function today() {
    turn()
    return draw(state.day, state.nights).map((e, i) => ({
      ...e,
      have: Math.min(e.goal, state.have[i]),
      done: state.have[i] >= e.goal,
    }))
  }
  // Returns what this ride completed. The caller owns the purse.
  function finish(ride) {
    const now = turn()
    const fresh = []
    let coins = 0
    today().forEach((e, i) => {
      const rule = byId.get(e.id)
      const got = Math.max(0, Math.floor(rule.read(ride)) || 0)
      state.have[i] = rule.best ? Math.max(state.have[i], got) : state.have[i] + got
      if (state.have[i] >= e.goal && !(state.paid & (1 << i))) {
        state.paid |= 1 << i
        coins += e.pay
        fresh.push(e.text)
      }
    })
    let chest = 0
    if ((state.paid & 7) === 7 && !(state.paid & 8)) {
      state.paid |= 8
      if (alive(now)) {
        if (now - state.last === 2) state.rest = now
        state.streak++
      } else state.streak = 1
      state.last = now
      state.longest = Math.max(state.longest, state.streak)
      chest = chestFor(state.streak)
      coins += chest
    }
    save()
    return { fresh, coins, chest, streak: state.streak }
  }
  return {
    today,
    finish,
    get streak() {
      return alive() || state.last === day() ? state.streak : 0
    },
    get longest() {
      return state.longest
    },
    get complete() {
      turn()
      return (state.paid & 8) !== 0
    },
  }
}
