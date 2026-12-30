// A compiled Veyra module describes itself in a custom section: functions,
// parameters, kernels and storage. A packaged game reads only the names,
// types and addresses. Keep those and leave the machine code untouched.
// `scripts` is the text of the scripts that read the module. When it is given,
// a name that they never mention is left out too. The scripts must not build
// such names from parts.
export function directory(bytes, scripts) {
  const pieces = [bytes.subarray(0, 8)]
  let at = 8
  const whole = () => {
    let value = 0,
      shift = 0,
      byte
    do {
      byte = bytes[at++]
      value += (byte & 127) * 2 ** shift
      shift += 7
    } while (byte & 128)
    return value
  }
  while (at < bytes.length) {
    const start = at,
      id = bytes[at++],
      size = whole(),
      end = at + size
    const name =
      id === 0 ? new TextDecoder().decode(bytes.subarray(at + 1, at + 1 + bytes[at])) : ''
    if (name !== 'veyra') pieces.push(bytes.subarray(start, end))
    at = end
  }
  const [section] = WebAssembly.Module.customSections(new WebAssembly.Module(bytes), 'veyra')
  const { version, arrays, globals, growth } = JSON.parse(new TextDecoder().decode(section))
  if (growth) throw Error('A packaged game uses fixed storage')
  const words = scripts && new Set(scripts.match(/[A-Za-z_][A-Za-z_0-9]*/g))
  const used = ({ name }) => !words || name.split('.').every(part => words.has(part))
  const text = JSON.stringify({
    version,
    arrays: arrays.filter(used).map(({ name, ty, storage, offset, size }) => ({
      name,
      ty,
      storage,
      offset,
      size,
    })),
    globals: globals.filter(used).map(({ name, ty }) => ({ name, ty })),
  })
  const body = Buffer.concat([Buffer.from([5]), Buffer.from('veyra' + text)])
  const length = []
  for (let n = body.length; ; n >>>= 7) {
    length.push(n > 127 ? (n & 127) | 128 : n)
    if (n < 128) break
  }
  return new Uint8Array(Buffer.concat([...pieces, Buffer.from([0, ...length]), body]))
}
