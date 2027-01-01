import type { VM, Program } from '@veyra-lang/veyra'
export type ComponentSchema = Record<string, Record<string, 'int' | 'real' | 'double'>>
export type ComponentValues<S extends ComponentSchema> = {
  [C in keyof S]?: true | { [F in keyof S[C]]?: number }
}
export type ECSGroups<S extends ComponentSchema> = Record<
  string,
  {
    include: readonly (keyof S & string)[]
    exclude?: readonly (keyof S & string)[]
  }
>
export interface ECSOptions<S extends ComponentSchema, G extends ECSGroups<S> = ECSGroups<S>> {
  groups?: G
  capacity?: number
  components: S
}
declare const token: unique symbol
export interface ECSSnapshot {
  readonly [token]: true
}
type Column<T> = T extends 'int' ? Int32Array : T extends 'double' ? Float64Array : Float32Array
export interface ECS<
  S extends ComponentSchema,
  V extends VM = VM,
  G extends ECSGroups<S> = ECSGroups<S>,
> {
  readonly vm: V
  readonly capacity: number
  readonly count: number
  readonly hash: string
  readonly masks: { readonly [K in keyof S]: number }
  /** Each call snapshots handles in packed order. Removal swaps the tail. */
  readonly groups: { readonly [K in keyof G]: () => number[] }
  readonly lanes: { readonly [K in keyof S]: { readonly [P in keyof S[K]]: Column<S[K][P]> } }
  spawn(values?: ComponentValues<S>): number
  /** Set named columns, attaching any missing components. */
  update(id: number, values: ComponentValues<S>): void
  remove(id: number, keys: readonly (keyof S & string)[]): void
  clear(): void
  destroy(id: number): boolean
  has(id: number, keys?: readonly (keyof S & string)[]): boolean
  indexOf(id: number): number
  /** Snapshot of matching handles, in stable slot order. */
  query(include?: readonly (keyof S & string)[], exclude?: readonly (keyof S & string)[]): number[]
  snapshot(): ECSSnapshot
  restore(token: ECSSnapshot): void
}
export function ecsSource(logic: string, options: ECSOptions<ComponentSchema>): string
export function createECS<const S extends ComponentSchema, const G extends ECSGroups<S> = {}>(
  options: ECSOptions<S, G>,
  logic?: string,
): ECS<S, Program, G>
export function bindECS<
  const S extends ComponentSchema,
  V extends VM,
  const G extends ECSGroups<S> = {},
>(vm: V, options: ECSOptions<S, G>): ECS<S, V, G>
