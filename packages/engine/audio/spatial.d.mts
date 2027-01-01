import type { SoundCue, SoundEffect } from '../audio.mjs'
import type { Node, XYZ } from '../render/index.mjs'

export type SoundLocation =
  | XYZ
  | Node
  | {
      position: XYZ
      forward?: XYZ
      up?: XYZ
    }
export interface SpatialOptions {
  referenceDistance?: number
  rolloff?: number
  /** Both full angles are in degrees. Direction on a node is local minus Z. */
  cone?: { inner: number; outer: number; outerGain?: number }
}
export interface Playback extends SpatialOptions {
  loop?: boolean
  group?: string
  volume?: number
  rate?: number
}
export interface SoundLevels extends XYZ {
  distance: number
  pan: number
  gain: number
  /** Equal-power levels before volume and bus gain. */
  left: number
  right: number
}
export interface Voice {
  readonly active: boolean
  readonly levels: SoundLevels
  volume: number
  rate: number
  stop(): void
}
type BrowserContext = typeof globalThis extends { BaseAudioContext: { prototype: infer Context } }
  ? Context
  : never
export interface SpatialConfig {
  context?: BrowserContext
  model?: 'equalpower' | 'HRTF'
  groups?: readonly string[]
  limit?: number
  smoothing?: number
  volume?: number
}
export interface SpatialAudio {
  readonly active: number
  volume: number
  getVolume(name: string): number
  setVolume(name: string, volume: number): void
  resume(): Promise<boolean>
  play(
    effect: SoundEffect | { samples: Float32Array; rate: number },
    source: SoundLocation,
    options?: Playback,
  ): Voice
  update(): void
  clear(): void
  dispose(): Promise<void>
}
export function spatialLevels(
  listener: SoundLocation,
  source: SoundLocation,
  options?: SpatialOptions,
): SoundLevels
export function positionCue(
  cue: SoundCue,
  listener: SoundLocation,
  source: SoundLocation,
  options?: SpatialOptions,
): SoundCue
export function createSpatialAudio(listener: SoundLocation, options?: SpatialConfig): SpatialAudio
