// One running game. The same class drives a browser page, a headless
// playtest and a frame recorder. It holds no compiler and no history, so
// a step costs the rules and nothing else.
import { instantiate } from '@veyra-lang/veyra'
import { readers } from '../play/frame.mjs'
import { loadState, saveState, stateHash, stateParts } from './state.mjs'
export { stateHash }

export class Simulation {
  #module
  #fuel
  #parts
  #reader
  constructor(project, program, { fuel = 50000000 } = {}) {
    if (!Number.isInteger(fuel) || fuel < 1 || fuel > 2147483647)
      throw RangeError('Choose a positive number of work units per tick.')
    this.project = project
    this.#fuel = fuel
    this.#module = program instanceof WebAssembly.Module ? program : new WebAssembly.Module(program)
    this.reset()
  }
  #call(name, ...args) {
    const { exports } = this.vm
    if (exports.$fuel) exports.$fuel.value = this.#fuel
    this.vm.call(name, ...args)
  }
  // A fresh instance is the only restart that also clears state which the
  // rules forgot to reset. A replay therefore starts exactly like a page.
  reset() {
    this.vm = instantiate(this.#module)
    this.#parts = stateParts(this.vm)
    this.#reader = readers(this.project, this.vm)
    this.#call('playReset')
    this.#reader.validate(0)
  }
  get tick() {
    return this.vm.exports.playTick.value
  }
  get seconds() {
    return this.tick / this.project.hz
  }
  get result() {
    return this.#reader.result()
  }
  get state() {
    return this.#reader.state()
  }
  get values() {
    return this.#reader.values()
  }
  get events() {
    return this.#reader.events()
  }
  get hash() {
    return stateHash(this.vm, this.#parts)
  }
  frame() {
    return this.#reader.frame()
  }
  step(command = 0) {
    if (this.result !== 'running') return false
    const next = this.tick + 1
    this.#call('playStep', command | 0)
    this.#reader.validate(next)
    return true
  }
  // A bot can try a move and take it back.
  snapshot() {
    return saveState(this.#parts)
  }
  restore(snapshot) {
    loadState(this.#parts, snapshot)
  }
}
