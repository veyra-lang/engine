import type { Mesh, Camera } from '../render/index.mjs'
export interface SplatData {
  positions: ArrayLike<number>
  /** Positive standard deviations along the three local axes. */
  scales: ArrayLike<number>
  /** XYZW quaternions. */
  rotations: ArrayLike<number>
  /** RGBA in the range 0 to 1. */
  colors: ArrayLike<number>
}
export interface DecodedSplats extends SplatData {
  count: number
  positions: Float32Array
  scales: Float32Array
  rotations: Float32Array
  colors: Float32Array
}
export interface SplatCloud {
  readonly mesh: Mesh
  readonly count: number
  readonly sorts: number
  /** Numeric CPU buffers for the source, draw stream and sorting. */
  readonly bytes: number
  prepare(camera: Camera): boolean
  indices(): Uint32Array
  dispose(): void
}
export function readSplats(
  data: ArrayBuffer | ArrayBufferView,
  format?: 'auto' | 'ply' | 'splat',
): DecodedSplats
export function createSplatCloud(
  input: SplatData,
  options?: { colorSpace?: 'srgb' | 'linear' },
): SplatCloud
