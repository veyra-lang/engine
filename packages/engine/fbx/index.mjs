import { binary } from '../app/binary.mjs'
// Conversion is an editor/import operation. Players only see the resulting
// embedded GLB, which shares the usual Veyra validation, rig and texture path.
import { inflateSync } from 'fflate'
import { packed, size } from './kernel.mjs'
import { packGLB } from '../assets/embedded.mjs'
import { assetLimits as limits, fail } from '../assets/bounds.mjs'
import { isPNG } from '../assets/png.mjs'
import { decodeGLB } from '../assets/glb.mjs'
import { importAsset } from '../assets/index.mjs'

let reader
const copy = data => new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
const text = new TextDecoder()
const check = err => {
  if (err)
    fail(
      [
        '',
        'Unable to read the FBX document.',
        'The FBX is damaged or exceeds the reader memory limit.',
        'Simplify this FBX. Use at most 256 nodes, 128 materials and 100,000 triangles.',
        'Use one linear or rigid skin per mesh, up to 128 bones, without dual-quaternion weights.',
        'Reduce the length, complexity or number of animation tracks in the FBX.',
      ][err] ?? 'Invalid FBX file.',
    )
}
function open(source) {
  if (!(source instanceof Uint8Array || source instanceof ArrayBuffer))
    throw TypeError('Expected FBX bytes.')
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source)
  if (bytes.length < 24 || bytes.length > limits.sourceBytes) fail('Use an FBX file up to 10 MiB.')
  if (!reader) {
    const raw = inflateSync(
      binary(packed),
      { out: new Uint8Array(size) },
    )
    reader = new WebAssembly.Module(raw)
  }
  const w = new WebAssembly.Instance(reader).exports
  w._initialize()
  const start = w.reserve(bytes.length)
  if (!start) check(3)
  new Uint8Array(w.memory.buffer, start, bytes.length).set(bytes)
  check(w.load(start, bytes.length))
  const info = () => new Uint32Array(w.memory.buffer, w.metadata(), 32)
  const values = () => new Float32Array(w.memory.buffer, w.values(), 32)
  const name = () => {
    const a = info()
    return text
      .decode(new Uint8Array(w.memory.buffer, a[16], a[17]))
      .replace(/[\x00-\x1f\x7f<>/\\]/g, ' ')
      .trim()
      .slice(0, 96)
  }
  return { w, info, values, name }
}
const types = { 1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4' }
function document() {
  const doc = {
    asset: { version: '2.0', generator: 'Veyra / ufbx 0.25.0' },
    scene: 0,
    scenes: [{ nodes: [] }],
    buffers: [{ byteLength: 0 }],
    bufferViews: [],
    accessors: [],
    nodes: [],
    meshes: [],
  }
  const pieces = []
  function view(data, target) {
    const byteOffset = doc.buffers[0].byteLength
    const byteLength = data.byteLength
    if (
      doc.bufferViews.length >= limits.views ||
      byteLength <= 0 ||
      byteLength + byteOffset > limits.fileBytes
    )
      fail('The converted GLB would exceed the 6 MiB Studio limit.')
    pieces.push([byteOffset, copy(data)])
    const next = (byteOffset + byteLength + 3) & ~3
    doc.buffers[0].byteLength = next
    return (
      doc.bufferViews.push({ buffer: 0, byteOffset, byteLength, ...(target ? { target } : {}) }) - 1
    )
  }
  function add(data, width, role, range) {
    const count = data.length / width
    if (!Number.isSafeInteger(count) || count < 1 || doc.accessors.length >= limits.accessors)
      fail('Invalid or oversized FBX buffer.')
    const componentType =
      data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5125
    if (!data.every(Number.isFinite)) fail('The FBX contains an invalid number.')
    const item = { type: types[width], count, componentType, bufferView: view(data, role) }
    if (range) {
      const min = (item.min = Array(width).fill(Infinity)),
        max = (item.max = Array(width).fill(-Infinity))
      for (let i = 0; i < data.length; i++) {
        const k = i % width
        min[k] = Math.min(min[k], data[i])
        max[k] = Math.max(max[k], data[i])
      }
    }
    return doc.accessors.push(item) - 1
  }
  return { doc, view, add, finish: () => packGLB(doc, pieces) }
}
function normalize(a, at, width) {
  let sum = 0
  for (let i = 0; i < width; i++) sum += a[at + i] ** 2
  if (!Number.isFinite(sum) || sum < 1e-20) fail('The FBX has a zero normal or rotation.')
  const scale = 1 / Math.sqrt(sum)
  for (let i = 0; i < width; i++) a[at + i] *= scale
}
const unit = x => Math.min(1, Math.max(0, x))
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
function convert(source, sampleRate) {
  const { w, info, values, name } = open(source)
  const [count, animations, version, ascii, morphs, textureCount] = info()
  const stats = {
    sampleRate,
    version,
    ascii: Boolean(ascii),
    metersPerUnit: values()[0],
    vertices: 0,
    triangles: 0,
    joints: 0,
    tracks: 0,
    keys: 0,
  }
  const warnings = new Set()
  if (morphs) warnings.add('Blend shapes are not converted. Only the base shape is retained.')
  const { doc, view, add, finish } = document()
  const colors = new Map(),
    images = new Map()
  function material(id, pointer, length, uv) {
    const key = id + '/' + uv
    if (colors.has(key)) return colors.get(key)
    const [r, g, b, m, rough] = values()
    const pbr = {
      baseColorFactor: [unit(r), unit(g), unit(b), 1],
      metallicFactor: unit(m),
      roughnessFactor: unit(rough),
    }
    if (length && length <= limits.fileBytes && uv) {
      const bytes = new Uint8Array(w.memory.buffer, pointer, length)
      if (isPNG(bytes)) {
        if (!images.has(pointer)) {
          const image =
            (doc.images ??= []).push({ bufferView: view(bytes.slice()), mimeType: 'image/png' }) - 1
          const id = (doc.textures ??= []).push({ source: image }) - 1
          images.set(pointer, id)
        }
        pbr.baseColorTexture = { index: images.get(pointer) }
      }
    }
    const index = (doc.materials ??= []).push({ name: name(), pbrMetallicRoughness: pbr }) - 1
    colors.set(key, index)
    return index
  }
  const parents = []
  for (let i = 0; i < count; i++) {
    check(w.node(i))
    const [parent, parts, joints, weights, uv, tint] = info()
    const src = values()
    const node = {
      name: name() || 'FBX ' + i,
      translation: Array.from(src.subarray(0, 3)),
      rotation: Array.from(src.subarray(3, 7)),
      scale: Array.from(src.subarray(7, 10)),
    }
    normalize(node.rotation, 0, 4)
    doc.nodes[i] = node
    parents.push(parent - 1)
    if (!parts) continue
    const primitives = []
    let fallback = false
    if (weights > 8) warnings.add('Skin weights were normalized to the eight largest influences.')
    for (let part = 0; part < parts; part++) {
      check(w.part(i, part))
      const [n, at, num, offset, rigid, , mat, imageAt, bytes] = info()
      if (!n) continue
      stats.vertices += n
      stats.triangles += num / 3
      const lanes = new Float32Array(w.memory.buffer, at, n * 24)
      const bones = new Uint16Array(w.memory.buffer, at, n * 48)
      const elements = new Uint32Array(w.memory.buffer, offset, num)
      const primitive = {
        attributes: {},
        indices: add(n < 65535 ? Uint16Array.from(elements) : elements.slice(), 1, 34963),
      }
      const attr = primitive.attributes
      function lane(start, width, array = Float32Array, step = 24, data = lanes) {
        const values = new array(n * width)
        for (let v = 0, t = 0; v < n; v++)
          for (let k = 0; k < width; k++) values[t++] = data[v * step + start + k]
        return values
      }
      attr.POSITION = add(lane(0, 3), 3, 34962, true)
      const normals = lane(3, 3)
      for (let k = 0; k < n; k++) normalize(normals, 3 * k, 3)
      attr.NORMAL = add(normals, 3, 34962)
      if (uv) attr.TEXCOORD_0 = add(lane(6, 2), 2, 34962)
      if (tint) attr.COLOR_0 = add(lane(8, 4).map(unit), 4, 34962)
      if (joints) {
        for (let set = 0; set < (weights > 4 ? 2 : 1); set++) {
          attr['JOINTS_' + set] = add(lane(40 + 4 * set, 4, Uint16Array, 48, bones), 4, 34962)
          attr['WEIGHTS_' + set] = add(lane(12 + 4 * set, 4), 4, 34962)
        }
        if (rigid) fallback = true
      }
      if (mat) primitive.material = material(mat, imageAt, bytes, uv)
      primitives.push(primitive)
    }
    if (!primitives.length) continue
    const mesh = doc.meshes.push({ primitives, name: node.name }) - 1
    if (!joints) {
      node.mesh = mesh
      continue
    }
    const bindings = [],
      jointIds = []
    for (let j = 0; j < joints; j++) {
      check(w.bone(i, j))
      jointIds.push(info()[0])
      bindings.push(...values().subarray(0, 16))
    }
    if (fallback) {
      jointIds.push(i)
      bindings.push(...identity)
    }
    if (jointIds.length > limits.joints || new Set(jointIds).size !== jointIds.length) check(4)
    const skin =
      (doc.skins ??= []).push({
        joints: jointIds,
        inverseBindMatrices: add(new Float32Array(bindings), 16),
      }) - 1
    stats.joints += jointIds.length
    // glTF ignores the skinned mesh transform. Leave the imported node in
    // the hierarchy, and bind a separate identity root to those joints.
    const slot = count + skin
    doc.nodes[slot] = { name: node.name + ' skin', skin, mesh }
    doc.scenes[0].nodes.push(slot)
  }
  if (!doc.meshes.length) fail('The FBX has no visible polygon meshes.')
  for (const [i, parent] of parents.entries()) {
    if (parent < 0) doc.scenes[0].nodes.push(i)
    else (doc.nodes[parent].children ??= []).push(i)
  }
  if (textureCount > images.size)
    warnings.add(
      'Only embedded PNG base-color maps with primary UVs are copied. External images are not opened.',
    )
  for (let c = 0; c < animations; c++) {
    check(w.animation(c, sampleRate))
    const total = info()[0]
    const clip = { name: name() || 'Take ' + (c + 1), samplers: [], channels: [] }
    for (let j = 0; j < total; j++)
      for (let k = 0; k < 3; k++) {
        check(w.track(j, k))
        const [id, samples, ptr] = info()
        if (!samples) continue
        stats.tracks++
        stats.keys += samples
        if (stats.tracks > limits.tracks || stats.keys > limits.keyframes) check(5)
        const width = k === 1 ? 4 : 3
        const src = new Float32Array(w.memory.buffer, ptr, (width + 1) * samples)
        const times = new Float32Array(samples),
          values = new Float32Array(samples * width)
        let size = 0
        for (let n = 0; n < samples; n++) {
          const index = n * (width + 1),
            time = src[index]
          if (time < 0 || time > limits.clipSeconds || (size && time < times[size - 1])) check(5)
          // Two source times can round to the same float. Use the final
          // sample at that instant, never emit duplicate glTF key times.
          if (size && time === times[size - 1]) size--
          times[size] = time
          values.set(src.subarray(index + 1, index + 1 + width), size * width)
          if (width === 4) normalize(values, size * width, 4)
          size++
        }
        const input = add(times.subarray(0, size), 1, undefined, true)
        const output = add(values.subarray(0, size * width), width)
        const sampler = clip.samplers.push({ input, output, interpolation: 'LINEAR' }) - 1
        clip.channels.push({
          sampler,
          target: { node: id, path: ['translation', 'rotation', 'scale'][k] },
        })
      }
    if (clip.channels.length) (doc.animations ??= []).push(clip)
  }
  const glb = finish()
  decodeGLB(glb)
  return { glb, stats, warnings: Array.from(warnings) }
}
export function convertFBX(bytes, { sampleRate = 60 } = {}) {
  if (![30, 60, 120].includes(sampleRate))
    throw RangeError('Choose 30, 60 or 120 samples per second.')
  try {
    return convert(bytes, sampleRate)
  } catch (err) {
    if (err instanceof WebAssembly.RuntimeError || err instanceof WebAssembly.CompileError)
      fail('FBX conversion stopped. Try a smaller polygon mesh.')
    throw err
  }
}
export function importFBX(bytes, { id = 'art1', name = 'model.fbx', sampleRate } = {}) {
  const { glb, stats, warnings } = convertFBX(bytes, { sampleRate })
  const filename = /\.fbx$/i.test(name) ? name.slice(0, -4) + '.glb' : name
  const asset = importAsset(glb, { id, name: filename })
  return { asset, stats, warnings }
}
