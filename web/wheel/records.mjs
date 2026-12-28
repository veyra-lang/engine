const key = 'moonwheel.v1'
const courses = 4
function fresh() {
  return { best: 0, stamps: 0, rides: 0, shortcut: false }
}
const safe = (v, limit) => (Number.isInteger(v) && v >= 0 && v <= limit ? v : 0)
export function records(storage = () => localStorage) {
  let saved = {}
  try {
    saved = JSON.parse(storage().getItem(key) ?? '{}') ?? {}
  } catch {}
  const rows = Array.from({ length: courses }, (_, j) => {
    const rec = saved.rows?.[j]
    if (!rec) return fresh()
    return {
      best: safe(rec.best, 86400 * 120),
      stamps: safe(rec.stamps, 7),
      rides: safe(rec.rides, 999999),
      shortcut: rec.shortcut === true,
    }
  })
  const settings = {
    sound: saved.sound === true,
    chat: saved.chat !== false,
    quality: ['auto', 'fast', 'sharp'].includes(saved.quality) ? saved.quality : 'auto',
    motion: saved.motion !== false,
  }
  const style = { baker: safe(saved.baker, 3), cheese: safe(saved.cheese, 3) }
  const favorites = new Set(
    (Array.isArray(saved.favorites) ? saved.favorites : []).filter(
      n => Number.isInteger(n) && n >= 0 && n <= 15,
    ),
  )
  function save() {
    try {
      storage().setItem(
        key,
        JSON.stringify({ rows, ...settings, ...style, favorites: [...favorites] }),
      )
      return true
    } catch {
      return false
    }
  }
  function win(vm) {
    const s = vm.s
    if (s.phase !== 2 || s.result < 1) return false
    const rec = rows[s.level - 1]
    const better = rec.best === 0 || s.result < rec.best
    if (better) rec.best = s.result
    rec.stamps |= vm.e.awards()
    rec.rides = Math.min(999999, rec.rides + 1)
    rec.shortcut ||= s.skipPath
    save()
    return better
  }
  return { rows, win, settings, style, favorites, save }
}
export const coursesByName = [
  'Morning Market',
  'Copper Kitchen',
  'Clockwork Pantry',
  'Cloud Crossing',
]
export const goals = ['Three moon crumbs', 'Beat the clock', 'No falls or bumps']
export const format = n =>
  Math.floor(n / 120) +
  '.' +
  Math.floor(((n % 120) * 100) / 120)
    .toString()
    .padStart(2, '0')
