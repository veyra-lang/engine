import type { VM } from '@veyra-lang/veyra'
import type { CompoundWorld } from './compound.mjs'
import type { Physics3Limits, World3Options } from './index.mjs'
export interface VehicleOptions {
  /** Front to rear and left to right wheel spacing in metres. */
  wheelbase?: number
  track?: number
  radius?: number
  /** Fully extended spring length and local Y of its mounting point. */
  rest?: number
  mount?: number
  /** N/m and N·s/m for each wheel. */
  spring?: number
  damper?: number
  /** Total requested longitudinal forces in N. */
  engine?: number
  brakes?: number
  /** Multiplier for the friction of the ground. */
  grip?: number
  /** Maximum central steering angle in radians. */
  steering?: number
  layers?: number
}
export interface VehicleControl {
  throttle?: number
  steering?: number
  brake?: number
}
export interface VehicleWheel {
  body: number | null
  point: [number, number, number] | null
  normal: [number, number, number] | null
  travel: number
  load: number
  angle: number
  rotation: number
  speed: number
  slip: number
  longitudinal: number
  lateral: number
}
export interface VehicleWorld extends CompoundWorld {
  attachVehicle(chassis: number, options?: VehicleOptions): void
  detachVehicle(chassis: number): boolean
  controlVehicle(chassis: number, control?: VehicleControl): void
  /** Front left, front right, rear left and rear right at the start of the last step. */
  wheels(chassis: number): VehicleWheel[]
}
export function vehicleSource(logic?: string, limits?: Partial<Physics3Limits>): string
export function createVehicleWorld(options?: World3Options): VehicleWorld
export function bindVehicles(vm: VM): VehicleWorld
