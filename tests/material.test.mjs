import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSurfaceMaterial, inspectMaterial, materialNodes } from '@veyra-lang/engine/material'
import { generate } from '../packages/engine/render/programs.mjs'
import { surfaceKernels } from '../packages/engine/render/surface-kernels.mjs'
const surface = { type: 'surface', id: 'out' }
const graph = (...nodes) => ({ version: 1, nodes: [surface, ...nodes] })
const color = id => ({ type: 'color', id })
const show = (type, id, inputs) => ({ type, id, inputs })
test('Material validation rejects malformed, cyclic and incompatible wires before reaching a driver', () => {
  for (const g of [
    null,
    {},
    [],
    { version: 1, nodes: [] },
    { version: 2, nodes: [surface] },
    graph(surface),
    { version: 1, nodes: [color('red')] },
    graph({ ...surface, id: 's' }),
    graph(color('out')),
    graph(show('wat', 's')),
    graph(show('constructor', 'q')),
    graph(show('toString', 'q')),
    graph(color('bad-name;')),
    graph({ ...color('q'), x: Infinity }),
    graph({ ...color('q'), values: { hex: 'xyz' } }),
    graph(show('mix', 'a', { a: 'missing' })),
    graph(show('contrast', 'c', { source: 'q' }), color('q')),
    graph(show('invert', 'a', { source: 'a' })),
    graph(show('mix', 'a', { a: 'b' }), show('mix', 'b', { b: 'a' })),
    graph(show('mix', 'a', { shader: 'x' })),
    graph({ ...show('checks', 'a'), values: { scale: 2.2 } }),
    graph({ ...show('value', 'a'), values: { amount: NaN } }),
    graph({ ...show('value', 'a'), raw: 'no' }),
    graph(color(''.padStart(33, 'p'))),
    graph(...Array.from({ length: 32 }, (_, i) => color('c' + i))),
    JSON.parse('{"version":1,"nodes":[{"type":"surface","id":"out","inputs":{"__proto__":"a"}}]}'),
  ])
    assert.throws(() => inspectMaterial(g))
})
test('Graph is copied and topologically compiled once for both drivers. Hidden parts stay out of both shaders', () => {
  const source = {
    version: 1,
    nodes: [
      show('surface', 'result', { color: 'resultTone', height: 'rock', metalness: 'rock' }),
      { type: 'noise', id: 'rock' },
      color('blue'),
      color('gold'),
      show('mix', 'resultTone', { b: 'gold', mask: 'rock', a: 'blue' }),
      show('checks', 'unconnected'),
    ],
  }
  const g = createSurfaceMaterial(source)
  assert.deepEqual(g.active, ['blue', 'gold', 'rock', 'resultTone', 'result'])
  source.nodes[2].values = { hex: '#ff0000' }
  const old = g.snapshot()
  const shader = () => generate(g.material, false, false, true, false)
  const gl = shader(),
    wg = surfaceKernels.get(g.material.patch)
  for (const frag of [gl.fragment, wg.code]) {
    assert.ok(frag.includes('vgFbm'))
    assert.ok(!/resultTone|blue|gold|rock|vg5\b/.test(frag))
    assert.equal((frag.match(/vn2=/g) ?? []).length, 1)
  }
  const u = gl.uniforms.vg0.value,
    arr = u.toArray()
  assert.throws(() => g.update('blue', { hex: '#ffeebb', bad: 5 }))
  assert.throws(() => g.update('rock', { scale: Infinity }))
  assert.throws(() => g.update('ghost', {}))
  assert.deepEqual(g.snapshot(), old)
  g.update('blue', { hex: '#0000FF' })
  assert.equal(g.snapshot().nodes[2].values.hex, '#0000ff')
  assert.notDeepEqual(u.toArray(), arr)
  assert.deepEqual(u.toArray(), [0, 0, 1, 1])
  assert.equal(gl.fragment, shader().fragment)
  const clone = g.material.clone()
  assert.notEqual(clone.uniforms.vg0.value, u)
  assert.equal(surfaceKernels.get(clone.patch), wg)
  old.nodes[0].inputs.color = 'gold'
  assert.equal(g.snapshot().nodes[0].inputs.color, 'resultTone')
  g.dispose()
  g.dispose()
  assert.throws(() => g.update('blue', { hex: '#334455' }))
})
test('Schema is immutable, disconnected drafts remain editable, shader size stays linear on a shared DAG', () => {
  assert.throws(() => (materialNodes.mix.controls.amount.min = -1))
  const nodes = [{ type: 'value', id: 'q0' }]
  for (let i = 1; i < 31; i++)
    nodes.push(show('product', 'q' + i, { a: 'q' + (i - 1), b: 'q' + (i - 1) }))
  nodes.push(show('surface', 'ok', { roughness: 'q30' }))
  const g = createSurfaceMaterial({ version: 1, nodes })
  assert.equal(g.active.length, 32)
  assert.ok(surfaceKernels.get(g.material.patch).code.length < 3000)
  const space = createSurfaceMaterial(graph(color('draft')))
  assert.deepEqual(space.active, ['out'])
  space.update('draft', { hex: '#ccafed' })
  assert.equal(space.snapshot().nodes[1].values.hex, '#ccafed')
})
