import type { VM, Program } from '@veyra-lang/veyra'
export type BehaviorNode =
  | { if: string }
  | { unless: string }
  | { action: string }
  | { wait: number }
  | { sequence: readonly BehaviorNode[]; memory?: boolean }
  | { selector: readonly BehaviorNode[]; memory?: boolean }
export interface BehaviorOptions {
  tree: BehaviorNode
  agents?: number
}
export type BehaviorStatus = 'running' | 'success' | 'failure'
export interface BehaviorDecision {
  status: BehaviorStatus
  action: string | null
  /** Preorder number of the running leaf. Zero for a completed tree. */
  leaf: number
  /** One on the first call for an active leaf. Zero when complete. */
  age: number
  /** The previous action when it was interrupted without completing. */
  cancelled: string | null
}
declare const saved: unique symbol
export interface BehaviorSnapshot {
  readonly [saved]: true
}
export interface Behavior<V extends VM = VM> {
  readonly vm: V
  readonly agents: number
  readonly facts: Readonly<Record<string, number>>
  readonly actions: Readonly<Record<string, number>>
  readonly hash: string
  step(agent: number, facts?: readonly string[], response?: BehaviorStatus): BehaviorDecision
  reset(agent: number): void
  snapshot(): BehaviorSnapshot
  restore(token: BehaviorSnapshot): void
}
export function behaviorSource(logic: string, options: BehaviorOptions): string
export function createBehavior(options: BehaviorOptions, logic?: string): Behavior<Program>
export function bindBehavior<V extends VM>(vm: V, options: BehaviorOptions): Behavior<V>
