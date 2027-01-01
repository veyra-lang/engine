import type { VM } from '@veyra-lang/veyra'
import type { Physics3Limits, World3, World3Options, BodyOptions, CompoundPart } from './index.mjs'
export type { CompoundPart }
export interface CompoundWorld extends World3 {
  /** One body with up to 16 shapes sharing the centre of mass. Each part occupies an additional body slot. */
  compound(options: BodyOptions & { parts: readonly CompoundPart[] }): number
  /** Detached collision parts in the body's local mass frame. */
  components(id: number): CompoundPart[]
}
export function compoundSource(logic?: string, limits?: Partial<Physics3Limits>): string
export function bindCompoundWorld(vm: VM): CompoundWorld
export function createCompoundWorld(options?: World3Options): CompoundWorld
