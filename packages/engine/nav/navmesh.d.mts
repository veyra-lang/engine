import type { VM } from '@veyra-lang/veyra'
export type FloorPoint = readonly [x: number, y: number, z: number]
export interface NavMeshOptions {
  /** XYZ positions in world units. Unindexed arrays contain three vertices per triangle. */
  positions: ArrayLike<number>
  indices?: ArrayLike<number>
  /** Per triangle, zero to close, 1 through 64 for traversal. Defaults to 1. */
  costs?: ArrayLike<number>
  /** Steeper triangles are excluded. Degrees from horizontal, default 50. */
  maxSlope?: number
  /** Join identical XYZ coordinates. Set false for distinct indexed surfaces. */
  weld?: boolean
  /** Maximum vertical projection distance in world units, default 0.5. */
  snap?: number
}
export interface MeshRoute {
  /** Includes projected endpoints and elevation changes. */
  points: [number, number, number][]
  faces: Int32Array
  method: 'direct' | 'astar'
  /** Weighted distance through triangle centres, not a cost integral along the shortened path. */
  cost: number
  length: number
  visited: number
  revision: number
  /** False when a degenerate corridor used its edge midpoints. */
  smoothed: boolean
}
export interface NavMesh {
  readonly faces: number
  readonly capacity: number
  readonly sharedEdges: number
  readonly revision: number
  readonly indexBytes: number
  locate(
    place: FloorPoint,
    reach?: number,
  ): { face: number; point: [number, number, number] } | null
  path(
    start: FloorPoint,
    goal: FloorPoint,
    options?: { minWidth?: number; maxSnap?: number; straight?: boolean },
  ): MeshRoute | null
  cost(face: number): number
  setCost(face: number, cost: number): boolean
  reset(): void
}
export function navMeshSource(logic?: string, options?: { faces?: number }): string
export function createNavMesh(options: NavMeshOptions): NavMesh
export function bindNavMesh(vm: VM, options: NavMeshOptions): NavMesh
