import type { Node, Perspective, Vec3 } from '../render/index.mjs'
import type { SceneRenderer, GraphicsBackend } from '../render/device.mjs'

export interface ExposureOptions {
  /** From 1 to 256, default 32. A nonzero lens or shutter requires at least two. */
  samples?: number
  /** Positive axial distance in camera space. Default 5. */
  focusDistance?: number
  /** Aperture radius in camera space, default zero. */
  lensRadius?: number
  /** Reference time in seconds, at the end of the shutter interval. */
  seconds?: number
  shutterSeconds?: number
  /** Set absolute poses. Called again at reference time on completion or interruption. */
  pose?: (seconds: number) => void | Promise<void>
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
  /** Limit on explicit pixel arrays and conversion tables. Default 192 MiB. */
  byteBudget?: number
}

export interface Exposure {
  /** Opaque, sRGB RGBA8 pixels starting with the upper left corner. */
  pixels: Uint8Array
  width: number
  height: number
  samples: number
  bytes: number
  backend: GraphicsBackend
}
export function focusDepth(camera: Perspective, target: Node | Vec3): number
export function captureExposure(
  view: SceneRenderer,
  scene: Node,
  camera: Perspective,
  options?: ExposureOptions,
): Promise<Exposure>
