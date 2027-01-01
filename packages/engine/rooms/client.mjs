import { History } from '../app/history.mjs'
import { bounded, MatchError } from '../rollback/wire.mjs'
import { machine, byte, exact } from './machine.mjs'

const fields = ['room', 'tick', 'word', 'hash', 'missing']
export function connectMatch(game, welcome) {
  const { config, mask } = game,
    { players, frames, prediction } = config
  const room = bounded(welcome.room, 1, 0xffffffff, 'room')
  const seat = bounded(welcome.seat, 0, players - 1, 'seat')
  if (
    welcome.game !== game.game ||
    welcome.mask !== mask ||
    ['players', 'hz', 'frames', 'prediction'].some(k => welcome[k] !== config[k])
  )
    throw new MatchError('game', 'The local rules do not match this room.')
  let sim = machine(game)
  if (sim.hashes[0] !== welcome.hash)
    throw new MatchError('desync', 'Initial state mismatch.', { tick: 0 })
  const history = new History(sim.vm, {
    maxHistory: config.maxHistory,
    historyTicks: prediction,
    interval: 1,
  })
  let tick = 0,
    confirmed = 0,
    corrections = 0,
    replayed = 0,
    missing = 0,
    fault
  const local = new Uint8Array(frames + 1)
  function ready() {
    if (!sim) throw new MatchError('closed', 'This replica was disposed.')
    if (fault) throw fault
  }
  function quarantine(code, at) {
    fault = new MatchError(code, 'The server and local simulation diverged.', { tick: at })
    throw fault
  }
  function step(t, word) {
    try {
      sim.run(t, word)
    } catch {
      quarantine('simulation', t)
    }
    history.save(t)
    tick = t
  }
  function predict(buttons = 0) {
    ready()
    if (!byte(buttons, mask)) throw new MatchError('range', 'Invalid local command.')
    if (tick === frames || tick - confirmed >= prediction) return null
    const target = tick + 1
    local[target] = buttons
    step(target, buttons << (seat * 8))
    return { room, tick: target, buttons }
  }
  function receive(frame) {
    ready()
    if (!exact(frame, fields)) throw new MatchError('packet', 'Expected a single server frame.')
    if (frame.room !== room) throw new MatchError('room', 'Frame belongs to another room.')
    const { tick: t, word, hash, missing: absent } = frame
    bounded(t, 1, frames, 'frame')
    bounded(word, -2147483648, 2147483647, 'command')
    bounded(hash, 0, 0xffffffff, 'hash')
    bounded(absent, 0, (1 << players) - 1, 'missing inputs')
    if (players < 4 && word >>> (players * 8)) throw new MatchError('packet', 'Unexpected seat.')
    for (let s = 0; s < players; s++)
      if (!byte((word >>> (8 * s)) & 255, absent & (1 << s) ? 0 : mask))
        throw new MatchError('packet', 'Frame has invalid buttons.')
    if (t <= confirmed) {
      if (sim.words[t] !== word || sim.hashes[t] !== hash)
        throw new MatchError('conflict', 'Conflicting confirmed frame.')
      return 'duplicate'
    }
    if (t !== confirmed + 1)
      throw new MatchError('lead', 'Deliver server frames in order.', { expected: confirmed + 1 })
    const latest = tick
    const changed = t <= latest && sim.words[t] !== word
    if (changed) {
      history.restore(t - 1)
      corrections++
      replayed += latest - t + 1
    }
    if (t > latest || changed) step(t, word)
    if (sim.hashes[t] !== hash) quarantine('desync', t)
    if (changed) for (let i = t + 1; i <= latest; i++) step(i, local[i] << (seat * 8))
    if (absent & (1 << seat)) missing++
    confirmed = t
    return changed ? 'corrected' : 'accepted'
  }
  return {
    seat,
    room,
    predict,
    receive,
    get tick() {
      return tick
    },
    get confirmed() {
      return confirmed
    },
    get status() {
      return !sim
        ? 'closed'
        : fault
          ? 'fault'
          : confirmed === frames
            ? 'finished'
            : tick === frames || tick - confirmed >= prediction
              ? 'waiting'
              : 'running'
    },
    get stats() {
      return {
        corrections,
        replayed,
        missing,
        pending: tick - confirmed,
        historyBytes: history.used,
      }
    },
    snapshot() {
      ready()
      return sim.snapshot(tick, confirmed)
    },
    recording() {
      ready()
      return sim.replay(confirmed)
    },
    dispose() {
      history.dispose()
      sim = null
    },
  }
}
