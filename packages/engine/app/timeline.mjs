import { fixedLayout, historyFor, History } from './history.mjs'
import { Simulation } from './simulation.mjs'

function integer(value, lo, hi, name) {
  if (!Number.isSafeInteger(value) || value < lo || value > hi)
    throw RangeError('Expected ' + name + ' from ' + lo + ' to ' + hi + '.')
  return value
}
// Keep the compiled player independent of the authoring compiler. A
// timeline owns all subsequent changes to its simulation. Forward playback
// preserves the future. Only a successful new step starts a new branch.
export class Timeline {
  #sim
  #memory
  #history
  #options
  #words
  #cursor = 0
  #bind() {
    this.#memory = this.#sim.vm
    this.#history = new History(this.#memory, this.#options)
    this.#cursor = 0
  }
  constructor(sim, { capacity = 36000, interval = Math.min(30, capacity), maxHistory } = {}) {
    if (!(sim instanceof Simulation) || sim.tick !== 0)
      throw TypeError('Start a timeline with a fresh Simulation.')
    integer(capacity, 2, 1000000, 'retained ticks')
    integer(interval, 1, Math.min(600, capacity), 'checkpoint interval')
    const { width } = fixedLayout(sim.vm)
    if (maxHistory !== undefined) integer(maxHistory, 16, 128 * 1024 * 1024, 'history bytes')
    if (width < 1 || historyFor(maxHistory, width) < width * 2)
      throw RangeError('Keep room for at least two checkpoints.')
    this.#sim = sim
    this.#options = { historyTicks: capacity, interval, maxHistory }
    this.#words = new Int32Array(capacity)
    this.#bind()
  }
  #check() {
    if (!this.#history) throw Error('Timeline is closed.')
    if (this.#sim.vm !== this.#memory || this.#sim.tick !== this.#cursor)
      throw Error('Simulation changed outside its timeline. Reset the timeline.')
  }
  get tick() {
    return this.#cursor
  }
  get latest() {
    return this.#history?.latest ?? 0
  }
  get earliest() {
    return this.#history?.first ?? 0
  }
  get bytes() {
    return this.#history ? this.#history.used + this.#words.byteLength : 0
  }
  #load(tick) {
    this.#cursor = this.#history.restore(tick)
    while (this.#cursor < tick) {
      if (!this.#sim.step(this.#words[this.#cursor % this.#words.length]))
        throw Error('Recording ended early.')
      this.#cursor++
    }
  }
  seek(tick) {
    this.#check()
    integer(tick, this.earliest, this.latest, 'recorded tick')
    if (tick !== this.#cursor) this.#load(tick)
    return this.#cursor
  }
  forward() {
    this.#check()
    if (this.#cursor === this.latest) return false
    if (!this.#sim.step(this.#words[this.#cursor % this.#words.length]))
      throw Error('Recording ended early.')
    this.#cursor++
    return true
  }
  step(command = 0) {
    this.#check()
    integer(command, -2147483648, 2147483647, 'command')
    try {
      if (!this.#sim.step(command)) return false
    } catch (error) {
      this.#load(this.#cursor)
      throw error
    }
    this.#words[this.#cursor % this.#words.length] = command
    this.#history.latest = ++this.#cursor
    if (this.#cursor > this.#words.length)
      this.#history.dropBefore(this.#cursor - this.#words.length)
    this.#history.save(this.#cursor)
    return true
  }
  commands(from = this.earliest, to = this.latest) {
    this.#check()
    integer(from, this.earliest, this.latest, 'start tick')
    integer(to, from, this.latest, 'end tick')
    const result = new Int32Array(to - from)
    for (let i = from; i < to; i++) result[i - from] = this.#words[i % this.#words.length]
    return result
  }
  reset() {
    if (!this.#history) throw Error('Timeline is closed.')
    this.#sim.reset()
    this.#history.dispose()
    this.#bind()
  }
  dispose() {
    this.#history?.dispose()
    this.#sim = this.#history = this.#memory = this.#words = null
    this.#cursor = 0
  }
}

// Present a fixed-step game as discrete decisions. The original simulation,
// command ring and checkpoints stay authoritative in both modes.
export function createTurns(tape, { every, first = 1 } = {}) {
  if (!(tape instanceof Timeline)) throw TypeError('Expected a simulation timeline.')
  integer(every, 1, 600, 'ticks per turn')
  integer(first, 1, every, 'first decision tick')
  const count = tick => (tick < first ? 0 : 1 + Math.floor((tick - first) / every))
  const next = () => first + count(tape.tick) * every
  return {
    get turn() {
      return count(tape.tick)
    },
    get remaining() {
      return next() - tape.tick
    },
    get canBack() {
      return tape.tick > tape.earliest
    },
    get canReplay() {
      return tape.tick < tape.latest
    },
    advance(command = 0) {
      const end = next(),
        from = tape.tick
      while (tape.tick < end && tape.step(tape.tick === from ? command : 0)) {}
      return tape.tick - from
    },
    back() {
      const n = count(tape.tick - 1)
      const to = n ? first + (n - 1) * every : 0
      return tape.seek(Math.max(tape.earliest, to))
    },
    replay() {
      return tape.seek(Math.min(tape.latest, next()))
    },
  }
}
