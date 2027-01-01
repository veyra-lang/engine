import type { Renderer, Scene, Mat4 } from './index.mjs'
/** Structural subset of WebXR. No external type package required. */
export interface EyeView {
  transform: { matrix: Float32Array }
  projectionMatrix: Float32Array
}
export interface ViewerPose {
  views: readonly EyeView[]
}
export interface XRLayer {
  readonly framebuffer: WebGLFramebuffer | null
  readonly framebufferWidth: number
  readonly framebufferHeight: number
  getViewport(view: EyeView): { x: number; y: number; width: number; height: number } | null
}
export interface TrackingFrame {
  getViewerPose(space: object): ViewerPose | null
}
export interface Session {
  requestAnimationFrame(cb: (time: number, frame: TrackingFrame) => void): number
  cancelAnimationFrame(handle: number): void
  addEventListener(event: 'end', cb: () => void): void
  removeEventListener(event: 'end', cb: () => void): void
}
export interface ViewOptions {
  near?: number
  far?: number
  origin?: Mat4
}
export interface XRViewFamily {
  readonly origin: Mat4
  readonly count: number
  draw(pose: ViewerPose | null, layer: XRLayer): number
}
export interface XRInput extends ViewOptions {
  frame?: (time: number, frame: TrackingFrame, pose: ViewerPose) => void
  error?: (cause: unknown) => void
}
export interface SessionState {
  readonly session: Session
  readonly space: object
  readonly layer: XRLayer
  readonly view: XRViewFamily
  readonly active: boolean
}
export function createXRView(renderer: Renderer, scene: Scene, options?: ViewOptions): XRViewFamily
export function followXR(
  renderer: Renderer,
  scene: Scene,
  options: XRInput & { session: Session; layer: XRLayer; space: object },
): SessionState & { dispose(): void }
export function enterVR(
  renderer: Renderer,
  scene: Scene,
  options?: XRInput & { scale?: number },
): Promise<SessionState & { end(): Promise<void> }>
