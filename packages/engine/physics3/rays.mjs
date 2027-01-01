import { variantBytes } from '../app/binary.mjs'
// An isolated, reusable query snapshot. The world remains the owner of
// all game state, including live p3Ray scratch, contacts and replay hashes.
import { instantiate } from '@veyra-lang/veyra'
import { orderByCentre } from '../render/hierarchy.mjs'
import { kernels } from './ray-bytes.mjs'

const cache = new Map()
const all = 0x7fffffff
function program(n) {
  const size = n <= 256 ? 256 : n <= 2048 ? 2048 : 16384
  if (!cache.has(size)) cache.set(size, new WebAssembly.Module(variantBytes(kernels, size)))
  return instantiate(cache.get(size))
}

function vector(v) {
  if (!v || v.length !== 3) throw TypeError('Expected a three-component vector.')
  for (let i = 0; i < 3; i++)
    if (!Number.isFinite(v[i]) || Math.abs(v[i]) > 1e6) throw RangeError('Invalid ray component.')
}

export function createRayIndex(world) {
  const vm = world?.vm,
    source = vm?.arrays,
    g = vm?.exports
  const n = source?.['p3Body.x']?.length
  if (!Number.isInteger(n) || n < 2 || n > 16384 || !g?.p3High || typeof g.p3Ray !== 'function')
    throw TypeError('Expected a Veyra 3D physics world.')
  const { arrays: a, exports: e } = program(n)
  const compound = Boolean(source['p3Mount.host'])
  const lanes = []
  for (const [name, dest] of Object.entries(a)) {
    if (!name.startsWith('p3Body.') && !name.startsWith('p3Mount.')) continue
    if (!compound && name.startsWith('p3Mount.')) continue
    if (!compound && name.startsWith('p3Body.q')) continue
    const lane = source[name]
    if (!lane || lane.length !== n || lane.constructor !== dest.constructor)
      throw TypeError('Missing or incompatible ray source ' + name)
    lanes.push([dest, lane])
  }
  if (!compound) a['p3Mount.ordinal'].fill(-1)
  const px = a['p3Body.x'],
    py = a['p3Body.y'],
    pz = a['p3Body.z']
  const alive = a['p3Body.alive']
  const bytes = e.memory.buffer.byteLength
  let high = 1,
    tick = 0,
    cost = 0,
    rebuilds = 0,
    captures = 0
  function reorder() {
    const count = e.qCount.value
    if (count) {
      const centres = new Float64Array(6 * count)
      for (let k = 0; k < count; k++) {
        const i = a.qShapes[k],
          j = 6 * k
        centres[j] = centres[j + 3] = px[i]
        centres[j + 1] = centres[j + 4] = py[i]
        centres[j + 2] = centres[j + 5] = pz[i]
      }
      const ids = orderByCentre(centres, count)
      if (!ids) throw RangeError('The world has non-finite shape centres.')
      for (let k = 0; k < count; k++) a.qOrder[k] = a.qShapes[ids[k]]
    }
    cost = e.qRefit()
    rebuilds++
  }
  function refresh() {
    high = g.p3High.value
    if (high < 1 || high > n) throw RangeError('Invalid world size.')
    for (const [dest, lane] of lanes) dest.set(lane)
    if (e.qCollect(high) || !captures) reorder()
    else if (e.qRefit() > cost * 2) reorder()
    tick = g.p3Tick.value
    captures++
  }
  function options(reach, layers, skip) {
    if (!Number.isFinite(reach) || reach < 0 || reach > 1e6) throw RangeError('Invalid ray reach.')
    if (!Number.isInteger(layers) || layers < 0 || layers > all)
      throw RangeError('Invalid ray layers.')
    if (!Number.isInteger(skip) || skip < 0 || skip >= high || (skip !== 0 && alive[skip] !== 1))
      throw RangeError('Expected an existing body in this ray snapshot.')
  }
  refresh()
  return Object.freeze({
    get stats() {
      return {
        tick,
        shapes: e.qCount.value,
        planes: e.qPlaneCount.value,
        bytes,
        captures,
        rebuilds,
      }
    },
    refresh,
    ray(origin, direction, { reach = 1000, layers = all, skip = 0 } = {}) {
      vector(origin)
      vector(direction)
      options(reach, layers, skip)
      const body = e.qRay(
        origin[0],
        origin[1],
        origin[2],
        direction[0],
        direction[1],
        direction[2],
        reach,
        layers,
        skip,
      )
      if (body < 0) return null
      const part = e.p3HitPart.value
      return {
        body,
        ...(part >= 0 ? { part } : {}),
        distance: e.p3HitDistance.value,
        point: [e.p3HitX.value, e.p3HitY.value, e.p3HitZ.value],
        normal: [e.p3HitNX.value, e.p3HitNY.value, e.p3HitNZ.value],
      }
    },
    scan(rays, { reach = 1000, layers = all, skip = 0, out } = {}) {
      options(reach, layers, skip)
      if (!(rays instanceof Float32Array) || rays.length % 6)
        throw TypeError('Provide six Float32 values per ray.')
      const count = rays.length / 6
      if (out !== undefined) {
        if (!(out instanceof Float32Array) || out.length !== count * 9)
          throw TypeError('Provide nine Float32 output values per ray.')
        if (
          out.buffer === rays.buffer &&
          rays.byteOffset < out.byteOffset + out.byteLength &&
          out.byteOffset < rays.byteOffset + rays.byteLength
        )
          throw RangeError('Ray input and output must not overlap.')
      }
      // Validate the entire input before writing anything to the caller.
      for (let i = 0; i < rays.length; i++)
        if (!(Math.abs(rays[i]) <= 1e6)) throw RangeError('Invalid ray component.')
      out ??= new Float32Array(count * 9)
      const chunk = a.qIn.length / 6
      for (let i = 0; i < count; i += chunk) {
        const take = Math.min(chunk, count - i)
        a.qIn.set(rays.subarray(i * 6, (i + take) * 6))
        e.qScan(take, reach, layers, skip)
        out.set(take === chunk ? a.qOut : a.qOut.subarray(0, take * 9), i * 9)
      }
      return out
    },
  })
}
