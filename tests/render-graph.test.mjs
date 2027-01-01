import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RenderGraph, Target, DepthTexture } from '@veyra-lang/engine/render'

function driver(width = 128, height = 96) {
  return {
    width,
    height,
    capabilities: { maxTextureSize: 4096, halfFloat: true },
    target: null,
    getDrawingBufferSize(v) {
      return v.set(this.width, this.height)
    },
    getRenderTarget() {
      return this.target
    },
    setRenderTarget(t) {
      this.target = t
    },
  }
}
const empty = () => {}
test('render graph uses producer order, removes unused work and aliases only expired textures', () => {
  const log = []
  const record =
    name =>
    ({ output, textures, data, renderer }) => {
      assert.equal(data, 17)
      assert.equal(output, renderer.getRenderTarget())
      assert.ok(!Object.values(textures).includes(output?.texture))
      log.push([name, output])
    }
  const graph = new RenderGraph([
    { name: 'present', reads: ['a', 'd'], draw: record('present') },
    { name: 'd', reads: ['c'], draw: record('d') },
    { name: 'extra', target: { scale: 4 }, draw: () => assert.fail() },
    { name: 'c', reads: ['b'], draw: record('c') },
    { name: 'b', reads: ['a'], draw: record('b') },
    { name: 'a', draw: record('a') },
  ])
  const p = graph.describe(64, 32)
  assert.deepEqual(
    p.passes.map(x => x.name),
    ['a', 'b', 'c', 'd', 'present'],
  )
  assert.deepEqual(p.skipped, ['extra'])
  assert.equal(p.bytes, 64 * 32 * 8 * 3)
  assert.equal(p.separateBytes, 64 * 32 * 8 * 4)
  assert.equal(p.targets, 3)
  assert.deepEqual(
    p.passes.map(x => x.slot),
    [0, 1, 2, 1, -1],
  )
  const renderer = driver(64, 32)
  graph.render(renderer, 17)
  graph.render(renderer, 17)
  assert.equal(log[0][1], log[5][1])
  assert.equal(log[1][1], log[3][1])
  assert.equal(log[4][1], null)
  let released = 0
  for (const t of new Set(log.map(row => row[1]))) t?.listen(() => released++)
  renderer.target = new Target(16, 32)
  graph.render(renderer, 17)
  assert.equal(log.at(-1)[1], renderer.target)
  assert.equal(released, 3)
  assert.equal(graph.bytes, p.bytes / 4)
  assert.throws(() => graph.render(driver(), 17), /per renderer/)
  graph.dispose()
  assert.equal(graph.bytes, 0)
  assert.throws(() => graph.render(renderer, 17), /disposed/)
  graph.dispose()
})
test('separate formats, scaled depth and multisample targets and atomic rejection of over-budget resize', () => {
  let n = 0
  const graph = new RenderGraph(
    [
      {
        name: 'scene',
        target: { type: 'half', samples: 4, depth: 'texture' },
        draw: ({ output }) => {
          assert.ok(output.depthTexture instanceof DepthTexture)
          n++
        },
      },
      {
        name: 'post',
        target: { scale: 0.5, depth: false, format: 'rg' },
        reads: ['scene'],
        draw: ctx => {
          assert.equal(ctx.depths.scene, ctx.textures.scene.owner.depthTexture)
          assert.equal(ctx.width, 16)
          assert.equal(ctx.height, 9)
        },
      },
      {
        name: 'present',
        reads: ['post'],
        draw: ({ textures }) => assert.equal(textures.post.format, 'rg'),
      },
    ],
    { maxBytes: 35000 },
  )
  const d = driver(32, 18)
  const size = 32 * 18 * 12 * 5 + 16 * 9 * 2
  graph.render(d)
  assert.equal(graph.bytes, size)
  d.width = 128
  assert.throws(() => graph.render(d), /budget/)
  assert.equal(graph.bytes, size)
  assert.equal(n, 1)
  d.width = 32
  graph.render(d)
  assert.equal(n, 2)
  graph.dispose()
})
test('failed and recursive passes always restore the outer destination', () => {
  const d = driver(),
    out = (d.target = new Target(43, 42))
  const graph = new RenderGraph([
    {
      name: 'x',
      draw: ({ data }) => {
        if (data === 0) throw Error('bad pass')
        if (data === 1) graph.render(d)
        if (data === 2) graph.dispose()
        if (data === 3) d.setRenderTarget(null)
      },
    },
    { name: 'present', reads: ['x'], draw: empty },
  ])
  for (let i = 0; i < 4; i++) {
    assert.throws(() => graph.render(d, i))
    assert.equal(d.target, out)
    graph.render(d, 4)
  }
  graph.dispose()
})
test('a malformed pass, bad dependency or unsupported layout fails before drawing', () => {
  const pass = { name: 'present', draw: empty }
  for (const x of [
    [],
    [pass, pass],
    [{ ...pass, reads: ['missing'] }],
    [{ ...pass, reads: ['present'] }],
    [{ ...pass, draw: async () => {} }],
    [{ ...pass, target: {} }],
    [pass, { name: 'extra', draw: empty, reads: ['extra'] }],
    [
      { name: 'a', draw: empty, reads: ['b'] },
      { name: 'b', draw: empty, reads: ['a'] },
      { ...pass, reads: ['a'] },
    ],
    ...[
      { depth: 5 },
      { samples: 3 },
      { type: 'unsigned' },
      { scale: 0 },
      { scale: Infinity },
      { filter: 'bilinear' },
      { type: 'half', colorSpace: 'srgb' },
      { bogus: true },
    ].map(target => [pass, { name: 'other', draw: empty, target }]),
  ])
    assert.throws(() => new RenderGraph(x))
  const d = driver()
  d.capabilities.halfFloat = false
  const floating = new RenderGraph([
    { name: 'a', target: { type: 'half' }, draw: empty },
    { ...pass, reads: ['a'] },
  ])
  assert.throws(() => floating.render(d), /floating point/)
  assert.equal(floating.bytes, 0)
})
