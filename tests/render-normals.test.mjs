import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Geometry, Attribute, InstanceBuffer, Vec3, Quat, Mat4 } from '@veyra-lang/engine/render'
import { embedRig, createPose } from '../packages/engine/assets/pose.mjs'

// The digests come from the JavaScript loops that these modules replaced.
// Inputs use whole-number steps, so they are the same on every machine.
const digest = (...arrays) => {
  const hash = createHash('sha256')
  for (const a of arrays) hash.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
  return hash.digest('hex').slice(0, 16)
}
function numbers(seed) {
  let state = seed
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}
function sheet(n, seed = 7) {
  const next = numbers(seed)
  const positions = new Float32Array(n * n * 3),
    indices = []
  for (let i = 0; i < n * n; i++) {
    positions.set([(i % n) + next() * 0.5, next() * 3, Math.floor(i / n) + next() * 0.5], 3 * i)
    if (i % n < n - 1 && i < n * (n - 1)) indices.push(i, i + n, i + 1, i + 1, i + n, i + n + 1)
  }
  return new Geometry({ positions, indices })
}
const normals = g => g.computeVertexNormals().attributes.normal.array

test('vertex normals match the values of the former JavaScript loop', () => {
  assert.equal(digest(normals(sheet(3))), '1cd8e4b82b4f48f7')
  assert.equal(digest(normals(sheet(120))), '94bb37207ed8e799')
  assert.equal(digest(normals(sheet(40).toNonIndexed())), '11acb1cc8080fe12')
})
test('a mesh larger than the working memory gives the same normals', () => {
  assert.equal(digest(normals(sheet(270))), '77446a96205413fb')
  // More vertices than fit at once. The corners are far apart.
  const count = 1048580,
    small = sheet(9),
    positions = new Float32Array(3 * count),
    place = i => (i * 12983) % count
  small.attributes.position.array.forEach((v, i) => {
    positions[3 * place(Math.floor(i / 3)) + (i % 3)] = v
  })
  const wide = normals(new Geometry({ positions, indices: [...small.index.array].map(place) }))
  normals(small).forEach((v, i) => {
    if (wide[3 * place(Math.floor(i / 3)) + (i % 3)] !== v) assert.fail('Normal ' + i)
  })
})
test('normals read interleaved positions and ignore an unknown corner', () => {
  const plain = sheet(9),
    { array } = plain.attributes.position
  const mixed = new Float32Array(81 * 5)
  for (let i = 0; i < 81; i++) mixed.set(array.subarray(3 * i, 3 * i + 3), 5 * i + 1)
  const other = new Geometry({ indices: plain.index.array })
  other.setAttribute('position', new InstanceBuffer(mixed, 5).field(3, 1))
  assert.deepEqual(normals(other), normals(plain))
  const broken = new Geometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
    indices: [0, 1, 7, 0, 1, 2],
  })
  assert.deepEqual([...normals(broken)], [0, 0, 1, 0, 0, 1, 0, 0, 1])
  const lone = new Geometry({ positions: [1, 2, 3, 4, 5, 6] })
  assert.deepEqual([...normals(lone)], [0, 0, 0, 0, 0, 0])
  assert.ok(lone.attributes.normal instanceof Attribute)
})

function rig({ joints, width, vertices, mirrored = false }) {
  const next = numbers(width * 31 + vertices)
  const turn = () =>
    new Quat().set(next() - 0.5, next() - 0.5, next() - 0.5, next() + 0.1).normalize()
  const nodes = Array.from({ length: joints + 1 }, (_, index) => {
    const q = turn(),
      scale = [1 + next() * 0.25, 1, index === joints && mirrored ? -1.5 : 0.75]
    const translation = [next(), next(), next()]
    return {
      index,
      parent: index && index < joints ? (index - 1) >> 1 : null,
      translation,
      rotation: q.toArray(),
      scale,
      fixed: false,
      local: new Mat4().compose(new Vec3(...translation), q, new Vec3(...scale)),
    }
  })
  const column = (size, value) => Float32Array.from({ length: vertices * size }, (_, i) => value(i))
  const attrs = {
    POSITION: column(3, () => next() * 4 - 2),
    NORMAL: column(3, i => (i < 3 ? 0 : next() * 2 - 1)),
    TANGENT: column(4, i => (i % 4 === 3 ? 1 : next() * 2 - 1)),
  }
  for (let set = 0; set < width / 4; set++) {
    attrs['JOINTS_' + set] = column(4, i => (set * 4 + (i % 4) + (i >> 2)) % joints)
    // The first vertex of every five follows a single joint.
    attrs['WEIGHTS_' + set] = column(4, i =>
      (i >> 2) % 5 ? (1 + ((i * 7) % 4)) / (2.5 * width) : i % 4 || set ? 0 : 1,
    )
  }
  const tracks = nodes.map((_, node) => ({
    times: Float32Array.of(0, 0.5, 1),
    data: Float32Array.from([0, 1, 2].flatMap(() => turn().toArray())),
    width: 4,
    method: 'LINEAR',
    path: 'rotation',
    node,
  }))
  const inverse = Array.from({ length: joints }, () =>
    new Mat4().compose(new Vec3(next(), next(), next()), new Quat(), new Vec3(1, 1, 1)),
  )
  const order = Uint16Array.from({ length: vertices - (vertices % 3) }, (_, i) => i)
  const model = { parts: [{ attrs, order }], geometryBytes: 0 }
  embedRig(model, {
    nodes,
    bindings: [{ node: joints, skin: width ? 0 : undefined }],
    clips: [{ name: 'wave', index: 0, duration: 1, tracks }],
    skins: width ? [{ joints: nodes.slice(0, joints).map(n => n.index), inverse }] : [],
    bytes: 0,
  })
  return createPose(model)
}
test('animated models match the former loop for four, eight and no joints', () => {
  for (const [options, expected] of [
    [{ joints: 20, width: 4, vertices: 600 }, '542ef0f21bc4a89f'],
    [{ joints: 128, width: 8, vertices: 900 }, '724af746a3480c9c'],
    [{ joints: 3, width: 0, vertices: 300, mirrored: true }, 'c06981bc43954cac'],
    [{ joints: 20, width: 4, vertices: 20000 }, '08fbcd41aa6294af'],
  ]) {
    const pose = rig(options),
      { attrs, order } = pose.parts[0],
      seen = []
    for (const t of [0.125, 0.5, 0.8125]) {
      pose.seek(0, t)
      const { min, max } = pose.bounds
      seen.push(attrs.POSITION.slice(), attrs.NORMAL.slice(), attrs.TANGENT.slice())
      seen.push(Float64Array.of(min.x, min.y, min.z, max.x, max.y, max.z))
    }
    assert.equal(digest(...seen, order), expected)
    assert.ok(seen.every(a => a.every(Number.isFinite)))
  }
})
