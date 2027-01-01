import type { RayHit, Vec3, World3 } from './index.mjs'

export interface RayOptions {
  /** Exclusive end of the segment, in metres. Default 1000. */
  reach?: number
  /** Include shapes whose owner shares a layer with this bit mask. */
  layers?: number
  /** ID in the captured world. Skips every part of a compound body. */
  skip?: number
}
export interface RayIndex {
  /** Bytes count the index's fixed Wasm memory, excluding temporary sort buffers. */
  readonly stats: Readonly<{
    tick: number
    shapes: number
    planes: number
    bytes: number
    captures: number
    rebuilds: number
  }>
  /** Capture the same world again, including edits between physics ticks. */
  refresh(): void
  ray(origin: Vec3, direction: Vec3, options?: RayOptions): RayHit | null
  /** Six floats per ray [origin, direction]. Nine per result
   * [body, part, distance, point, normal]. Missing part is -1.
   * Misses are [-1, -1, 0, 0, 0, 0, 0, 0, 0]. */
  scan(rays: Float32Array, options?: RayOptions & { out?: Float32Array }): Float32Array
}
/** A query snapshot independent of simulation changes until refresh(). */
export function createRayIndex(world: World3): RayIndex
