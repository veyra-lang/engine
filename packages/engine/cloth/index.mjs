import { variantBytes } from '../app/binary.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { clothKernel } from './source.mjs'
import { programs } from './bytes.mjs'
import { stateParts, saveState, loadState, stateHash } from '../app/state.mjs'
import { Geometry, DynamicDrawUsage } from '../render/geometry.mjs'

function integer(x, lo, hi) {
  if (!Number.isSafeInteger(x) || x < lo || x > hi)
    throw RangeError('Expected an integer from ' + lo + ' to ' + hi + '.')
  return x
}
const vector = v => {
  if (
    !v ||
    v.length !== 3 ||
    ![v[0], v[1], v[2]].every(x => Number.isFinite(x) && Math.abs(x) <= 10000)
  )
    throw RangeError('Use a finite XYZ vector.')
  return [v[0], v[1], v[2]]
}
function settings(input = {}) {
  const values = {
    columns: 19,
    rows: 13,
    width: 2,
    height: 1.5,
    origin: [-1, 2, 0],
    horizontal: false,
    mass: 1,
    hz: 60,
    substeps: 2,
    iterations: 5,
    drag: 1,
    stretch: 0.000001,
    shear: 0.000005,
    bend: 0.0005,
    gravity: [0, -9.81, 0],
  }
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(key => !Object.hasOwn(values, key))
  )
    throw TypeError('Unexpected cloth option.')
  Object.assign(values, input)
  const {
    columns,
    rows,
    width,
    height,
    origin,
    horizontal,
    mass,
    hz,
    substeps,
    iterations,
    drag,
    stretch,
    shear,
    bend,
    gravity,
  } = values
  integer(rows, 2, 512)
  integer(columns, 2, 512)
  integer(rows * columns, 4, 16384)
  integer(hz, 10, 480)
  integer(substeps, 1, 16)
  integer(iterations, 1, 64)
  if (
    typeof horizontal !== 'boolean' ||
    ![width, height, mass, drag, stretch, shear, bend].every(Number.isFinite) ||
    width < 0.01 ||
    width > 1000 ||
    height < 0.01 ||
    height > 1000 ||
    mass < 0.001 ||
    mass > 10000 ||
    drag < 0 ||
    drag > 500 ||
    [stretch, shear, bend].some(x => x < 0 || x > 100)
  )
    throw RangeError('Choose valid cloth lengths, mass, drag and compliance.')
  return { ...values, origin: vector(origin), gravity: vector(gravity) }
}
export function clothSource(logic = '', limits = {}) {
  if (
    typeof logic !== 'string' ||
    !limits ||
    typeof limits !== 'object' ||
    Array.isArray(limits) ||
    Object.keys(limits).some(key => key !== 'points')
  )
    throw TypeError('Expected Veyra rules and an optional point limit.')
  const points = integer(limits.points ?? 4096, 4, 16384)
  return clothKernel.replace('const CL_POINTS = 4096', 'const CL_POINTS = ' + points) + '\n' + logic
}
export function bindCloth(vm) {
  const { exports: e, arrays: a } = vm
  if (!e.clStep || !a['clPoint.x']) throw TypeError('Choose a Veyra cloth program.')
  const capacity = a['clPoint.x'].length
  const point = i => integer(i, 0, e.clCount.value - 1)
  const pieces = stateParts(vm),
    snapshots = new WeakMap()
  const lanes = Object.freeze(
    Object.fromEntries(['x', 'y', 'z', 'vx', 'vy', 'vz', 'im'].map(k => [k, a['clPoint.' + k]])),
  )
  const position = i => [lanes.x[point(i)], lanes.y[i], lanes.z[i]]
  let geometry,
    cols = 0,
    rows = 0
  function dispose() {
    geometry?.dispose()
    geometry = undefined
  }
  function surface() {
    const w = e.clColumns.value,
      h = e.clRows.value
    if (!w || !h) throw Error('Initialize the cloth before drawing it.')
    if (!geometry || cols !== w || rows !== h) {
      dispose()
      cols = w
      rows = h
      const uv = new Float32Array(w * h * 2),
        indices = new Uint16Array((w - 1) * (h - 1) * 6)
      let at = 0
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x
          uv[2 * i] = x / (w - 1)
          uv[2 * i + 1] = 1 - y / (h - 1)
          if (!x || !y) continue
          indices[at++] = i - w - 1
          indices[at++] = i - 1
          indices[at++] = i - w
          indices[at++] = i - w
          indices[at++] = i - 1
          indices[at++] = i
        }
      geometry = new Geometry({ positions: new Float32Array(w * h * 3), uv, indices })
      geometry.attributes.position.setUsage(DynamicDrawUsage)
    }
    const p = geometry.attributes.position
    for (let i = 0, k = 0; i < w * h; i++) {
      p.array[k++] = lanes.x[i]
      p.array[k++] = lanes.y[i]
      p.array[k++] = lanes.z[i]
    }
    p.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.attributes.normal.setUsage(DynamicDrawUsage)
    return geometry
  }
  return {
    vm,
    capacity,
    lanes,
    get count() {
      return e.clCount.value
    },
    get columns() {
      return e.clColumns.value
    },
    get rows() {
      return e.clRows.value
    },
    get tick() {
      return e.clTick.value
    },
    get hash() {
      return stateHash(vm, pieces)
    },
    reset(options) {
      const {
        columns,
        rows,
        width,
        height,
        origin,
        horizontal,
        mass,
        hz,
        substeps,
        iterations,
        drag,
        stretch,
        shear,
        bend,
        gravity,
      } = settings(options)
      if (columns * rows > capacity) throw RangeError('Cloth point capacity exceeded.')
      if (
        !e.clReset(columns, rows, ...origin, width, height, mass, horizontal) ||
        !e.clConfigure(hz, substeps, iterations, drag, stretch, shear, bend) ||
        !e.clAcceleration(...gravity)
      )
        throw Error('Rejected cloth configuration.')
      if (
        geometry &&
        (cols !== columns || e.clRows.value !== geometry.attributes.position.count / cols)
      )
        dispose()
    },
    position,
    pin(i, at = position(i)) {
      if (!e.clPin(point(i), ...vector(at))) throw RangeError('Invalid pin.')
    },
    release(i) {
      e.clRelease(point(i))
    },
    load(i, force) {
      e.clLoad(point(i), ...vector(force))
    },
    acceleration(v) {
      e.clAcceleration(...vector(v))
    },
    floor(y) {
      if (y !== null && (!Number.isFinite(y) || Math.abs(y) > 10000))
        throw RangeError('Expected a floor height or null.')
      e.clGround(y ?? -1000000)
    },
    sphere(slot, center, radius) {
      integer(slot, 0, 15)
      if (center === null) {
        e.clSphere(slot, 0, 0, 0, 0)
        return
      }
      if (!Number.isFinite(radius) || !(radius > 0 && radius <= 1000))
        throw RangeError('Expected a sphere radius in (0,1000].')
      e.clSphere(slot, ...vector(center), radius)
    },
    step(n = 1) {
      integer(n, 1, 10000)
      if (!e.clCount.value) throw Error('Initialize the cloth first.')
      for (let i = 0; i < n; i++) vm.call ? vm.call('clStep') : e.clStep()
    },
    geometry: surface,
    dispose,
    snapshot() {
      const k = Object.freeze({})
      snapshots.set(k, saveState(pieces))
      return k
    },
    restore(token) {
      if (!snapshots.has(token)) throw TypeError('Choose a snapshot of this cloth instance.')
      loadState(pieces, snapshots.get(token))
    },
  }
}
const instances = new Map()
export function createCloth(options) {
  const cfg = settings(options)
  const limit = Object.keys(programs)
    .map(Number)
    .find(v => v >= cfg.columns * cfg.rows)
  if (!instances.has(limit))
    instances.set(limit, new WebAssembly.Module(variantBytes(programs, limit)))
  const cloth = bindCloth(instantiate(instances.get(limit)))
  cloth.reset(cfg)
  return cloth
}
