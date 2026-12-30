import { locations, trips } from './places.mjs'
import { bakers, rounds } from './skins.mjs'

const key = 'moonwheel.v2'
const previous = 'moonwheel.v1'
export const coursesByName = locations.slice(0, 4).concat(trips.map(trip => trip.name))
const courses = coursesByName.length
const storageLimit = 999999999
const hours = 86400 * 120
const safe = (v, limit) => (Number.isSafeInteger(v) && v >= 0 && v <= limit ? v : 0)
const choice = (v, limit) => Number.isInteger(v) && v >= 0 && v < limit
const catalog = { baker: bakers, cheese: rounds }
const types = Object.keys(catalog)
const validItem = (kind, id) => Object.hasOwn(catalog, kind) && choice(id, catalog[kind].length)
const owned = (data, kind, id) => validItem(kind, id) && (id < 4 || data[kind].has(id))
export const lookId = (baker, cheese) => baker * rounds.length + cheese
export const lookFromId = id => ({
  baker: Math.floor(id / rounds.length),
  cheese: id % rounds.length,
})
export const dayNumber = () => Math.floor(Date.now() / 86400000)
export const specialCourse = (day = dayNumber()) =>
  1 + ((((day * 17 + 19) % courses) + courses) % courses)
export const goals = ['Three moon crumbs', 'Beat the clock', 'No falls or bumps']
export const format = n =>
  Math.floor(n / 120) +
  '.' +
  Math.floor(((n % 120) * 100) / 120)
    .toString()
    .padStart(2, '0')

function record(old) {
  const best = safe(old?.best, hours)
  return {
    best,
    times: Array.from({ length: 4 }, (_, id) =>
      safe(old?.times?.[id] ?? (!id && !Array.isArray(old?.times) ? best : 0), hours),
    ),
    tricks: safe(old?.tricks, 7),
    stamps: safe(old?.stamps, 7),
    rides: safe(old?.rides, 999999),
    shortcut: old?.shortcut === true,
    perfect: old?.perfect === true,
    rush: safe(old?.rush, hours),
    purse: safe(old?.purse, 9999),
    splits:
      Array.isArray(old?.splits) && best ? old.splits.slice(0, 16).map(n => safe(n, best)) : [],
  }
}

// A local result can predate the current coin ledger or have been earned
// out of order. Only a recorded delivery opens the following island.
// A chapter choice, last-viewed number and shared look carry no progress.
export function delivered(row) {
  return row.best > 0 || row.rides > 0 || row.rush > 0 || row.times.some(n => n > 0)
}
export function reach(rows) {
  let n = rows.length
  while (n > 0 && !delivered(rows[n - 1])) n--
  return Math.min(courses, n + 1)
}

function unpack(src, legacy = false) {
  const saved = src && typeof src === 'object' && !Array.isArray(src) ? src : {}
  const rows = Array.from({ length: courses }, (_, j) => record(saved.rows?.[j]))
  const settings = {
    gear: choice(saved.gear, 4) ? saved.gear : 0,
    sound: saved.sound !== false,
    music: saved.music !== false,
    rival: saved.rival !== false,
    sky: choice(saved.sky, 7) ? saved.sky : -1,
    chat: saved.chat !== false,
    quality: ['auto', 'fast', 'sharp'].includes(saved.quality) ? saved.quality : 'auto',
    motion: saved.motion !== false,
  }
  const wallet = {
    coins: legacy ? 0 : safe(saved.coins, storageLimit),
    earned: legacy ? 0 : safe(saved.earned, storageLimit),
    lastDaily: legacy ? 0 : safe(saved.lastDaily, 1e7),
  }
  const style = {},
    collection = {}
  for (const kind of types) {
    const list = legacy ? [] : saved.unlocked?.[kind]
    const keep = (Array.isArray(list) ? list : []).filter(id => validItem(kind, id) && id >= 4)
    collection[kind] = new Set(keep)
    style[kind] = owned(collection, kind, saved[kind]) ? saved[kind] : 0
  }
  const savedPairs = Array.isArray(saved.favorites) ? saved.favorites : []
  const favorites = new Set(
    savedPairs
      .filter(v => choice(v, legacy ? 16 : bakers.length * rounds.length))
      .map(v => (legacy ? lookId(Math.floor(v / 4), v % 4) : v)),
  )
  const last = typeof saved.last === 'number' && choice(saved.last - 1, courses) ? saved.last : 1
  return { rows, style, settings, collection, favorites, wallet, last }
}

