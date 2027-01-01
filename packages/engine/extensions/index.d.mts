export const extensionLimits: Readonly<{
  objects: number
  source: number
  bytes: number
  fuel: number
}>
export const pointFields: string
export interface ToolPoint {
  id: string
  x: number
  y: number
  z?: number
  kind?: string
  tag?: number
  parent?: string | null
}
export interface ToolInput {
  ids: string[]
  selected: number
  dimensions: 2 | 3
  rows: number[][]
}
export interface PositionPreview {
  moves: { index: number; axis: 'x' | 'y' | 'z'; from: number; to: number }[]
  used: number
}
/** Keep ids on the host when sending a worker request. */
export function toolInput(
  items: readonly ToolPoint[],
  selected: string,
  dimensions?: 2 | 3,
): ToolInput
/** Synchronous. Use a disposable worker for interactive previews. */
export function runPositionTool(
  source: string,
  input: Omit<ToolInput, 'ids'>,
  amount: number,
): PositionPreview
/** Return a new array with copied changes. The host validates the full candidate project. */
export function applyPositionTool<T extends ToolPoint>(
  items: readonly T[],
  preview: ToolInput,
  result: PositionPreview,
  options?: { limit?: number },
): T[]
