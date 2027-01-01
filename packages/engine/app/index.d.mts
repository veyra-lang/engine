import type { VM } from '@veyra-lang/veyra'
import type {
  Frame,
  GameEvent,
  GameProject,
  GameResult,
  GameState,
  Readout,
} from '../play/index.mjs'

export interface Snapshot {
  readonly values: number[]
  readonly memory: Uint8Array | null
}
export interface SimulationOptions {
  /** Work units per call. A runaway loop stops with an error. Default 50,000,000. */
  fuel?: number
}
/** One instance of the compiled rules, stepped by integer commands. */
export class Simulation {
  constructor(
    project: GameProject,
    program: WebAssembly.Module | Uint8Array<ArrayBuffer>,
    options?: SimulationOptions,
  )
  readonly project: GameProject
  readonly vm: VM
  readonly tick: number
  readonly seconds: number
  readonly result: GameResult
  readonly state: GameState
  readonly values: Readout[]
  readonly events: GameEvent[]
  /** Eight hexadecimal digits over every state and buffer of the program. */
  readonly hash: string
  reset(): void
  /** Returns false once the game has ended. */
  step(command?: number): boolean
  /** Shapes of a 2D project, ready for the painter. */
  frame(): Frame
  snapshot(): Snapshot
  restore(snapshot: Snapshot): void
}
export function stateHash(vm: VM): string

export interface PlayerText {
  language?: import('../locale.mjs').Translator
  font?: import('../paint/index.mjs').GameFont
  masks?: import('../paint/index.mjs').PaintMasks
}
export interface ViewContext extends PlayerText {
  canvas: HTMLCanvasElement
  project: GameProject
  sim: Simulation
  /** True while `shot` or `record` takes frames. */
  capture: boolean
  reducedMotion: boolean
}
export interface ViewFrame {
  sim: Simulation
  /** Read arrays from here on every frame. A restart creates a new instance. */
  vm: VM
  project: GameProject
  tick: number
  /** Position between the last tick and the next, from 0 to 1. */
  alpha: number
  /** Seconds. Use this clock for all motion so that recordings repeat. */
  time: number
  result: GameResult
  events: GameEvent[]
}
export interface View {
  draw(frame: ViewFrame): void
  resize?(width: number, height: number, pixelRatio: number): void
  /** Called ahead of every tick. Keep the old pose here to smooth motion. */
  before?(sim: Simulation): void
  reset?(sim: Simulation): void
  point?(clientX: number, clientY: number): { u: number; v: number } | null
  dispose?(): void
}
/** The value of `import game from 'veyra:game'`. */
export interface CompiledGame {
  project: GameProject
  wasm: string | Uint8Array<ArrayBuffer>
  fuel?: number
  pointer?: boolean
  live?: boolean
}
export interface App {
  readonly sim: Simulation
  readonly mode: 'ready' | 'run' | 'paused' | 'won' | 'lost' | 'error'
  start(): void
  pause(): void
  reset(): void
  draw(): void
  setLocale(locale: string): boolean
  recording(): {
    commands: [number, number][]
    tick: number
    outcome: GameResult
    hash: string
    state: GameState
  }
  dispose(): void
}
export function paintView(context: ViewContext): View
export function startGame(
  game: CompiledGame,
  options?: PlayerText & { view?: (context: ViewContext) => View; root?: HTMLElement },
): App

/** Retain and branch a bounded history without bundling a compiler. */
export class Timeline {
  constructor(
    simulation: Simulation,
    options?: {
      /** Maximum number of commands in the ring. Default 36000. */
      capacity?: number
      /** Snapshot spacing in ticks, 1 to min(600, capacity). Default 30. */
      interval?: number
      /** Bytes for checkpoint data, in addition to 4 bytes per command. */
      maxHistory?: number
    },
  )
  readonly tick: number
  readonly earliest: number
  readonly latest: number
  readonly bytes: number
  seek(tick: number): number
  forward(): boolean
  step(command?: number): boolean
  /** Inputs after the state at from and up to and including the state at to. */
  commands(from?: number, to?: number): Int32Array
  reset(): void
  dispose(): void
}

export interface Turns {
  readonly turn: number
  readonly remaining: number
  readonly canBack: boolean
  readonly canReplay: boolean
  /** Inject one command and then zeros. Returns the number of completed ticks. */
  advance(command?: number): number
  /** Seek to the previous decision, or the start of the retained range. */
  back(): number
  /** Follow recorded commands up to the next decision or the end of history. */
  replay(): number
}
export function createTurns(timeline: Timeline, options: { every: number; first?: number }): Turns