// Local, cosmetic-only purchases. The stored amount is never used to change
// speed, balance, geometry or rewards. A failed write leaves a playable session.
export function records(storage = () => localStorage, { cost, day = dayNumber } = {}) {
  function read(failSafe = true) {
    try {
      const data = storage()
      const now = data.getItem(key)
      if (now !== null && now !== undefined) {
        const decoded = JSON.parse(now)
        if (decoded?.version === 2) return unpack(decoded)
        // Older local builds stored just this shape.
        if (decoded?.version === undefined && decoded?.rows) return unpack(decoded, true)
      }
      return unpack(JSON.parse(data.getItem(previous) ?? '{}'), true)
    } catch {
      return failSafe ? unpack(null) : null
    }
  }
  const state = read()
  const { rows, settings, style, collection, favorites, wallet } = state
  let persisted = true,
    lastReceipt = null
  const completed = new WeakMap()
  function canRide(n) {
    return Number.isInteger(n) && n >= 1 && n <= reach(rows)
  }
  function price(kind, id) {
    if (!validItem(kind, id)) return -1
    if (owned(collection, kind, id)) return 0
    const value = cost?.(catalog[kind][id].tier)
    return Number.isSafeInteger(value) && value > 0 ? value : -1
  }
  // Refresh ownership and currency before a non-financial save. A second
  // open window must not undo a purchase when it changes the sound setting.
  function save() {
    reloadWallet()
    return persist()
  }
  function persist() {
    const unlocked = Object.fromEntries(types.map(k => [k, [...collection[k]]]))
    try {
      storage().setItem(
        key,
        JSON.stringify({
          version: 2,
          rows,
          ...settings,
          ...style,
          ...wallet,
          unlocked,
          favorites: [...favorites],
          last: state.last,
        }),
      )
      persisted = true
    } catch {
      persisted = false
    }
    return persisted
  }
  function reloadWallet() {
    if (!persisted) return
    const next = read(false)
    if (!next) {
      persisted = false
      return
    }
    for (const kind of types) for (const id of next.collection[kind]) collection[kind].add(id)
    Object.assign(wallet, next.wallet)
    for (const [index, row] of next.rows.entries()) {
      const local = rows[index]
      if (row.best && (!local.best || row.best < local.best)) {
        local.best = row.best
        local.splits = row.splits
      }
      if (row.rush && (!local.rush || row.rush < local.rush)) local.rush = row.rush
      for (let id = 0; id < 4; id++) {
        const t = row.times[id]
        if (t && (!local.times[id] || t < local.times[id])) local.times[id] = t
      }
      local.tricks |= row.tricks
      local.stamps |= row.stamps
      local.perfect ||= row.perfect
      local.shortcut ||= row.shortcut
      local.rides = Math.max(local.rides, row.rides)
      local.purse = Math.max(local.purse, row.purse)
    }
  }
  function purchase(kind, id) {
    if (!validItem(kind, id)) return { ok: false, reason: 'invalid' }
    reloadWallet()
    const amount = price(kind, id)
    if (amount === 0) return { ok: true, already: true, cost: 0 }
    if (amount < 0) return { ok: false, reason: 'invalid' }
    if (wallet.coins < amount) return { ok: false, reason: 'funds', missing: amount - wallet.coins }
    wallet.coins -= amount
    collection[kind].add(id)
    persist()
    return { ok: true, cost: amount, stored: persisted }
  }
  function quote(pair) {
    const paid = []
    let total = 0
    for (const kind of types) {
      const id = pair?.[kind],
        amount = price(kind, id)
      if (amount < 0) return null
      if (amount > 0) {
        paid.push({ kind, id, name: catalog[kind][id].name, cost: amount })
        total += amount
      }
    }
    return { paid, total }
  }
  function buyLook(pair, expected) {
    reloadWallet()
    const due = quote(pair)
    if (!due) return { ok: false, reason: 'invalid' }
    const { paid, total } = due
    if (total !== expected) return { ok: false, reason: 'changed' }
    if (wallet.coins < total) return { ok: false, reason: 'funds', missing: total - wallet.coins }
    for (const { kind, id } of paid) collection[kind].add(id)
    wallet.coins -= total
    for (const kind of types) style[kind] = pair[kind]
    persist()
    return { ok: true, cost: total, stored: persisted }
  }
  function wear(pair) {
    if (!types.every(k => owned(collection, k, pair?.[k]))) return false
    for (const kind of types) style[kind] = pair[kind]
    save()
    return true
  }
  function win(vm, { rush = false, splits = [] } = {}) {
    const s = vm.s
    if (
      s.phase !== 2 ||
      !safe(s.result, hours) ||
      !choice(s.level - 1, courses) ||
      (rush && !s.clean)
    )
      return false
    if (completed.has(vm) && completed.get(vm) === vm.runId) return false
    reloadWallet()
    if (!canRide(s.level)) return false
    const previouslyOpen = reach(rows)
    completed.set(vm, vm.runId)
    const rec = rows[s.level - 1]
    const date = day()
    const daily = date > wallet.lastDaily && s.level === specialCourse(date)
    const bits = vm.e.awards()
    const fresh = bits & ~rec.stamps
    const first = !rec.rides
    const id = choice(s.attachment, 4) ? s.attachment : 0
    const stamp = id && vm.e.gearStamp() === 1 << (id - 1) ? 1 << (id - 1) : 0
    const newTrick = !!(stamp & ~rec.tricks)
    rec.tricks |= stamp
    if (!rec.times[id] || s.result < rec.times[id]) rec.times[id] = s.result
    const pay = vm.e.calculatePay(first, rec.stamps, rush, daily) + (newTrick ? 12 : 0)
    const better = !rec.best || s.result < rec.best
    const prior = rec.best
    if (better) {
      rec.best = s.result
      rec.splits = splits.slice(0, 16).map(t => safe(t, rec.best))
    }
    if (rush && (!rec.rush || rec.rush > s.result)) rec.rush = s.result
    if (daily) wallet.lastDaily = date
    rec.stamps |= bits
    rec.rides = Math.min(999999, rec.rides + 1)
    rec.perfect ||= bits === 7
    rec.shortcut ||= s.skipPath
    rec.purse = Math.max(rec.purse, s.pocket)
    wallet.coins = Math.min(storageLimit, wallet.coins + pay)
    wallet.earned = Math.min(storageLimit, wallet.earned + pay)
    state.last = s.level
    lastReceipt = {
      opened: reach(rows) > previouslyOpen ? previouslyOpen + 1 : 0,
      newTrick,
      first,
      prior,
      pay,
      fresh,
      daily,
      rush,
      coins: s.pocket,
      combo: s.combo,
      landings: s.cleanLandings,
    }
    persist()
    return better
  }
  // Errands, postcards and night shifts pay into the same purse.
  function deposit(amount) {
    if (!safe(amount, 100000)) return 0
    reloadWallet()
    wallet.coins = Math.min(storageLimit, wallet.coins + amount)
    wallet.earned = Math.min(storageLimit, wallet.earned + amount)
    persist()
    return amount
  }
  function travel(n) {
    if (canRide(n)) state.last = n
  }
  return {
    rows,
    settings,
    style,
    collection,
    favorites,
    wallet,
    get stored() {
      return persisted
    },
    canRide,
    get frontier() {
      return reach(rows)
    },
    get last() {
      return Math.min(state.last, reach(rows))
    },
    get receipt() {
      return lastReceipt
    },
    get daily() {
      return specialCourse(day())
    },
    get dailyReady() {
      return day() > wallet.lastDaily
    },
    get total() {
      return types.reduce((n, k) => n + collection[k].size + 4, 0)
    },
    has: (kind, id) => owned(collection, kind, id),
    price,
    purchase,
    quote,
    buyLook,
    wear,
    save,
    win,
    deposit,
    reloadWallet,
    travel,
  }
}
