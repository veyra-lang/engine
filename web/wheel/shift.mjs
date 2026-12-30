// A Night Shift is seven deliveries between dusk and sunrise. The route,
// the house rules and the three choices after each stop come from one seed,
// so everybody rides the same night on the same day.
import { coursesByName } from './records.mjs'

const key = 'moonwheel.shift.v1'
export const hours = [
  'Dusk',
  'Blue hour',
  'Lantern hour',
  'Midnight',
  'Witching hour',
  'Small hours',
  'Sunrise',
]
export const rules = [
  { name: 'House rules', short: 'No surprises', text: 'An ordinary road.' },
  {
    name: 'Low moon',
    short: 'Light gravity',
    text: 'Jumps float. Release early and steer in the air.',
  },
  {
    name: 'Buttered road',
    short: 'Low grip',
    text: 'The wheel slides through turns. Start each one sooner.',
  },
  {
    name: 'Full boil',
    short: 'More speed',
    text: 'The wheel runs hot. Brake before a narrow deck.',
  },
  {
    name: 'Big breeze',
    short: 'Constant wind',
    text: 'Gusts swing from side to side. Lean against them.',
  },
  {
    name: 'Heavy cream',
    short: 'Heavy gravity',
    text: 'Jumps are high and short. Charge to the flags.',
  },
]
export const perks = [
  { id: 1, name: 'Spring heels', text: 'Jumps carry 5% further.' },
  { id: 2, name: 'Honey paws', text: 'A quarter more grip.' },
  { id: 4, name: 'Tail breeze', text: 'Roll 5% faster.' },
  { id: 8, name: 'Long fuse', text: 'Charms last 75% longer.' },
  { id: 16, name: 'Quick wick', text: 'Jump power fills twice as fast.' },
  { id: 32, name: 'Golden rind', text: 'Every coin counts double.' },
  { id: 64, name: 'Moon pull', text: 'Coins drift in from the side.' },
  { id: 128, name: 'Slow thread', text: 'Your streak lasts longer.' },
  { id: 'heart', name: 'Warm milk', text: 'Get one heart back.' },
  { id: 'purse', name: 'Tip jar', text: '30 coins now.' },
]
const full = 3
export const stops = hours.length
// Shape of the night. The numbers name the five chapters.
const climb = [0, 0, 1, 1, 2, 2, 3]

export function dice(seed) {
  let a = (seed ^ 0x9e3779b9) >>> 0
  return n => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % n
  }
}
export function plan(seed, heat = 0) {
  const roll = dice(Math.imul(seed + 1, 2654435761) + heat * 7919)
  const used = new Set()
  const shelf = [1, 2, 3, 4, 5]
  let deck = [],
    last = 0
  return climb.map((tier, stop) => {
    let level
    do level = Math.min(4, tier + (heat > 1 ? 1 : 0)) * 10 + 1 + roll(10)
    while (used.has(level))
    used.add(level)
    // Rules appear from the second stop, on the first one with heat. A
    // shuffled deck prevents the same rule twice in a row.
    const bare = stop === 0 ? heat === 0 : stop === 2 && heat === 0
    if (!deck.length) deck = shelf.slice()
    let rule = 0
    if (!bare) {
      let pick = roll(deck.length)
      if (deck[pick] === last) pick = (pick + 1) % deck.length
      rule = deck.splice(pick, 1)[0]
    }
    last = rule
    return { stop, level, rule, name: coursesByName[level - 1], hour: hours[stop] }
  })
}
export function offers(seed, stop, held, hearts) {
  const roll = dice(Math.imul(seed + 17, 40503) + stop * 104729)
  const pool = perks.filter(
    p => (typeof p.id !== 'number' || !(held & p.id)) && (p.id !== 'heart' || hearts < full),
  )
  return Array.from(
    { length: Math.min(3, pool.length) },
    () => pool.splice(roll(pool.length), 1)[0],
  )
}

const int = (v, hi) => (Number.isSafeInteger(v) && v >= 0 && v <= hi ? v : 0)
export function shiftBook(storage = () => localStorage) {
  let best = { score: 0, stop: 0, heat: 0, nights: 0, wins: 0 }
  try {
    const old = JSON.parse(storage().getItem(key) ?? '{}')
    best = {
      score: int(old.score, 1e9),
      stop: int(old.stop, stops),
      heat: int(old.heat, 3),
      nights: int(old.nights, 1e7),
      wins: int(old.wins, 1e7),
    }
  } catch {}
  let run = null
  function save() {
    try {
      storage().setItem(key, JSON.stringify(best))
    } catch {}
  }
  function begin(seed, heat = 0) {
    heat = Math.min(best.heat, Math.max(0, heat))
    run = {
      seed,
      heat,
      route: plan(seed, heat),
      stop: 0,
      hearts: heat > 2 ? 2 : full,
      perks: 0,
      names: [],
      score: 0,
      coins: 0,
      falls: 0,
      over: false,
      won: false,
    }
    best.nights++
    save()
    return run
  }
  const here = () => run?.route[run.stop]
  // Returns true while the shift can go on.
  function fall() {
    if (!run || run.over) return false
    run.falls++
    run.hearts--
    if (run.hearts <= 0) close(false)
    return !run.over
  }
  function close(won) {
    run.over = true
    run.won = won
    if (won) run.coins += 60 + 30 * run.heat
    run.record = run.score > best.score
    best.score = Math.max(best.score, run.score)
    best.stop = Math.max(best.stop, run.stop + Number(won))
    if (won) {
      best.wins++
      if (run.heat === best.heat) best.heat = Math.min(3, best.heat + 1)
    }
    save()
  }
  function deliver({ flair, coins, seconds, par }) {
    if (!run || run.over) return null
    const time = Math.max(0, Math.round((par - seconds) * 25))
    const gain = flair + time
    run.score += gain
    run.coins += coins + 6 + 2 * run.stop
    if (run.stop === stops - 1) close(true)
    return { gain, time }
  }
  const choices = () => (run && !run.over ? offers(run.seed, run.stop, run.perks, run.hearts) : [])
  function take(id) {
    const perk = choices().find(p => String(p.id) === String(id))
    if (!perk) return false
    if (perk.id === 'heart') run.hearts++
    else if (perk.id === 'purse') run.coins += 30
    else run.perks |= perk.id
    run.names.push(perk.name)
    run.stop++
    return true
  }
  return {
    begin,
    fall,
    deliver,
    choices,
    take,
    here,
    leave() {
      if (run && !run.over) close(false)
      const last = run
      run = null
      return last
    },
    get run() {
      return run
    },
    get best() {
      return best
    },
  }
}
