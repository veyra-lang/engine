import type { VM } from '@veyra-lang/veyra'
import type { Nav, GridOptions, NavLimits, Point } from './index.mjs'

export interface Crowd {
  /** Snapshots on this grid include its walkers and the tick counter. */
  readonly nav: Nav
  readonly capacity: number
  readonly count: number
  readonly tick: number
  /** Local pairs considered in the last velocity prediction. */
  readonly pairs: number
  /** Zero-copy views in stable agent ID order. Read only. */
  readonly lanes: Readonly<
    Record<'x' | 'z' | 'vx' | 'vz' | 'radius' | 'speed', Float32Array> &
      Record<'alive' | 'fieldId', Int32Array>
  >
  /** Radius is between 0.01 and 0.35 cells. Speed is at most 12 radii/s. */
  add(position: Point, options?: { field?: number; radius?: number; speed?: number }): number
  route(id: number, field: number, speed?: number): void
  position(id: number): [number, number]
  remove(id: number): void
  clear(): void
  /** Advance exactly one 1/60 s tick. Refresh edited fields first. */
  step(): void
}
export function createCrowd(options?: GridOptions): Crowd
export function bindCrowd(vm: VM): Crowd
/** Includes nav.vey. Never concatenate with another navigation kernel. */
export function crowdSource(
  logic?: string,
  options?: Partial<NavLimits> & { agents?: number },
): string
