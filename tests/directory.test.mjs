import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compile } from '@veyra-lang/veyra'
import { directory } from '../tools/directory.mjs'

const source = `
const LONG = 400
buffer scores: real[LONG]
buffer flags: byte[8]
field hens[4] { x: real, age: int }
state ticks = 0
pub fn advance(speed: real, name: int) -> real {
    ticks += name
    hens[1].x += speed
    scores[3] = hens[1].x
    return scores[3]
}
`
test('a packaged module keeps its code and its names, types and addresses', () => {
  const { bytes, manifest } = compile(source, { simd: false, metadata: true })
  const small = directory(bytes)
  assert.ok(small.length < bytes.length)
  const module = new WebAssembly.Module(small)
  const [section] = WebAssembly.Module.customSections(module, 'veyra')
  const saved = JSON.parse(new TextDecoder().decode(section))
  assert.deepEqual(Object.keys(saved), ['version', 'arrays', 'globals'])
  for (const [i, row] of saved.arrays.entries())
    for (const key of Object.keys(row)) assert.equal(row[key], manifest.arrays[i][key], key)
  assert.deepEqual(
    saved.globals.map(g => g.name),
    manifest.globals.map(g => g.name),
  )
  const bare = compile(source, { simd: false, metadata: false }).bytes
  assert.equal(
    Buffer.compare(small.subarray(0, bare.length), bare),
    0,
    'The machine code does not change',
  )
  const e = new WebAssembly.Instance(module, { math: Math }).exports
  assert.equal(e.advance(2.5, 3), 2.5)
  assert.equal(e.ticks.value, 3)
})
test('a packaged module leaves out the names that no script mentions', () => {
  const { bytes, manifest } = compile(source, { simd: false, metadata: true })
  const small = directory(bytes, {
    scripts: 'const { ticks } = vm.s; draw(vm.a.hens.x, vm.a.scores)',
    library: true,
  })
  const [section] = WebAssembly.Module.customSections(new WebAssembly.Module(small), 'veyra')
  const { functions, arrays, globals } = JSON.parse(new TextDecoder().decode(section))
  assert.deepEqual(functions, manifest.functions)
  assert.deepEqual(
    arrays.map(v => v.name),
    ['scores', 'hens.x'],
  )
  assert.deepEqual(
    arrays.map(v => v.bytes),
    [1600, 16],
  )
  assert.deepEqual(
    globals.map(v => v.name),
    ['ticks'],
  )
})
