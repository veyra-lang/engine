// Shared fixed-memory checkpoints for source games and compiled players.
export function fixedLayout(vm) {
  const m = vm.manifest
  if (m.growth) throw TypeError('Use fixed capacities for a game with random-access replay.')
  const size = m.arrays.reduce((last, a) => Math.max(last, a.offset + a.bytes), 0)
  const globals = m.globals.filter(v => !v.name.startsWith('$')).map(v => vm.exports[v.name])
  return { size, globals, width: size + 8 * globals.length }
}
// Two MiB hold about five minutes of a small game. A large scene gets room for
// 32 checkpoints, up to 32 MiB.
export const historyFor = (bytes, width) =>
  bytes ?? Math.max(2 * 1048576, Math.min(32 * 1048576, 32 * width))
export class History {
  constructor(vm, { maxHistory, interval, historyTicks }) {
    const { size, width, globals } = fixedLayout(vm)
    this.globals = globals
    this.memory = size ? new Uint8Array(vm.exports.memory.buffer, 0, size) : null
    this.width = width
    this.interval = interval
    this.blocks = Math.min(
      Math.ceil(historyTicks / interval) + 1,
      Math.floor(historyFor(maxHistory, width) / width),
    )
    this.slots = new Array(this.blocks)
    this.latest = 0
    this.first = 0
    this.used = 0
    this.save(0)
  }
  save(tick) {
    if (tick % this.interval) return
    const index = (tick / this.interval) % this.blocks
    const slot = (this.slots[index] ??= {
      data: new Uint8Array(this.memory?.length ?? 0),
      values: new Float64Array(this.globals.length),
      time: -1,
    })
    if (slot.time === -1) this.used += this.width
    slot.time = tick
    if (this.memory) slot.data.set(this.memory)
    for (let i = 0; i < this.globals.length; i++) slot.values[i] = this.globals[i].value
    this.first = Math.max(this.first, tick - (this.blocks - 1) * this.interval)
  }
  dropBefore(tick) {
    // A block starts at a complete checkpoint. Its following inputs must
    // all still be in the command ring, including after a backward branch.
    const first = Math.ceil(tick / this.interval) * this.interval
    this.first = Math.max(this.first, first)
  }
  restore(tick) {
    const index = Math.floor(tick / this.interval) % this.blocks
    const saved = this.slots[index]
    if (!saved || saved.time !== tick - (tick % this.interval)) throw Error('Missing checkpoint.')
    if (this.memory) this.memory.set(saved.data)
    for (let i = 0; i < this.globals.length; i++) this.globals[i].value = saved.values[i]
    return saved.time
  }
  dispose() {
    this.slots = []
    this.globals = []
    this.memory = null
    this.used = 0
  }
}
