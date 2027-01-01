import { instantiate } from '@veyra-lang/veyra'
import { fixedLayout } from '../app/history.mjs'
import { observations, stateHasher } from '../rollback/program.mjs'
import { record } from '../rollback/recording.mjs'
import { MatchError } from '../rollback/wire.mjs'

// Both server and replica start with a fresh instance of an app-owned
// module. No compilation, code, scores or snapshots come from a player.
export function machine(rules) {
  const { module, config, game, init, advance } = rules
  const vm = instantiate(module)
  const { width } = fixedLayout(vm)
  if (!width || width * (config.prediction + 1) > config.maxHistory)
    throw new MatchError('memory', 'The configured prediction window does not fit.')
  function call(fn, ...args) {
    vm.exports.$fuel.value = config.budget
    vm.call(fn, ...args)
  }
  call(init)
  const state = stateHasher(vm)
  const words = new Int32Array(config.frames + 1),
    hashes = new Uint32Array(config.frames + 1)
  hashes[0] = state(0)
  return {
    vm,
    words,
    hashes,
    run(tick, word) {
      call(advance, word)
      words[tick] = word
      return (hashes[tick] = state(tick))
    },
    snapshot(tick, confirmed = tick) {
      return {
        tick,
        confirmed,
        hash: hashes[tick],
        confirmedHash: hashes[confirmed],
        ...observations(vm),
      }
    },
    replay(tick) {
      return record(config, game, words, hashes, tick)
    },
  }
}

export function exact(value, keys) {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key))
  )
}
export function byte(n, mask) {
  return Number.isInteger(n) && n >= 0 && n <= 255 && (n & mask) === n
}
