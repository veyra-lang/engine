import test from 'node:test'
import assert from 'node:assert/strict'
import { importAsset, decodeAsset, createPose, assetInfo } from '@veyra-lang/engine/assets'
import { pennant, embedded } from './engine-clips-fixture.mjs'
import { decodeGLB } from '../packages/engine/assets/glb.mjs'

function flag(change = () => {}) {
  return pennant((g, { raw, vec, times, map, pieces }) => {
    // Deform only the tip in the first shape. Accessor has no base view.
    const sparse = raw(new Uint8Array([2]), 'SCALAR')
    const xyz = vec([1, 0, 0], 3)
    const delta = {
      componentType: 5126,
      count: 3,
      type: 'VEC3',
      min: [0, 0, 0],
      max: [1, 0, 0],
      sparse: {
        count: 1,
        indices: { bufferView: g.accessors[sparse].bufferView, componentType: 5121 },
        values: { bufferView: g.accessors[xyz].bufferView },
      },
    }
    const k = g.accessors.push(delta) - 1
    const vertical = vec([0, 0, 0, 0, 0, 0, 0, 1, 0], 3, {
      range: [
        [0, 0, 0],
        [0, 1, 0],
      ],
    })
    const n = vec([0, 0, 0, 0, 0, 0, 1, 0, 0], 3)
    const t = vec([0, 0, 0, 0, 0, 0, 0, 1, 0], 3)
    map.TANGENT = vec([1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, -1], 4)
    const mesh = g.meshes[0]
    mesh.primitives[0].targets = [{ POSITION: k }, { POSITION: vertical, NORMAL: n, TANGENT: t }]
    mesh.weights = [0.75, 0]
    g.nodes[3].weights = [0.25, 0]
    const track = ({
      interpolation = 'LINEAR',
      src = new Float32Array([0, 1, 1, 0]),
      normalized = false,
    } = {}) => ({
      input: times,
      output: raw(src, 'SCALAR', { normalized }),
      interpolation,
    })
    const channel = { sampler: 0, target: { node: 3, path: 'weights' } }
    g.animations.push(
      { name: 'Open', channels: [channel], samplers: [track()] },
      {
        name: 'Quantized step',
        channels: [channel],
        samplers: [
          track({
            interpolation: 'STEP',
            src: new Uint16Array([65535, 0, 0, 65535]),
            normalized: true,
          }),
        ],
      },
      {
        name: 'Curl',
        channels: [channel],
        samplers: [
          track({
            interpolation: 'CUBICSPLINE',
            src: new Float32Array([0, 0, 0, 0, 2, 0, 0, -2, 0, 0, 0, 0]),
          }),
        ],
      },
    )
    change(g, { delta, k, vertical, raw, vec, mesh, pieces })
  })
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
const tip = pose => Array.from(pose.parts[1].attrs.POSITION.slice(6))
const model = edit => decodeAsset(importAsset(flag(edit)))
test('sparse glTF deltas use node overrides before joints, normalize normals and keep tangent handedness', () => {
  const mesh = model(),
    pose = createPose(mesh)
  assert.deepEqual(mesh.morphs, [{ node: 3, weights: [0.25, 0] }])
  assert.deepEqual(tip(mesh), [4.25, 0, 0])
  assert.deepEqual(tip(pose), tip(mesh))
  assert.deepEqual(tip(model(g => delete g.nodes[3].weights)), [4.75, 0, 0])
  const position = pose.parts[1].attrs.POSITION
  pose.seek(6, 0)
  assert.deepEqual(tip(pose), [4, 1, 0])
  assert.deepEqual(pose.morphWeights(3), [0, 1])
  const { NORMAL, TANGENT } = pose.parts[1].attrs
  near(NORMAL[6], Math.SQRT1_2)
  near(NORMAL[8], Math.SQRT1_2)
  near(TANGENT[8], Math.SQRT1_2)
  near(TANGENT[9], Math.SQRT1_2)
  assert.equal(TANGENT[11], -1)
  pose.seek(0, 1)
  near(tip(pose)[0], 3)
  near(tip(pose)[1], 1.25)
  near(pose.bounds.max.y, 2)
  pose.setMorph(3, [1, 0])
  near(tip(pose)[0], 3)
  near(tip(pose)[1], 2)
  assert.equal(pose.parts[1].attrs.POSITION, position)
  assert.deepEqual(tip(mesh), [4.25, 0, 0])
})
test('LINEAR, quantized STEP and CUBICSPLINE weight channels seek, combine and reset independently', () => {
  const pose = createPose(model())
  pose.seek(6, 0.25)
  assert.deepEqual(tip(pose), [4.25, 0.75, 0])
  pose.seek(7, 0.99)
  assert.deepEqual(tip(pose), [5, 0, 0])
  pose.seek(7, 1)
  assert.deepEqual(tip(pose), [4, 1, 0])
  pose.seek(8, 0.5)
  assert.deepEqual(tip(pose), [4.25, 0.25, 0])
  pose.mix(6, 1, 6, 0, 0.25)
  assert.deepEqual(tip(pose), [4.75, 0.25, 0])
  pose.mix(6, 1, 1, 0, 0.5)
  assert.deepEqual(tip(pose), [4.625, 0, 0])
  const input = [-1, 0.5]
  assert.ok(pose.setMorph(3, input))
  input.fill(0)
  assert.equal(pose.setMorph(3, [-1, 0.5]), false)
  assert.deepEqual(tip(pose), [3, 0.5, 0])
  pose.seek(6, 0.75)
  assert.deepEqual(tip(pose), [3, 0.5, 0])
  pose.setMorph(3, null)
  assert.deepEqual(tip(pose), [4.75, 0.25, 0])
  for (const weights of [[], [1, 0, 0], [1, Infinity], [2, 0], [0.1, NaN], new Array(2)])
    assert.throws(() => pose.setMorph(3, weights), { name: 'AssetError' })
  assert.throws(() => pose.setMorph(4, [1, 0]), { name: 'AssetError' })
  assert.deepEqual(tip(pose), [4.75, 0.25, 0])
  pose.rest()
  assert.deepEqual(tip(pose), [4.25, 0, 0])
  pose.setMorph(3, [1, 1])
  assert.equal(pose.rest(), true)
  assert.equal(pose.rest(), false)
})
test('a rigid mesh with no clips shares shape data across seeks and supports a separate manual pose per player', () => {
  const edit = (g, { mesh }) => {
    delete g.skins
    delete g.animations
    delete g.nodes[3].skin
    delete mesh.primitives[0].attributes.WEIGHTS_0
    delete mesh.primitives[0].attributes.JOINTS_0
    g.nodes[3].translation = [0, 0, 0]
    g.nodes.push({ mesh: 0, weights: [1, 0], scale: [-1, 1, 1] })
    g.scenes[0].nodes.push(5)
  }
  const src = flag(edit)
  const m = decodeAsset(importAsset(embedded(src), { name: 'cloth.gltf' }))
  assert.equal(m.clips.length, 0)
  const a = createPose(m),
    b = createPose(m)
  assert.deepEqual(a.morphWeights(5), [1, 0])
  const previous = a.parts.at(-1).attrs.POSITION.slice()
  a.setMorph(3, [0, 1])
  assert.deepEqual(a.parts.at(-1).attrs.POSITION, previous)
  assert.notDeepEqual(tip(a), tip(b))
  assert.deepEqual(tip(m), tip(b))
  assert.equal(a.parts.at(-1).attrs.TANGENT[11], 1)
  const bytes = assetInfo(importAsset(src)).geometryBytes
  assert.throws(() => decodeGLB(src, { pixels: 1, geometry: bytes - 1 }), { name: 'AssetError' })
  assert.equal(decodeGLB(src, { pixels: 1, geometry: bytes }).geometryBytes, bytes)
})
test('sparse replacements can update a nonzero dense base and reuse its accessor from vertex zero', () => {
  const m = model((g, { delta, vertical, raw, mesh, k }) => {
    delta.bufferView = g.accessors[vertical].bufferView
    delta.sparse.indices.componentType = 5123
    delta.sparse.indices.bufferView = g.accessors[raw(new Uint16Array([2]), 'SCALAR')].bufferView
    mesh.primitives[0].targets[1].POSITION = k
  })
  const a = createPose(m)
  a.seek(6, 1)
  assert.deepEqual(tip(a), [5, 0, 0])
})
test('malformed, mismatched, runaway or oversized shapes and sparse ranges fail at import', () => {
  const edits = [
    (g, { delta }) => (delta.sparse.count = 0),
    (g, { delta }) => (delta.sparse.count = 4),
    (g, { delta }) => (delta.sparse.values.byteOffset = 1),
    (g, { delta }) => (delta.sparse.indices.componentType = 5120),
    (g, { delta }) => (delta.byteOffset = 0),
    (g, { delta }) => (g.bufferViews[delta.sparse.values.bufferView].target = 34962),
    (g, { delta }) => (g.bufferViews[delta.sparse.indices.bufferView].byteStride = 4),
    (g, { delta, raw }) =>
      (delta.sparse.indices.bufferView =
        g.accessors[raw(new Uint8Array([3]), 'SCALAR')].bufferView),
    (g, { delta, raw, vec }) => {
      delta.sparse.count = 2
      delta.sparse.indices.bufferView =
        g.accessors[raw(new Uint8Array([1, 1]), 'SCALAR')].bufferView
      delta.sparse.values.bufferView = g.accessors[vec([0, 1, 2, 1, 2, 3], 3)].bufferView
    },
    (g, { delta }) => (delta.count = 2),
    (g, { mesh }) => (mesh.primitives[0].targets = []),
    (g, { mesh }) => (mesh.primitives[0].targets = Array(33).fill({ POSITION: 0 })),
    (g, { mesh }) => (mesh.primitives[0].targets[0].COLOR_0 = 0),
    (g, { mesh }) => mesh.primitives.push({ ...mesh.primitives[0], targets: undefined }),
    (g, { mesh }) => delete mesh.primitives[0].attributes.TANGENT,
    (g, { mesh }) => (mesh.weights = [0]),
    g => (g.nodes[3].weights = [0]),
    g => (g.nodes[0].weights = [0]),
    g => (g.animations[6].channels[0].target.node = 4),
    g => (g.animations[6].samplers[0].output = g.animations[6].samplers[0].input),
    (g, { mesh, vec }) => {
      g.nodes[3].weights = [1e6, 0]
      mesh.primitives[0].targets[0].POSITION = vec([1e6, 0, 0, 0, 0, 0, 0, 0, 0], 3)
    },
  ]
  for (const edit of edits) assert.throws(() => model(edit), { name: 'AssetError' }, String(edit))
})

test('a 32-shape weights channel is independent of the four-value rotation scratch buffer', () => {
  const m = model((g, { mesh, k, raw }) => {
    mesh.primitives[0].targets = Array.from({ length: 32 }, () => ({ POSITION: k }))
    delete mesh.weights
    delete g.nodes[3].weights
    g.animations.length = 7
    const values = new Float32Array(64)
    values[29] = 1
    values[32 + 31] = 0.5
    g.animations[6].samplers[0].output = raw(values, 'SCALAR')
  })
  const p = createPose(m)
  p.seek(6, 0.25)
  near(tip(p)[0], 4.875)
  assert.equal(p.morphWeights(3)[31], 0.125)
  assert.equal(p.morphWeights(3)[29], 0.75)
  p.rest()
  assert.deepEqual(tip(p), [4, 0, 0])
})
test('Studio imports a weight clip, refreshes shared geometry and recomputes picking bounds on rewind', async () => {
  const { MeshAssets } = await import('../packages/engine/render/glb.mjs')
  const { sampleScene } = await import('../packages/engine/templates.mjs')
  const { readScene, ordered } = await import('../packages/engine/scene.mjs')
  const asset = importAsset(flag())
  const src = sampleScene('orchard')
  src.assets = [asset]
  Object.assign(src.nodes[0], { asset: asset.id, clip: { index: 6 } })
  const level = readScene(src)
  const nodes = ordered(level)
  const bank = new MeshAssets()
  try {
    bank.setup(level, nodes)
    const actor = bank.get(asset.id).instance(nodes[0])
    const mesh = actor.children[0].children[1].geometry
    const base = mesh.attributes.position.array.slice()
    const x0 = mesh.ensureBounds().max.x
    actor.sampleClip(60, {})
    near(mesh.ensureBounds().max.x, x0 + 0.5)
    actor.sampleClip(0, {})
    assert.deepEqual(mesh.attributes.position.array, base)
    near(mesh.ensureBounds().max.x, x0)
  } finally {
    bank.dispose()
  }
})
