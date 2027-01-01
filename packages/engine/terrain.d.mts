import type { RGB, Group, Paint, Mesh, Vec3 } from './render/index.mjs'
import type { DensityVolume } from '@veyra-lang/veyra'
export type Style = 0 | 1 | 2
export interface TerrainUpdate {
  processed: number
  pending: number
  extraction: number
  elapsed: number
  triangles: number
  vertices: number
  bytes: number
}
export interface TerrainOptions {
  material?: Paint
  color?: (x: number, y: number, z: number, normal: Vec3, id: number, output: RGB) => void
  style?: Style
  spacing?: number
}
export class TerrainView {
  constructor(volume: DensityVolume, options?: TerrainOptions)
  readonly volume: DensityVolume
  readonly group: Group
  readonly chunks: ReadonlyMap<
    number,
    { mesh: Mesh; bytes: number; vertices: number; triangles: number }
  >
  readonly last: TerrainUpdate
  readonly triangles: number
  readonly vertices: number
  readonly bytes: number
  readonly style: Style
  setStyle(style: Style, spacing?: number): TerrainUpdate
  update(limit?: number): TerrainUpdate
  glb(): Promise<ArrayBuffer>
  dispose(): void
}
export interface Heightfield {
  readonly segments: number
  readonly spacing: number
  /** Height samples and the shared edge errors only. */
  readonly bytes: number
  /** Leave error undefined for every triangle. Zero removes only coplanar detail. */
  geometry(error?: number): import('./render/index.mjs').Geometry
  lod(
    material: Paint,
    steps: readonly { distance: number; error?: number }[],
    options?: { hysteresis?: number; castShadow?: boolean; receiveShadow?: boolean },
  ): {
    group: import('./render/index.mjs').LOD
    bytes: number
    meshes: readonly Mesh[]
    dispose(): void
  }
}
export function createHeightfield(
  heights: ArrayLike<number>,
  options?: {
    spacing?: number
    /** Keep every boundary sample so adjacent tiles can use independent levels. */
    lockEdges?: boolean
    pins?: ArrayLike<boolean | number>
  },
): Heightfield

export interface TerrainTile {
  group: import('./render/index.mjs').Node
  /** Retained bytes counted against maxBytes. */
  bytes: number
  dispose(): void
}
export interface StreamStats {
  x?: number
  z?: number
  visible: number
  queued: number
  retained: number
  bytes: number
  pending: number
  limited: number
  failures: number
  loaded: number
  released: number
  cancelled: number
  closed: boolean
  lastDisposalError: unknown
}
export interface TerrainStream {
  readonly group: Group
  readonly stats: StreamStats
  /** Move focus in world coordinates relative to group. */
  move(x: number, z: number): boolean
  idle(): Promise<StreamStats>
  /** Discard one entry by integer tile index. */
  invalidate(i: number, j: number): void
  retry(): void
  failures(): Map<string, unknown>
  dispose(): void
}
export function createTerrainStream(options: {
  tileSize: number
  load: (i: number, j: number, signal: AbortSignal) => TerrainTile | Promise<TerrainTile>
  radius?: number
  concurrency?: number
  maxTiles?: number
  maxBytes?: number
}): TerrainStream
