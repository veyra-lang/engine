import type { Texture } from '../render/index.mjs'
type Triple = readonly [number, number, number]
export interface StaticSurface {
  positions: ArrayLike<number>
  indices?: ArrayLike<number>
  /** Packed atlas UVs. Without UVs the surface only casts shadows and bounces light. */
  uv?: ArrayLike<number>
  /** Linear diffuse reflectance in [0,1]. */
  color?: Triple
  emission?: Triple
}
export interface LightmapOptions {
  surfaces: readonly StaticSurface[]
  width?: number
  height?: number
  samples?: number
  bounces?: 0 | 1
  padding?: number
  /** Radius in texels for indirect light only. 0–4, off by default. */
  denoise?: number
  /** Direction towards the distant light. */
  direction?: Triple
  sun?: Triple
  sky?: Triple
  bias?: number
  exposure?: number
}
export interface BakedLightmap {
  texture: Texture
  /** RGB triplets per texel, before exposure. Empty texels are zero. */
  linear: Float32Array
  /** The receiver's own emission and unoccluded direct sun only. */
  direct: Float32Array
  covered: number
  rays: number
  faces: number
}
export type BakeStatus = 'pending' | 'done' | 'cancelled'
export interface LightmapPlan {
  readonly progress: number
  readonly status: BakeStatus
  readonly result: BakedLightmap | null
  step(texels?: number): BakeStatus
  cancel(): void
}
export function planLightmap(options: LightmapOptions): LightmapPlan
export function bakeLightmap(options: LightmapOptions): BakedLightmap
