// A compiled Veyra module describes itself in a custom section: functions,
// parameters, kernels and storage. A packaged game reads only the names,
// types and addresses. Keep those and leave the machine code untouched.
export function directory(bytes) {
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
  const text = JSON.stringify({
    version,
    arrays: arrays.map(({ name, ty, storage, offset, size }) => ({
      name,
      ty,
      storage,
      offset,
      size,
    })),
    globals: globals.map(({ name, ty }) => ({ name, ty })),
  })
  const body = Buffer.concat([Buffer.from([5]), Buffer.from('veyra' + text)])
  const length = []
  for (let n = body.length; ; n >>>= 7) {
    length.push(n > 127 ? (n & 127) | 128 : n)
    if (n < 128) break
  }
  return new Uint8Array(Buffer.concat([...pieces, Buffer.from([0, ...length]), body]))
}
