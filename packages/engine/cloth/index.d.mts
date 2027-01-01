import type { VM } from '@veyra-lang/veyra'
import type { Geometry } from '../render/index.mjs'
type XYZ = readonly [number, number, number]
export interface ClothOptions {
  columns?: number
  rows?: number
  width?: number
  height?: number
  /** First grid point. X increases across a row. */
  origin?: XYZ
  /** Subsequent rows extend along +Z instead of -Y. */
  horizontal?: boolean
  /** Total mass in kilograms. */
  mass?: number
  hz?: number
  substeps?: number
  iterations?: number
  drag?: number
  stretch?: number
  shear?: number
  bend?: number
  gravity?: XYZ
}
declare const saved: unique symbol
export interface ClothSnapshot {
  readonly [saved]: true
}
export interface Cloth {
  readonly vm: VM
  readonly capacity: number
  readonly lanes: Readonly<Record<'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'im', Float32Array>>
  readonly count: number
  readonly columns: number
  readonly rows: number
  readonly tick: number
  readonly hash: string
  reset(options?: ClothOptions): void
  position(i: number): [number, number, number]
  pin(i: number, position?: XYZ): void
  release(i: number): void
  /** A persistent point force in newtons. */
  load(i: number, force: XYZ): void
  acceleration(v: XYZ): void
  floor(y: number | null): void
  sphere(slot: number, center: XYZ, radius: number): void
  sphere(slot: number, center: null): void
  step(steps?: number): void
  /** Refresh the geometry and normals. Reuses storage while dimensions stay the same. */
  geometry(): Geometry
  /** Release the optional render geometry. */
  dispose(): void
  snapshot(): ClothSnapshot
  restore(saved: ClothSnapshot): void
}
export function createCloth(options?: ClothOptions): Cloth
export function bindCloth(vm: VM): Cloth
export function clothSource(logic?: string, limits?: { points?: number }): string
