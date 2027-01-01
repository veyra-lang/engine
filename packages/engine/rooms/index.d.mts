import type { MatchError, MatchOptions, MatchRecording, MatchSnapshot } from '../rollback/index.mjs'
export interface GameOptions extends Pick<
  MatchOptions,
  'players' | 'hz' | 'frames' | 'prediction' | 'budget' | 'maxHistory'
> {
  inputMask?: number
}
export interface RoomGame {
  readonly config: Readonly<Required<MatchOptions>>
  readonly mask: number
  readonly game: number
  readonly module: WebAssembly.Module
  readonly bytes: Uint8Array
  readonly init: string
  readonly advance: string
}
export interface Assignment {
  room: number
  seat: number
  game: number
  mask: number
  players: number
  hz: number
  frames: number
  prediction: number
  hash: number
}
export interface Command {
  room: number
  tick: number
  buttons: number
}
export interface ConfirmedFrame {
  room: number
  tick: number
  word: number
  hash: number
  missing: number
}
export type Peer = object | string | number
export type Submission =
  'accepted' | 'duplicate' | 'conflict' | 'seat' | 'format' | 'range' | 'late' | 'ahead' | 'room'
export interface ServiceStats {
  started: number
  finished: number
  abandoned: number
  faults: number
  rejected: number
  duplicates: number
  accepted: number
  missing: number
  waiting: number
  active: number
  assigned: number
}
export type RoomEvent<P extends Peer = Peer> = { room: number; peers: P[] } & (
  | { frame: ConfirmedFrame; final?: MatchSnapshot; recording?: MatchRecording; error?: never }
  | { frame?: never; final?: never; recording?: never; error: MatchError; cause: unknown }
)
export interface ArenaOptions {
  maxRooms?: number
  maxWaiting?: number
  firstRoom?: number
}
export interface Arena<P extends Peer = Peer> {
  join(peer: P, pool?: string): boolean
  pair(): { peer: P; welcome: Assignment }[]
  submit(peer: P, command: Command): Submission
  leave(peer: P): boolean
  advance(): RoomEvent<P>[]
  snapshot(room: number): MatchSnapshot
  recording(room: number): MatchRecording
  readonly stats: ServiceStats
  dispose(): void
}
export interface Replica {
  readonly seat: number
  readonly room: number
  readonly tick: number
  readonly confirmed: number
  readonly status: 'running' | 'waiting' | 'finished' | 'fault' | 'closed'
  readonly stats: {
    corrections: number
    replayed: number
    missing: number
    pending: number
    historyBytes: number
  }
  predict(buttons?: number): Command | null
  receive(frame: ConfirmedFrame): 'accepted' | 'corrected' | 'duplicate'
  snapshot(): MatchSnapshot
  recording(): MatchRecording
  dispose(): void
}
export function prepareGame(source: string, options?: GameOptions): RoomGame
export function createArena<P extends Peer = Peer>(game: RoomGame, options?: ArenaOptions): Arena<P>
export function connectMatch(game: RoomGame, welcome: Assignment): Replica
