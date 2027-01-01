import { moduleBytes } from '../app/binary.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { bindNav, navSource } from './index.mjs'
import { crowdKernel } from './crowd-source.mjs'
import { bytes } from './crowd-bytes.mjs'

export function crowdSource(logic = '', limits = {}) {
  if (typeof logic !== 'string' || !limits || typeof limits !== 'object' || Array.isArray(limits))
    throw TypeError('Expected crowd source and capacities.')
  const { agents = 2048, ...nav } = limits
  if (!Number.isInteger(agents) || agents < 1 || agents > 16384)
    throw RangeError('agents must be an integer from 1 through 16384.')
  return navSource(
    crowdKernel.replace('const CR_AGENTS = 2048', 'const CR_AGENTS = ' + agents) + '\n' + logic,
    nav,
  )
}

export function bindCrowd(vm) {
  const nav = bindNav(vm),
    e = vm.exports,
    a = vm.arrays
  if (!e.crStep || !a['crAgent.alive']) throw TypeError('Expected a Veyra crowd module.')
  const lanes = Object.freeze(
    Object.fromEntries(
      ['x', 'z', 'vx', 'vz', 'radius', 'speed', 'alive', 'fieldId'].map(name => [
        name,
        a['crAgent.' + name],
      ]),
    ),
  )
  const agent = id => {
    if (!Number.isInteger(id) || id < 0 || id >= lanes.alive.length || lanes.alive[id] !== 1)
      throw RangeError('Unknown crowd agent.')
    return id
  }
  const slot = field => {
    if (!Number.isInteger(field) || field < 0 || field >= nav.capacity.fields)
      throw RangeError('Invalid crowd field.')
    return field
  }
  return {
    nav,
    lanes,
    capacity: lanes.alive.length,
    get count() {
      return e.crCount.value
    },
    get tick() {
      return e.crTick.value
    },
    get pairs() {
      return e.crTests.value
    },
    add(position, { field = 0, radius = 0.25 * e.nvSize.value, speed = 5 * radius } = {}) {
      if (
        !position ||
        position.length !== 2 ||
        ![...position, radius, speed].every(Number.isFinite)
      )
        throw TypeError('Expected a position and finite radius and speed.')
      const id = e.crAdd(slot(field), position[0], position[1], radius, speed)
      if (id < 0) throw RangeError('Check crowd capacity, free space, radius and speed.')
      return id
    },
    route(id, field, speed = lanes.speed[id]) {
      if (!Number.isFinite(speed) || !e.crRoute(agent(id), slot(field), speed))
        throw RangeError('Speed must lie between zero and twelve radii per second.')
    },
    remove(id) {
      e.crRemove(agent(id))
    },
    position(id) {
      return [lanes.x[agent(id)], lanes.z[id]]
    },
    clear() {
      e.crClear()
    },
    step() {
      if (!e.crStep())
        throw Error('Refresh stale flow fields and check walkable cells and agent radii.')
    },
  }
}
let module
export function createCrowd(options) {
  module ??= new WebAssembly.Module(moduleBytes(bytes))
  const crowd = bindCrowd(instantiate(module))
  crowd.nav.reset(options)
  return crowd
}
