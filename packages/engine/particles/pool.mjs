import { variantBytes } from '../app/binary.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { variants } from './bytes.mjs'
const programs = new Map()
export const counts = Object.keys(variants).map(Number)
export const integer = (n, min, max) => {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw RangeError('Invalid count, seed or tick range.')
  return n
}
export function scalar(x, min, max) {
  if (!Number.isFinite(x) || x < min || x > max) throw RangeError('Invalid particle parameter.')
  return x
}
function vec(v, max = 1000) {
  if (v?.length !== 3) throw TypeError('Provide a three-component vector.')
  return [scalar(v[0], -max, max), scalar(v[1], -max, max), scalar(v[2], -max, max)]
}
function color(n) {
  if (typeof n === 'string' && /^#[a-f0-9]{6}$/i.test(n)) n = parseInt(n.slice(1), 16)
  integer(n, 0, 0xffffff)
  return [(n >>> 16) / 255, ((n >>> 8) & 255) / 255, (n & 255) / 255]
}
const defaults = {
  origin: [0, 0, 0],
  radius: 0.08,
  velocity: [0, 4, 0],
  spread: 1.4,
  gravity: [0, -9.81, 0],
  drag: 0.3,
  center: [0, 0, 0],
  pull: 0,
  spin: 0,
  floor: null,
  bounce: 0.55,
  size: 0.035,
  opacity: 0.75,
  streak: 0,
  low: '#e66812',
  high: '#f7eac3',
}
export function settings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw TypeError('Expected emitter options.')
  for (const k of Object.keys(input))
    if (!Object.hasOwn(defaults, k)) throw TypeError('Unknown emitter option ' + k)
  const s = { ...defaults, ...input }
  s.origin = vec(s.origin, 100000)
  s.velocity = vec(s.velocity)
  s.gravity = vec(s.gravity)
  s.center = vec(s.center, 100000)
  const args = [
    ...s.origin,
    scalar(s.radius, 0, 1000),
    ...s.velocity,
    scalar(s.spread, 0, 1000),
    ...s.gravity,
    Math.exp(-scalar(s.drag, 0, 120) / 120),
    ...s.center,
    scalar(s.pull, -1000, 1000),
    scalar(s.spin, -1000, 1000),
    s.floor === null ? -1e8 : scalar(s.floor, -100000, 100000),
    scalar(s.bounce, 0, 1),
  ]
  const style = {
    streak: scalar(s.streak, 0, 0.2),
    size: scalar(s.size, 0.00001, 1000),
    opacity: scalar(s.opacity, 0, 1),
    low: color(s.low),
    high: color(s.high),
  }
  return { s, args, style }
}
export function spawn(vm, rows, style, seed, life, burst, nozzles = 0) {
  let x = seed >>> 0
  const random = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296
  const a = vm.arrays
  for (let i = 0; i < rows; i++) {
    const u = random(),
      v = 2 * random() - 1,
      tint = random()
    // A continuous ring or several discrete streams. Compensate the
    // per-particle speed multiplier so the stream keeps its silhouette.
    const phi =
      nozzles > 0 ? (2 * Math.PI * (i % nozzles)) / nozzles + (u - 0.5) * 0.15 : 2 * Math.PI * u
    const y = nozzles === 0 ? v : v * 0.09
    const side = Math.sqrt(1 - y * y) * (nozzles === 0 ? 1 : (0.9 + 0.2 * random()) / (0.5 + tint))
    const length = Math.max(2, Math.round(life * 120 * (0.6 + 0.4 * random())))
    a['spark.life'][i] = length
    a['spark.age'][i] = burst ? 0 : Math.floor(random() * length)
    a['spark.tint'][i] = tint
    a['spark.dx'][i] = side * Math.cos(phi)
    a['spark.dy'][i] = y
    a['spark.dz'][i] = side * Math.sin(phi)
  }
  for (const [j, key] of ['x', 'y', 'z'].entries()) {
    const position = a['spark.' + key],
      v = a['spark.v' + key],
      dir = a['spark.d' + key],
      tone = a['spark.tint']
    for (let i = 0; i < rows; i++) {
      position[i] = style.origin[j] + dir[i] * style.radius * (0.3 + 0.7 * tone[i])
      v[i] = style.velocity[j] + dir[i] * style.spread * (0.5 + tone[i])
    }
  }
}

export function createPool(capacity) {
  if (!programs.has(capacity)) {
    const data = variantBytes(variants, capacity)
    programs.set(capacity, new WebAssembly.Module(data))
  }
  return instantiate(programs.get(capacity))
}
