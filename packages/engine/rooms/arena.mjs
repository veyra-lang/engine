import { compile } from '@veyra-lang/veyra'
import { configuration, program, rules } from '../rollback/program.mjs'
import { bounded, signature, MatchError } from '../rollback/wire.mjs'
import { machine, byte, exact } from './machine.mjs'

export function prepareGame(source, options = {}) {
  const text = rules(source)
  const config = Object.freeze(configuration(options))
  const mask = bounded(options.inputMask ?? 255, 0, 255, 'button mask')
  const p = program(text, config.players)
  const { bytes } = compile(p.source, { maxBytes: 1 << 20, fuel: true, simd: false })
  const prepared = Object.freeze({
    config,
    mask,
    game: signature(text, config),
    init: p.init,
    advance: p.step,
    module: new WebAssembly.Module(bytes),
    bytes,
  })
  machine(prepared)
  return prepared
}
const inputFields = ['room', 'tick', 'buttons']
function validPeer(id) {
  return (
    (typeof id === 'string' && id.length > 0 && id.length <= 128) ||
    (Number.isSafeInteger(id) && id >= 0) ||
    (id !== null && typeof id === 'object')
  )
}

// The service maps a trusted transport handle to one seat. Calling pair
// is explicit so the host can send assignment messages before the first tick.
// The first valid command wins for each (seat,tick). A missing command is zero.
export function createArena(game, { maxRooms = 16, maxWaiting = 128, firstRoom = 1 } = {}) {
  const { config, mask } = game
  const { players, hz, frames, prediction } = config
  bounded(maxRooms, 1, 256, 'room capacity')
  bounded(maxWaiting, players, 4096, 'queue capacity')
  let next = bounded(firstRoom, 1, 0xffffffff, 'first room')
  const waiting = new Map(),
    rooms = new Map(),
    assigned = new Map()
  let closed = false
  const stats = {
    started: 0,
    finished: 0,
    abandoned: 0,
    faults: 0,
    rejected: 0,
    duplicates: 0,
    accepted: 0,
    missing: 0,
  }
  function ready() {
    if (closed) throw new MatchError('closed', 'The arena is closed.')
  }
  function join(peer, pool = 'default') {
    ready()
    if (!validPeer(peer) || typeof pool !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(pool))
      throw new MatchError('seat', 'Use a transport handle and a short pool name.')
    if (assigned.has(peer) || waiting.has(peer)) return false
    if (waiting.size >= maxWaiting) return false
    waiting.set(peer, pool)
    return true
  }
  function pair() {
    ready()
    const result = []
    const queues = new Map()
    for (const [peer, pool] of waiting) {
      if (rooms.size >= maxRooms || next > 0xffffffff) break
      if (!queues.has(pool)) queues.set(pool, [])
      const peers = queues.get(pool)
      peers.push(peer)
      if (peers.length !== players) continue
      const sim = machine(game)
      const id = next++
      const state = { id, sim, peers, pool, tick: 0, received: new Uint8Array(frames + 1) }
      rooms.set(id, state)
      queues.delete(pool)
      for (const [seat, player] of peers.entries()) {
        waiting.delete(player)
        assigned.set(player, { state, seat })
        result.push({
          peer: player,
          welcome: {
            room: id,
            seat,
            game: game.game,
            mask,
            players,
            hz,
            frames,
            prediction,
            hash: sim.hashes[0],
          },
        })
      }
      stats.started++
    }
    return result
  }
  function reject(reason) {
    stats.rejected++
    return reason
  }
  function submit(peer, command) {
    ready()
    const entry = assigned.get(peer)
    if (!entry) return reject('seat')
    if (!exact(command, inputFields)) return reject('format')
    const { room, tick, buttons } = command,
      { state, seat } = entry
    if (room !== state.id) return reject('room')
    if (!Number.isInteger(tick) || tick < 1 || tick > frames || !byte(buttons, mask))
      return reject('range')
    if (tick <= state.tick) return reject('late')
    if (tick > state.tick + prediction) return reject('ahead')
    const bit = 1 << seat,
      shift = 8 * seat
    if (state.received[tick] & bit) {
      if (((state.sim.words[tick] >>> shift) & 255) !== buttons) return reject('conflict')
      stats.duplicates++
      return 'duplicate'
    }
    state.received[tick] |= bit
    state.sim.words[tick] |= buttons << shift
    stats.accepted++
    return 'accepted'
  }
  function drop(state) {
    for (const peer of state.peers) if (peer != null) assigned.delete(peer)
    rooms.delete(state.id)
  }
  function leave(peer) {
    ready()
    if (waiting.delete(peer)) return true
    const bound = assigned.get(peer)
    if (!bound) return false
    const { state, seat } = bound
    assigned.delete(peer)
    state.peers[seat] = null
    if (!state.peers.some(p => p != null)) {
      drop(state)
      stats.abandoned++
    } else {
      for (let t = state.tick + 1; t <= Math.min(state.tick + prediction, frames); t++) {
        state.received[t] &= ~(1 << seat)
        state.sim.words[t] &= ~(255 << (seat * 8))
      }
    }
    return true
  }
  function advance() {
    ready()
    const events = []
    for (const state of rooms.values()) {
      const { sim, id: room } = state,
        tick = state.tick + 1,
        word = sim.words[tick]
      const peers = state.peers.filter(peer => peer != null)
      const missing = ((1 << players) - 1) ^ state.received[tick]
      try {
        const hash = sim.run(tick, word)
        state.tick = tick
        for (let m = missing; m; m &= m - 1) stats.missing++
        const frame = { room, tick, word, hash, missing }
        const event = { room, peers, frame }
        if (tick === frames) {
          event.recording = sim.replay(tick)
          event.final = sim.snapshot(tick)
          drop(state)
          stats.finished++
        }
        events.push(event)
      } catch (cause) {
        // An invalid rule terminates this room. Other rooms still advance.
        drop(state)
        stats.faults++
        events.push({
          room,
          peers,
          error: new MatchError('simulation', 'Match rules failed.', { tick }),
          cause,
        })
      }
    }
    return events
  }
  function state(id) {
    ready()
    const value = rooms.get(id)
    if (!value) throw new MatchError('room', 'Unknown active room.')
    return value
  }
  return {
    join,
    pair,
    submit,
    leave,
    advance,
    snapshot(id) {
      const s = state(id)
      return s.sim.snapshot(s.tick)
    },
    recording(id) {
      const s = state(id)
      return s.sim.replay(s.tick)
    },
    get stats() {
      return { ...stats, waiting: waiting.size, active: rooms.size, assigned: assigned.size }
    },
    dispose() {
      closed = true
      rooms.clear()
      assigned.clear()
      waiting.clear()
    },
  }
}
