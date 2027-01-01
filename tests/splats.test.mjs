import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSplatCloud, readSplats } from '@veyra-lang/engine/splats'
import { Perspective, Mat4 } from '@veyra-lang/engine/render'
function file() {
  const buf = Buffer.alloc(48).subarray(8, 40)
  for (let i = 0; i < 6; i++) buf.writeFloatLE(i + 1, 4 * i)
  buf.set([255, 51, 0, 153, 255, 128, 128, 128], 24)
  return buf
}
function ply(edit = s => s) {
  const data = {
    y: 2,
    z: 3,
    x: 1,
    nx: 0,
    scale_0: Math.log(4),
    scale_1: Math.log(5),
    scale_2: Math.log(6),
    rot_0: 1,
    rot_1: 0,
    rot_2: 0,
    rot_3: 0,
    opacity: Math.log(1.5),
    f_dc_0: 2,
    f_dc_1: -0.3 / 0.28209479177387814,
    f_dc_2: -2,
    f_rest_0: 1,
  }
  const header = edit(
    [
      'ply',
      'format binary_little_endian 1.0',
      'comment local fixture',
      'element vertex 1',
      ...Object.keys(data).map(name => 'property float ' + name),
      'end_header',
      '',
    ].join('\r\n'),
  )
  return Buffer.concat([
    Buffer.from(header),
    Buffer.from(Float32Array.from(Object.values(data)).buffer),
  ])
}
test('binary PLY field order, logarithmic scales, WXYZ, opacity and base colour agree with a 32-byte splat record', () => {
  const a = readSplats(file()),
    b = readSplats(ply())
  assert.equal(a.count, 1)
  assert.deepEqual([...a.positions], [1, 2, 3])
  assert.deepEqual([...a.rotations], [0, 0, 0, 1])
  for (const k of ['positions', 'rotations', 'scales', 'colors'])
    for (let j = 0; j < a[k].length; j++) assert.ok(Math.abs(a[k][j] - b[k][j]) < 0.00001)
})
test('a stable signed radix sort agrees with independent camera-space depth, including ties, scale and rotation', () => {
  let seed = 1954
  const next = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const n = 65536
  const positions = Float32Array.from({ length: n * 3 }, () => Math.floor(next() * 27 - 13))
  const scales = new Float32Array(n * 3).fill(0.02),
    rotations = Float32Array.from({ length: n * 4 }, (_, j) => Number(j % 4 === 3))
  const c = createSplatCloud({
    positions,
    scales,
    rotations,
    colors: new Float32Array(n * 4).fill(0.9),
  })
  const cam = new Perspective()
  assert.throws(() => c.indices())
  c.mesh.scale.set(3, 0.7, 1.4)
  c.mesh.rotation.set(0.4, 1.1, 0.2)
  for (const signed of [1, -1]) {
    cam.position.set(4, 8, 20 * signed)
    cam.lookAt(0, 0, 0)
    assert.equal(c.prepare(cam), true)
    const m = new Mat4().multiplyMatrices(cam.matrixWorldInverse, c.mesh.matrixWorld).elements
    const depths = Float32Array.from(
      { length: n },
      (_, i) =>
        m[2] * positions[i * 3] + m[6] * positions[i * 3 + 1] + m[10] * positions[i * 3 + 2],
    )
    const order = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => depths[a] - depths[b])
    assert.deepEqual(c.indices(), order)
    cam.position.set(-9, 0, 0)
    assert.equal(c.prepare(cam), false)
  }
  assert.equal(c.sorts, 2)
  assert.equal(c.bytes, 116 * n + 1024)
  c.dispose()
  assert.equal(c.bytes, 0)
  assert.throws(() => c.prepare(cam))
})
test('rotated anisotropic scales produce the intended covariance and invalid files are rejected', () => {
  const d = readSplats(file())
  d.rotations.set([0, 0, Math.SQRT1_2, Math.SQRT1_2])
  const g = createSplatCloud(d)
  g.prepare(new Perspective())
  const a = g.mesh.geometry.attributes.upper.array
  for (const [k, x] of [25, 0, 0, 16, 0, 36].entries()) assert.ok(Math.abs(a[3 + k] - x) < 0.0001)
  g.dispose()
  const bad = file()
  bad.writeFloatLE(NaN, 0)
  const zero = file()
  zero.fill(128, 28)
  for (const input of [
    Buffer.alloc(0),
    Buffer.alloc(31),
    file().slice(1),
    bad,
    zero,
    ply().slice(0, -1),
    ply(s => s.replace('vertex 1', 'vertex 100000000')),
    ply(s => s.replace('scale_2', 'scale_1')),
    ply(s => s.replace('binary_little_endian', 'ascii')),
    ply(s => s.replace('property float z', 'property list uchar float z')),
    ply(s => s.replace('end_header', 'broken')),
  ])
    assert.throws(() => readSplats(input))
})
