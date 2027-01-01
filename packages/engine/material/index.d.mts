import type { Standard } from '../render/index.mjs'
export type MaterialOperation =
  | 'color'
  | 'value'
  | 'noise'
  | 'wave'
  | 'strata'
  | 'rings'
  | 'checks'
  | 'gradient'
  | 'edge'
  | 'invert'
  | 'contrast'
  | 'add'
  | 'product'
  | 'mix'
  | 'tint'
  | 'surface'
export type MaterialChannel = 'color' | 'number'
export type NodeValues = Record<string, string | number>
export interface MaterialNode {
  type: MaterialOperation
  id: string
  x?: number
  y?: number
  values?: NodeValues
  inputs?: Record<string, string>
}
export type NormalNode = MaterialNode & { inputs: Record<string, string>; values: NodeValues }
export interface SurfaceGraph {
  version: 1
  nodes: MaterialNode[]
}
export interface NormalGraph {
  version: 1
  nodes: NormalNode[]
}
type Control = { value: string } | { value: number; min: number; max: number; step: number }
export const materialNodes: Readonly<
  Record<
    MaterialOperation,
    {
      readonly inputs: Readonly<Record<string, MaterialChannel>>
      readonly output: MaterialChannel | 'surface'
      readonly controls: Readonly<Record<string, Readonly<Control>>>
    }
  >
>
export function inspectMaterial(graph: unknown): { graph: NormalGraph; active: string[] }
export interface SurfaceMaterial {
  readonly material: Standard
  readonly active: readonly string[]
  snapshot(): NormalGraph
  update(id: string, delta: NodeValues): void
  dispose(): void
}
export function createSurfaceMaterial(source: SurfaceGraph): SurfaceMaterial
