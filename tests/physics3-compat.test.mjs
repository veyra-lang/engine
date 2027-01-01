import test from 'node:test'
import assert from 'node:assert/strict'
import { openGame, loadProject } from '../packages/engine/cli/project.mjs'
import { readReplay } from '../packages/engine/cli/play.mjs'
import { createCompoundWorld, compoundSource } from '@veyra-lang/engine/compound'
import { createWorld3 } from '@veyra-lang/engine/physics3'

// Older games cannot pay for the private child shape lanes: extra state
// would invalidate their recorded checks. Even in the extended kernel the
// arithmetic order of a contact between ordinary shapes matters.
test('Hedgehog Hour keeps its original hash and all shared state through 3600 frames in both physics kernels', () => {
  const game = loadProject('examples/hedgehog')
  const original = openGame(game)
  const tape = readReplay(game, 'replays/dawn.json').tape
  const extended = loadProject('examples/hedgehog')
  extended.project.modules.find(m => m.name === 'physics3.vey').source = compoundSource('', {
    bodies: 96,
  })
  const second = openGame(extended)
  const first = original.vm,
    other = second.vm
  const view = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
  const arrays = Object.entries(first.arrays).map(([name, values]) => [
    name,
    view(values),
    view(other.arrays[name]),
  ])
  const globals = first.manifest.globals
    .filter(n => !n.name.startsWith('$'))
    .map(({ name }) => [name, first.exports[name], other.exports[name]])
  assert.ok(!first.arrays['p3Mount.host'])
  assert.ok(other.arrays['p3Mount.host'])
  assert.equal(tape.length, 3600)
  for (let i = 0; i < tape.length; i++) {
    original.step(tape[i])
    second.step(tape[i])
    for (const [key, a, b] of globals)
      if (!Object.is(a.value, b.value)) assert.fail(key + ' diverged at ' + (i + 1))
    for (const [key, a, b] of arrays) if (!a.equals(b)) assert.fail(key + ' diverged at ' + (i + 1))
  }
  assert.equal(original.result, 'won')
  assert.equal(original.hash, '212751c4')
  assert.deepEqual(original.state, second.state)
  const plain = createWorld3(),
    shapes = createCompoundWorld()
  assert.equal(
    shapes.vm.exports.memory.buffer.byteLength - plain.vm.exports.memory.buffer.byteLength,
    256 * 1024,
  )
  assert.equal(typeof plain.compound, 'undefined')
  assert.equal(typeof shapes.compound, 'function')
})
