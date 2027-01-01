import { moduleBytes } from '../app/binary.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { bindCompoundWorld } from './compound.mjs'
import { fullKernel } from './compound-source.mjs'
import { withVehicles } from './vehicle-layout.mjs'
import { vehicleKernel } from './vehicle-source.mjs'
import { bytes } from './vehicle-bytes.mjs'

const defaults = Object.freeze({
  wheelbase: 2.4,
  track: 1.5,
  radius: 0.31,
  rest: 0.46,
  mount: 0,
  spring: 26000,
  damper: 3750,
  engine: 7200,
  brakes: 14000,
  grip: 1,
  steering: 0.52,
  layers: 2147483647,
})
function options(input, keys) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some(key => !Object.hasOwn(keys, key))
  )
    throw TypeError('Check the vehicle options.')
}
export function vehicleSource(logic = '', limits = {}) {
  return withVehicles(fullKernel, vehicleKernel, logic, limits)
}
export function bindVehicles(vm) {
  const world = bindCompoundWorld(vm)
  const { exports: e, arrays: a } = vm
  if (!e.rvDrive || !a['rvWheel.hit']) throw TypeError('Use a vehicle-enabled Veyra world.')
  function chassis(id) {
    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      id >= world.capacity.bodies ||
      !world.lanes.alive[id]
    )
      throw RangeError('Unknown vehicle body.')
    return id
  }
  function attached(id) {
    if (!a['rvCar.layers'][chassis(id)]) throw RangeError('Body has no vehicle suspension.')
    return id
  }
  return Object.assign(world, {
    attachVehicle(id, input = {}) {
      options(input, defaults)
      const config = { ...defaults, ...input }
      const values = Object.values(config)
      if (
        !values.every(Number.isFinite) ||
        !Number.isInteger(config.layers) ||
        config.layers <= 0 ||
        config.layers > 2147483647 ||
        !e.rvAttach(chassis(id), ...values)
      )
        throw RangeError(
          'Use a dynamic chassis, valid wheel dimensions, positive suspension and nonnegative forces.',
        )
    },
    detachVehicle(id) {
      return !!e.rvDetach(chassis(id))
    },
    controlVehicle(id, input = {}) {
      options(input, { throttle: 0, steering: 0, brake: 0 })
      const { throttle = 0, steering = 0, brake = 0 } = input
      if (
        ![throttle, steering, brake].every(Number.isFinite) ||
        Math.abs(throttle) > 1 ||
        Math.abs(steering) > 1 ||
        brake < 0 ||
        brake > 1 ||
        !e.rvDrive(attached(id), throttle, steering, brake)
      )
        throw RangeError('Use throttle and steering in -1..1, and brake in 0..1.')
    },
    wheels(id) {
      attached(id)
      return Array.from({ length: 4 }, (_, corner) => {
        const w = id * 4 + corner
        const get = name => a['rvWheel.' + name][w]
        const hit = get('hit')
        return {
          body: hit < 0 ? null : hit,
          point: hit < 0 ? null : [get('x'), get('y'), get('z')],
          normal: hit < 0 ? null : [get('nx'), get('ny'), get('nz')],
          travel: get('travel'),
          load: get('load'),
          angle: get('angle'),
          rotation: get('rotation'),
          speed: get('speed'),
          slip: get('slip'),
          longitudinal: get('drive'),
          lateral: get('side'),
        }
      })
    },
  })
}
let module
export function createVehicleWorld(options) {
  module ??= new WebAssembly.Module(moduleBytes(bytes))
  const world = bindVehicles(instantiate(module))
  world.reset()
  if (options) world.configure(options)
  return world
}
