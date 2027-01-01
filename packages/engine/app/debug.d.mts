type ObservableKey<T> = Extract<
  { [K in keyof T]-?: T[K] extends number | boolean ? K : never }[keyof T],
  string
>
type NumericKey<T> = Extract<{ [K in keyof T]-?: number extends T[K] ? K : never }[keyof T], string>
export type Breakpoint<T> =
  | { field: ObservableKey<T>; when: 'change' }
  | { field: NumericKey<T>; when: 'increase' | 'decrease' }
  | { field: NumericKey<T>; when: 'minimum' | 'maximum'; value: number }
  | { [K in ObservableKey<T>]: { field: K; when: 'equal'; value: T[K] } }[ObservableKey<T>]
export interface BreakpointHit {
  tick: number
  stops: { index: number; field: string; from: boolean | number; to: boolean | number }[]
}
export interface Breakpoints<T> {
  readonly rules: readonly Readonly<Breakpoint<T>>[]
  /** Null for a non-adjacent step or a predicate that did not become true. */
  check(before: T, after: T): BreakpointHit | null
}
/** Observe transitions in public fixed-step state. The returned checks never mutate a game or replay. */
export function createBreakpoints<T extends { tick: number }>(
  sample: T,
  conditions: readonly Breakpoint<NoInfer<T>>[],
): Breakpoints<T>
