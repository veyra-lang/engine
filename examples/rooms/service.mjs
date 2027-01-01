import { createArena } from '@veyra-lang/engine/rooms'
import { practiceInput } from '../../web/studio/rollback/lab.mjs'

// The same match service drives the dedicated offline worker and the
// loopback WebSocket example. Only the worker adds a practice pilot.
export function startService(
  game,
  { send, solo = false, onFinish, now = () => performance.now() },
) {
  const arena = createArena(game, { maxRooms: 8, maxWaiting: 16 })
  const bot = {},
    rate = 1000 / game.config.hz
  let soloRoom = 0,
    last = now(),
    carry = 0,
    stopped = false
  const emit = (peer, msg) => {
    if (peer !== bot) send(peer, msg)
  }
  function match() {
    const starts = arena.pair()
    for (const { peer, welcome } of starts) {
      if (peer === bot) soloRoom = welcome.room
      else emit(peer, { type: 'start', welcome })
    }
  }
  function join(peer) {
    if (!arena.join(peer)) return false
    if (solo) arena.join(bot)
    emit(peer, { type: 'waiting' })
    match()
    return true
  }
  function leave(peer) {
    if (stopped) return
    if (solo) {
      arena.leave(bot)
      soloRoom = 0
    }
    arena.leave(peer)
    match()
  }
  let botTick = 0
  function advance() {
    if (soloRoom)
      arena.submit(bot, { room: soloRoom, tick: ++botTick, buttons: practiceInput(1, botTick) })
    for (const event of arena.advance()) {
      for (const peer of event.peers) {
        if (event.error) {
          emit(peer, { type: 'fault' })
          continue
        }
        emit(peer, { type: 'frame', frame: event.frame })
        if (event.final)
          emit(peer, { type: 'end', hash: event.final.hash, winner: event.final.values.winner })
      }
      if (event.recording) onFinish?.(event.recording)
      if (event.final || event.error) {
        if (solo) {
          soloRoom = botTick = 0
        }
        match()
      }
    }
  }
  const timer = setInterval(
    () => {
      const t = now()
      if (arena.stats.active) {
        carry += Math.min(8 * rate, Math.max(0, t - last))
        while (carry >= rate && arena.stats.active) {
          carry -= rate
          advance()
        }
      } else carry = 0
      last = t
    },
    Math.max(4, rate * 0.5),
  )
  return {
    join,
    leave,
    get stats() {
      return arena.stats
    },
    input(peer, command) {
      return arena.submit(peer, command)
    },
    stop() {
      if (!stopped) {
        stopped = true
        clearInterval(timer)
        arena.dispose()
      }
    },
  }
}
