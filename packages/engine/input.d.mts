import type { PadFrame, Pad } from './gamepad/index.mjs'
export type PadControl = keyof typeof Pad | `${'left' | 'right'}${'X' | 'Y'}${'+' | '-'}`
export const padControls: readonly PadControl[]
export interface InputAction {
  id: string
  keys?: readonly string[]
  pad?: readonly PadControl[]
  touches?: readonly string[]
}
export interface InputProfile {
  format: 'veyra.inputs.1'
  actions: { id: string; keys: string[]; pad: PadControl[]; touch: string[] }[]
}
export interface ActionFrame {
  down: number
  pressed: number
  released: number
}
export type InputKind = 'keys' | 'pad' | 'touch'
export type PadInput = Pick<PadFrame, 'down'> &
  Partial<Pick<PadFrame, 'pressed' | 'leftX' | 'leftY' | 'rightX' | 'rightY'>>
export interface InputMap {
  has(kind: InputKind, code: string): boolean
  owner(kind: InputKind, code: string): { id: string; slot: number } | null
  bind(
    id: string,
    kind: 'pad',
    slot: number,
    code: PadControl | null,
    options?: { swap?: boolean },
  ): void
  bind(
    id: string,
    kind: 'keys' | 'touch',
    slot: number,
    code: string | null,
    options?: { swap?: boolean },
  ): void
  snapshot(): InputProfile
  restore(profile: InputProfile): void
  defaults(): void
  reset(waitForRelease?: boolean): void
  key(code: string, down: boolean): boolean
  touch(pointer: number, code: string | null): void
  gamepad(frame: PadInput | null): void
  read(consume?: boolean): ActionFrame
}
export function createInputMap(
  actions: readonly InputAction[],
  options?: { threshold?: number; release?: number },
): InputMap
