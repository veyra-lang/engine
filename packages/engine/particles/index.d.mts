import type { SceneRenderer } from '../render/device.mjs'
import type { Node } from '../render/index.mjs'
import type { ComputeStats } from '../compute.mjs'
type Point = readonly [number, number, number]
export interface EmitterSettings {
  origin?: Point
  velocity?: Point
  gravity?: Point
  center?: Point
  radius?: number
  spread?: number
  drag?: number
  pull?: number
  spin?: number
  floor?: number | null
  bounce?: number
  size?: number
  /** Velocity-aligned streak duration, in seconds. */
  streak?: number
  opacity?: number
  low?: string | number
  high?: string | number
}
export interface EmitterOptions extends EmitterSettings {
  count?: number
  /** Omit for spherical spread. -1 gives a ring, 1 to 64 give jets around Y. */
  nozzles?: number
  seed?: number
  /** Maximum lifetime in seconds. Each particle lives 60 to 100 percent of the maximum. */
  lifetime?: number
  /** Synchronize the first birth. Later births follow individual lifetimes. */
  burst?: boolean
}
export type ParticleColumn =
  'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz' | 'age' | 'life' | 'tint' | 'dx' | 'dy' | 'dz'
type Standard = Exclude<ParticleColumn, 'dx' | 'dy' | 'dz'>
export interface Emitter {
  readonly node: Node
  readonly count: number
  readonly capacity: number
  readonly tick: number
  readonly backend: 'wasm' | 'webgpu'
  readonly stats: ComputeStats & { vertexUploads: number; restarts: number }
  configure(settings: EmitterSettings): void
  reset(): void
  step(ticks?: number): void
  read(first?: number, length?: number): Promise<Record<Standard, Float32Array>>
  read<K extends ParticleColumn>(
    first: number,
    length: number,
    columns: readonly K[],
  ): Promise<Record<K, Float32Array>>
  dispose(): void
}
/** Attach the returned node to a scene rendered by the same device. Pass null for simulation only. */
export function createEmitter(renderer: SceneRenderer | null, options?: EmitterOptions): Emitter
