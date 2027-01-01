import { pointLimit } from './read.mjs'
import { vertex, fragment } from './shader.mjs'
import { Mat4, Vec2, Vec3, Quat, RGB } from '../render/math.mjs'
import { Mesh } from '../render/scene.mjs'
import { Geometry, InstanceBuffer, DynamicDrawUsage } from '../render/geometry.mjs'
import { Program } from '../render/paint.mjs'
export { readSplats } from './read.mjs'
const stride = 13
function prepare(input, colorSpace) {
  const { positions, scales, rotations, colors } = input
  const n = positions?.length / 3
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    n > pointLimit ||
    scales?.length !== 3 * n ||
    rotations?.length !== 4 * n ||
    colors?.length !== 4 * n
  )
    throw RangeError('Provide matching Gaussian positions, scales, rotations and colours.')
  const payload = new Float32Array(n * stride)
  const origin = new Vec3(),
    q = new Quat(),
    s = new Vec3(),
    m = new Mat4(),
    rgb = new RGB()
  for (let i = 0; i < n; i++) {
    const at = i * stride
    for (let k = 0; k < 3; k++) {
      const x = positions[i * 3 + k],
        v = scales[i * 3 + k]
      if (!Number.isFinite(x) || Math.abs(x) > 1e6 || !Number.isFinite(v) || v <= 0 || v > 1e5)
        throw RangeError('Invalid Gaussian dimensions.')
      payload[at + k] = x
    }
    for (let k = 0; k < 4; k++) {
      const c = colors[4 * i + k],
        r = rotations[4 * i + k]
      if (!Number.isFinite(c) || !Number.isFinite(r) || c < 0 || c > 1 || Math.abs(r) > 1e6)
        throw RangeError('Invalid colour or orientation.')
    }
    q.fromArray(rotations, 4 * i)
    if (q.dot(q) < 1e-18) throw RangeError('Expected a nonzero quaternion.')
    m.compose(origin, q.normalize(), s.fromArray(scales, 3 * i))
    const a = m.elements
    let j = at + 3
    for (let r = 0; r < 3; r++)
      for (let c = r; c < 3; c++)
        payload[j++] = a[r] * a[c] + a[r + 4] * a[c + 4] + a[r + 8] * a[c + 8]
    rgb.setRGB(colors[i * 4], colors[i * 4 + 1], colors[i * 4 + 2], colorSpace)
    payload[at + 9] = rgb.r
    payload[at + 10] = rgb.g
    payload[at + 11] = rgb.b
    payload[at + 12] = colors[i * 4 + 3]
  }
  return payload
}
// A stable radix sort of signed camera-space depths. Translation does not
// change their order, so only the linear part of the camera Z row matters.
export function createSplatCloud(input, { colorSpace = 'srgb' } = {}) {
  if (!['srgb', 'linear'].includes(colorSpace)) throw RangeError('Use srgb or linear base colour.')
  let source = prepare(input, colorSpace)
  const count = source.length / stride
  let order = new Uint32Array(count),
    scratch = new Uint32Array(count),
    depth = new Float32Array(count)
  let keys = new Uint32Array(depth.buffer),
    bins = new Uint32Array(256)
  let packed = new InstanceBuffer(new Float32Array(source.length), stride).setUsage(
    DynamicDrawUsage,
  )
  const geometry = new Geometry({
    positions: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0],
    indices: [0, 1, 2, 0, 2, 3],
  })
  geometry.instanceCount = count
  geometry
    .setAttribute('center3', packed.field(3, 0))
    .setAttribute('upper', packed.field(3, 3))
    .setAttribute('lower', packed.field(3, 6))
    .setAttribute('tint', packed.field(4, 9))
  const viewport = new Vec2(1, 1)
  const material = new Program({
    uniforms: { viewport: { value: viewport } },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: 'both',
  })
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  let rx = NaN,
    ry = NaN,
    rz = NaN,
    sorts = 0,
    closed = false
  function sort(m) {
    if (closed) throw Error('Splat cloud was disposed.')
    const x = m[2],
      y = m[6],
      z = m[10]
    if (rx === x && ry === y && rz === z) return false
    if (![x, y, z].every(Number.isFinite)) throw RangeError('Invalid camera transform.')
    rx = x
    ry = y
    rz = z
    for (let i = 0, k = 0; i < count; i++, k += stride) {
      order[i] = i
      const d = x * source[k] + y * source[k + 1] + z * source[k + 2]
      depth[i] = d === 0 ? 0 : d
      const bits = keys[i]
      keys[i] = bits & 0x80000000 ? ~bits : bits ^ 0x80000000
    }
    for (let shift = 0; shift < 32; shift += 8) {
      bins.fill(0)
      for (let k = 0; k < count; k++) bins[(keys[order[k]] >>> shift) & 255]++
      let base = 0
      for (let j = 0; j < 256; j++) {
        const n = bins[j]
        bins[j] = base
        base += n
      }
      for (let k = 0; k < count; k++) {
        const id = order[k]
        scratch[bins[(keys[id] >>> shift) & 255]++] = id
      }
      const old = order
      order = scratch
      scratch = old
    }
    const a = packed.array
    for (let j = 0, k = 0; j < count; j++) {
      const at = order[j] * stride
      for (let c = 0; c < stride; c++) a[k++] = source[at + c]
    }
    packed.needsUpdate = true
    sorts++
    return true
  }
  mesh.onBeforeRender = renderer => {
    const target = renderer.getRenderTarget()
    if (target) viewport.set(target.width, target.height)
    else renderer.getDrawingBufferSize(viewport)
    sort(mesh.modelViewMatrix.elements)
  }
  const cameraSpace = new Mat4()
  return {
    mesh,
    count,
    get sorts() {
      return sorts
    },
    get bytes() {
      return closed
        ? 0
        : source.byteLength +
            packed.array.byteLength +
            order.byteLength +
            scratch.byteLength +
            depth.byteLength +
            bins.byteLength
    },
    prepare(camera) {
      if (!camera?.isCamera) throw TypeError('Use an engine camera.')
      camera.updateWorldMatrix(true, false)
      mesh.updateWorldMatrix(true, false)
      return sort(
        cameraSpace.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld).elements,
      )
    },
    indices() {
      if (closed || !sorts) throw Error('Prepare the cloud for a camera first.')
      return order.slice()
    },
    dispose() {
      if (closed) return
      mesh.removeFromParent()
      mesh.onBeforeRender = null
      geometry.dispose()
      material.dispose()
      for (const name of ['center3', 'upper', 'lower', 'tint']) geometry.deleteAttribute(name)
      geometry.instanceCount = 0
      source = packed = order = scratch = depth = keys = bins = null
      closed = true
    },
  }
}
