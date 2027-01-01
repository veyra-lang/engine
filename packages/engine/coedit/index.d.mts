import type { PrefabProject, ProjectInput } from '../prefabs/index.mjs'

export type SceneEdit = { id: string } & (
  | { field: 'name' | 'color'; value: string }
  | { field: 'x' | 'y' | 'z' | 'width' | 'height' | 'depth'; value: number }
)
export type EditStatus = 'empty' | 'ready' | 'blocked'
export interface SceneSnapshot {
  revision: number
  project: PrefabProject
}
export interface ScenePatch {
  author: number
  type: 'edit' | 'undo' | 'redo'
  revision: number
  edits: SceneEdit[]
}
export type EditResult = { revision: number } & (
  | { ok: true; patch: ScenePatch | null }
  | { ok: false; conflicts: (SceneEdit & { current: string | number })[] }
)
export interface Editor {
  readonly id: number
  state(): { undo: EditStatus; redo: EditStatus }
  commit(batch: { base: number; edits: readonly SceneEdit[] }): EditResult
  undo(): EditResult
  redo(): EditResult
  leave(): void
}
export interface SceneRoom {
  readonly revision: number
  readonly size: number
  snapshot(): SceneSnapshot
  join(): Editor
}
/** One trusted authority. Assign exactly one editor per authenticated connection. */
export function createSceneRoom(
  input: ProjectInput,
  options?: { history?: number; capacity?: number },
): SceneRoom
/** Throws on a gap. Recover by requesting a fresh snapshot from the authority. */
export function applyScenePatch(snapshot: SceneSnapshot, patch: ScenePatch): SceneSnapshot
