export const pointLimit = 524288
const byteLimit = 128 << 20
const types = {
  char: ['getInt8', 1],
  int8: ['getInt8', 1],
  uchar: ['getUint8', 1],
  uint8: ['getUint8', 1],
  short: ['getInt16', 2],
  int16: ['getInt16', 2],
  ushort: ['getUint16', 2],
  uint16: ['getUint16', 2],
  int: ['getInt32', 4],
  int32: ['getInt32', 4],
  uint: ['getUint32', 4],
  uint32: ['getUint32', 4],
  float: ['getFloat32', 4],
  float32: ['getFloat32', 4],
  double: ['getFloat64', 8],
  float64: ['getFloat64', 8],
}
function output(n) {
  if (!Number.isSafeInteger(n) || n < 1 || n > pointLimit)
    throw RangeError('Use 1–524288 Gaussians.')
  return {
    count: n,
    positions: new Float32Array(n * 3),
    scales: new Float32Array(n * 3),
    rotations: new Float32Array(n * 4),
    colors: new Float32Array(n * 4),
  }
}
function validate(a, i) {
  for (let j = 0; j < 3; j++) {
    const k = 3 * i + j
    if (!(Math.abs(a.positions[k]) <= 1e6 && a.scales[k] > 0 && a.scales[k] <= 1e5))
      throw RangeError('Invalid Gaussian centre or standard deviation.')
  }
  const q = a.rotations,
    k = i * 4
  const l = Math.hypot(q[k], q[k + 1], q[k + 2], q[k + 3])
  if (!Number.isFinite(l) || l < 1e-9) throw RangeError('Expected a nonzero quaternion.')
  for (let j = 0; j < 4; j++) {
    q[k + j] /= l
    if (!(a.colors[k + j] >= 0 && a.colors[k + j] <= 1))
      throw RangeError('Invalid Gaussian colour or opacity.')
  }
}
function splat(view) {
  if (view.byteLength % 32) throw RangeError('A .splat file contains complete 32-byte records.')
  const out = output(view.byteLength / 32)
  for (let i = 0; i < out.count; i++) {
    const p = 32 * i
    for (let j = 0; j < 3; j++) {
      out.positions[3 * i + j] = view.getFloat32(p + 4 * j, true)
      out.scales[3 * i + j] = view.getFloat32(p + 12 + 4 * j, true)
    }
    for (let j = 0; j < 4; j++) {
      out.colors[4 * i + j] = view.getUint8(p + 24 + j) / 255
      out.rotations[4 * i + j] = (view.getUint8(p + 28 + ((j + 1) & 3)) - 128) / 128
    }
    validate(out, i)
  }
  return out
}
function ply(view) {
  const raw = new Uint8Array(view.buffer, view.byteOffset, Math.min(view.byteLength, 65536))
  let first = 0
  const lines = []
  for (let i = 0; i < raw.length; i++)
    if (raw[i] === 10) {
      const line = new TextDecoder('ascii').decode(raw.subarray(first, i)).trim()
      first = i + 1
      if (line === 'end_header') break
      lines.push(line)
      if (lines.length > 1024) throw RangeError('PLY header too large.')
    }
  if (
    lines.shift() !== 'ply' ||
    !/^format\s+binary_little_endian\s+1\.0$/.test(lines.shift() ?? '') ||
    !first ||
    new TextDecoder().decode(raw.subarray(0, first)).trim().split('\n').at(-1).trim() !==
      'end_header'
  )
    throw TypeError('Expected a binary little-endian vertex PLY file.')
  let stride = 0,
    count = 0
  const fields = new Map()
  for (const line of lines) {
    if (!line || /^(comment|obj_info)(\s|$)/.test(line)) continue
    const [tag, type, name, ...rest] = line.split(/\s+/)
    if (tag === 'element' && type === 'vertex' && !count && !rest.length && /^[0-9]+$/.test(name)) {
      count = Number(name)
      continue
    }
    if (
      tag !== 'property' ||
      !count ||
      !Object.hasOwn(types, type) ||
      !name ||
      rest.length ||
      fields.has(name)
    )
      throw TypeError('Use a single vertex element with unique scalar fields.')
    const [key, size] = types[type]
    fields.set(name, { key, offset: stride })
    stride += size
  }
  for (const key of [
    'x',
    'y',
    'z',
    'scale_0',
    'scale_1',
    'scale_2',
    'rot_0',
    'rot_1',
    'rot_2',
    'rot_3',
    'opacity',
    'f_dc_0',
    'f_dc_1',
    'f_dc_2',
  ])
    if (!fields.has(key)) throw TypeError('Missing Gaussian PLY property ' + key)
  if (first + count * stride !== view.byteLength)
    throw RangeError('PLY data length does not match the header.')
  const result = output(count)
  const at = (name, p) => {
    const { key, offset } = fields.get(name)
    const v = view[key](p + offset, true)
    if (!Number.isFinite(v)) throw RangeError('Non-finite Gaussian property.')
    return v
  }
  for (let i = 0; i < count; i++) {
    const p = first + i * stride
    for (let k = 0; k < 3; k++) {
      result.positions[3 * i + k] = at('xyz'[k], p)
      result.scales[3 * i + k] = Math.exp(at('scale_' + k, p))
      result.colors[4 * i + k] = Math.max(
        0,
        Math.min(1, 0.5 + at('f_dc_' + k, p) * 0.28209479177387814),
      )
      result.rotations[4 * i + k] = at('rot_' + (k + 1), p)
    }
    result.rotations[4 * i + 3] = at('rot_0', p)
    result.colors[4 * i + 3] = 1 / (1 + Math.exp(-at('opacity', p)))
    validate(result, i)
  }
  return result
}
export function readSplats(input, format = 'auto') {
  if (
    !(input instanceof ArrayBuffer || ArrayBuffer.isView(input)) ||
    input.byteLength < 4 ||
    input.byteLength > byteLimit
  )
    throw RangeError('Provide Gaussian data up to 128 MiB.')
  const view =
    input instanceof ArrayBuffer
      ? new DataView(input)
      : new DataView(input.buffer, input.byteOffset, input.byteLength)
  if (format === 'auto') {
    const sig = view.getUint32(0)
    format = sig === 0x706c790a || sig === 0x706c790d ? 'ply' : 'splat'
  }
  if (format === 'ply') return ply(view)
  if (format === 'splat') return splat(view)
  throw TypeError('Expected ply or splat.')
}
