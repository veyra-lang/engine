export const hz = 120
export const controls = Object.freeze({
  forward: 1,
  brake: 2,
  left: 4,
  right: 8,
  leanLeft: 16,
  leanRight: 32,
  jump: 64,
  retry: 128,
})
export function machine(input) {
  const wasm = input instanceof WebAssembly.Module ? input : new WebAssembly.Module(input)
  const e = new WebAssembly.Instance(wasm, { math: Math }).exports
  const meta = JSON.parse(
    new TextDecoder().decode(WebAssembly.Module.customSections(wasm, 'veyra')[0]),
  )
  const a = Object.create(null),
    s = Object.create(null)
  for (const entry of meta.arrays) {
    const [label, key] = entry.name.split('.')
    const Type =
      entry.storage === 'byte'
        ? Uint8Array
        : entry.ty === 'real'
          ? Float32Array
          : entry.ty === 'double'
            ? Float64Array
            : Int32Array
    const values = new Type(e.memory.buffer, entry.offset, entry.size)
    if (key) (a[label] ??= Object.create(null))[key] = values
    else a[label] = values
  }
  for (const state of meta.globals)
    if (e[state.name])
      Object.defineProperty(s, state.name, {
        enumerable: true,
        get: () => (state.ty === 'bool' ? !!e[state.name].value : e[state.name].value),
      })
  let runId = 0
  function start(id) {
    if (!Number.isInteger(id) || id < 1 || id > 40) throw RangeError('Choose course 1 to 40')
    if (!e.start(id)) throw Error('Course ' + id + ' is incomplete: ' + s.configError)
    runId++
  }
  return {
    e,
    a,
    s,
    start,
    get runId() {
      return runId
    },
    bytes: e.memory.buffer.byteLength,
  }
}
