// One running game. The same class drives a browser page, a headless
// playtest and a frame recorder. It holds no compiler and no history, so
// a step costs the rules and nothing else.
import { instantiate } from '@veyra-lang/veyra'
import { readers } from '../play/frame.mjs'

const add = (h, w) => {
  let k = Math.imul(w, 0xcc9e2d51)
  k = Math.imul((k << 15) | (k >>> 17), 0x1b873593)
  h ^= k
  return (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0
}
function finish(h) {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}
function layout(vm) {
  if (vm.manifest.growth) throw TypeError('Use fixed capacities in the rules of a replayable game.')
  const globals = vm.manifest.globals
    .filter(g => !g.name.startsWith('$'))
    .map(g => vm.exports[g.name])
  const lanes = vm.manifest.arrays.map(a => {
    const words = a.bytes >>> 2
    const memory = vm.exports.memory.buffer
    return {
      words: new Uint32Array(memory, a.offset, words),
      tail: new Uint8Array(memory, a.offset + words * 4, a.bytes - words * 4),
    }
  })
  const size = vm.manifest.arrays.reduce((n, a) => Math.max(n, a.offset + a.bytes), 0)
  const memory = size ? new Uint8Array(vm.exports.memory.buffer, 0, size) : null
  return { globals, lanes, memory }
}
const cell = new DataView(new ArrayBuffer(8))
/** Hash every state and buffer of a program. Fuel and padding never take part. */
export function stateHash(vm, parts = layout(vm)) {
  let h = 0x2c1b3c6d
  for (const g of parts.globals) {
    cell.setFloat64(0, g.value)
    h = add(add(h, cell.getInt32(0)), cell.getInt32(4))
  }
  for (const { words, tail } of parts.lanes) {
    for (let i = 0; i < words.length; i++) h = add(h, words[i])
    for (let i = 0; i < tail.length; i++) h = add(h, tail[i])
  }
  return finish(h).toString(16).padStart(8, '0')
}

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
    this.#parts = layout(this.vm)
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
    const { globals, memory } = this.#parts
    return { values: globals.map(g => g.value), memory: memory?.slice() ?? null }
  }
  restore({ values, memory }) {
    const parts = this.#parts
    if (values.length !== parts.globals.length || memory?.length !== parts.memory?.length)
      throw TypeError('This snapshot belongs to a different program.')
    parts.memory?.set(memory)
    parts.globals.forEach((g, i) => (g.value = values[i]))
  }
}
