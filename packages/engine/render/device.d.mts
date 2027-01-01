import type { Camera, Colour, Node, FrameProfiler } from './index.mjs'
export type GraphicsBackend = 'webgpu' | 'webgl2'
export interface SceneRenderer {
  readonly backend: GraphicsBackend
  /** Look up again after a fallback. Attach input to the host instead. */
  readonly canvas: HTMLCanvasElement
  readonly fallbackReason: string
  /** Charged emitter pools and GPU effect buffers, in bytes. */
  readonly effectBytes: number
  readonly software: boolean | null
  setSize(width: number, height: number): void
  render(
    scene: Node,
    camera: Camera,
  ): { calls: number; triangles: number; shadowCalls: number; shadowTriangles: number }
  /** Wait for submitted GPU work. Blocks on WebGL readback. Intended for measurement only. */
  waitForGPU(): Promise<void>
  capture(
    scene: Node,
    camera: Camera,
  ): Promise<{ width: number; height: number; pixels: Uint8Array }>
  dispose(): void
}
export function openRenderer(
  host: HTMLElement,
  options?: {
    backend?: 'auto' | GraphicsBackend
    profile?: FrameProfiler
    background?: Colour
    antialias?: boolean
    shadows?: boolean
    /** Byte budget for effects on this renderer. Default 192 MiB. */
    effectBudget?: number
    onChange?: (view: SceneRenderer) => void
  },
): Promise<SceneRenderer>
