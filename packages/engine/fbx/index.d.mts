import type { SceneAsset } from '../assets/index.mjs'
export interface FBXOptions {
  sampleRate?: 30 | 60 | 120
}
export interface FBXStats {
  sampleRate: number
  version: number
  ascii: boolean
  metersPerUnit: number
  vertices: number
  triangles: number
  joints: number
  tracks: number
  keys: number
}
export interface FBXResult {
  stats: FBXStats
  warnings: string[]
}
export function convertFBX(
  source: ArrayBuffer | Uint8Array,
  options?: FBXOptions,
): FBXResult & { glb: Uint8Array }
export function importFBX(
  source: ArrayBuffer | Uint8Array,
  options?: FBXOptions & { name?: string; id?: string },
): FBXResult & { asset: SceneAsset }
