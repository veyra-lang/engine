// Style records, the best tape of each course and the postcard album.
// Kept apart from the coin ledger: losing this file never costs a coin.
import { decode } from './tape.mjs'
import { coursesByName } from './records.mjs'

const key = 'moonwheel.style.v1'
const courses = coursesByName.length
export const flourishes = [
  '',
  'Perfect landing',
  'Long jump',
  'Close call',
  'Edge ride',
  'Coin streak',
  'Sprint',
  'Moon crumb',
  'Great save',
  'Shell block',
  'Double perfect',
]
export const ranks = ['Plain', 'Bronze', 'Silver', 'Gold', 'Moonlight']

const card = (id, name, text, goal, read, coins) => ({ id, name, text, goal, read, coins })
export const postcards = [
  card('first', 'Greetings from the Market', 'Finish your first delivery', 1, t => t.rides, 10),
  card('ten', 'Regular customer', 'Finish 10 rides', 10, t => t.rides, 25),
  card('hundred', 'Part of the furniture', 'Finish 100 rides', 100, t => t.rides, 150),
  card('spot', 'Dead centre', 'Make 25 perfect landings', 25, t => t.count[1] + t.count[10], 30),
  card('spots', 'Soft paws', 'Make 200 perfect landings', 200, t => t.count[1] + t.count[10], 120),
  card('wings', 'No floor, no problem', 'Make 50 long jumps', 50, t => t.count[2], 50),
  card('close', 'That olive has hands', 'Skim past 25 hazards', 25, t => t.count[3], 50),
  card('edge', 'Living on the rind', 'Make 20 edge rides', 20, t => t.count[4], 60),
  card('double', 'Encore', 'Land two in a row, 10 times', 10, t => t.count[10], 60),
  card('save', 'Never in doubt', 'Stand back up 10 times', 10, t => t.count[8], 30),
  card('block', 'Hard shell', 'Block 10 hits with a shell', 10, t => t.count[9], 40),
  card('flow4', 'Warm butter', 'Reach a ×4 streak', 4, t => t.flow, 20),
  card('flow6', 'On a roll', 'Reach a ×6 streak', 6, t => t.flow, 50),
  card('flow8', 'Full moon', 'Reach a ×8 streak', 8, t => t.flow, 120),
  card('gold', 'Good as gold', 'Earn gold style on 5 courses', 5, t => t.gold, 80),
  card('moon', 'Moonlight sonata', 'Earn Moonlight style', 1, t => t.moon, 100),
  card('moons', 'The whole orchestra', 'Earn Moonlight on 10 courses', 10, t => t.moon, 400),
  card('rival', 'After you', 'Beat a rival', 1, t => t.rivals, 20),
  card('rivals', 'Sorry, was that yours?', 'Beat 25 rivals', 25, t => t.rivals, 120),
  card('guest', 'A friendly wager', 'Beat a ride from a link', 1, t => t.guests, 40),
  card('night', 'Night owl', 'Reach stop 4 on a Night Shift', 4, t => t.stop, 50),
  card('dawn', 'Bread is ready', 'Ride a whole Night Shift until sunrise', 1, t => t.dawns, 150),
  card('dawns', 'Union hours', 'See five sunrises', 5, t => t.dawns, 400),
  card('streak', 'A week of mornings', 'Keep a 7-day streak', 7, t => t.streak, 200),
]
const int = (v, hi) => (Number.isSafeInteger(v) && v >= 0 && v <= hi ? v : 0)
const fields = ['rides', 'flow', 'rivals', 'guests', 'stop', 'dawns', 'streak']
export function rankOf(vm, score) {
  let rank = 0
  for (let i = 1; i <= 4; i++) if (score >= vm.e.flairLine(i)) rank = i
  return rank
}

export function ledger(storage = () => localStorage) {
  let old = {}
  try {
    old = JSON.parse(storage().getItem(key) ?? '{}') ?? {}
  } catch {}
  const rows = Array.from({ length: courses }, (_, i) => {
    const row = old.rows?.[i]
    return {
      flair: int(row?.flair, 1e7),
      rank: int(row?.rank, 4),
      tape: typeof row?.tape === 'string' && row.tape.length < 48000 ? row.tape : '',
    }
  })
  const totals = Object.fromEntries(fields.map(k => [k, int(old.totals?.[k], 1e8)]))
  totals.count = Array.from({ length: 11 }, (_, i) => int(old.totals?.count?.[i], 1e8))
  const found = new Set(
    (Array.isArray(old.cards) ? old.cards : []).filter(id => postcards.some(c => c.id === id)),
  )
  const view = () => ({
    ...totals,
    gold: rows.filter(r => r.rank >= 3).length,
    moon: rows.filter(r => r.rank >= 4).length,
  })
  function save() {
    const pack = () => JSON.stringify({ rows, totals, cards: [...found] })
    try {
      storage().setItem(key, pack())
      return true
    } catch {
      // Tapes are the only large part. Give them up before the scores.
      try {
        for (const row of rows) row.tape = ''
        storage().setItem(key, pack())
      } catch {}
      return false
    }
  }
  function stampCards() {
    const now = view(),
      fresh = postcards.filter(c => !found.has(c.id) && c.read(now) >= c.goal)
    for (const c of fresh) found.add(c.id)
    return fresh
  }
  return {
    rows,
    get totals() {
      return view()
    },
    has: id => found.has(id),
    get cards() {
      return found.size
    },
    progress: c => Math.min(c.goal, c.read(view())),
    tapeFor(level) {
      const ride = decode(rows[level - 1].tape)
      return ride && ride.level === level ? ride : null
    },
    keep(level, tape) {
      rows[level - 1].tape = tape
    },
    ride({ level, won, flair, rank, count, flow, beat, guest }) {
      const row = rows[level - 1],
        record = won && flair > row.flair
      if (won) {
        totals.rides++
        row.flair = Math.max(row.flair, flair)
        row.rank = Math.max(row.rank, rank)
        if (beat) totals.rivals++
        if (beat && guest) totals.guests++
      }
      totals.flow = Math.max(totals.flow, flow)
      for (let i = 1; i < 11; i++) totals.count[i] += int(count[i], 1e5)
      const fresh = stampCards()
      save()
      return { record, fresh }
    },
    note(extra) {
      for (const [name, value] of Object.entries(extra))
        totals[name] = name === 'dawns' ? totals.dawns + value : Math.max(totals[name], value)
      const fresh = stampCards()
      save()
      return fresh
    },
    save,
  }
}
