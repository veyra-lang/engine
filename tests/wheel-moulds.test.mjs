import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as R from '@veyra-lang/engine/render'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { createMimo } from '../web/wheel/mimo.mjs'
import { loft, pawGeometry } from '../web/wheel/loft.mjs'

// The digests come from the JavaScript builders that moulds.vey replaced.
const code = compileWheel()
const world = () => {
  const vm = machine(code)
  vm.start(1)
  return vm
}
function digest({ attributes: { position, normal, color }, index }) {
  const hash = createHash('sha256')
  for (const { array: a } of [position, normal, color])
    hash.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
  hash.update(new Uint8Array(Uint16Array.from(index?.array ?? []).buffer))
  return hash.digest('hex').slice(0, 16)
}

test('paws keep every vertex, normal, colour and triangle', () => {
  const vm = world()
  const paws = [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ].map(kind => digest(pawGeometry(vm, ...kind)))
  assert.deepEqual(paws, [
    '7f89380aa8234d30',
    '656962d09a21cee2',
    '94c28b1591d84894',
    'a0f9c8297ea919e9',
  ])
})
test('sleeves, legs and tail follow the rig exactly', () => {
  const vm = world()
  vm.e.advance(65)
  for (let i = 0; i < 90; i++) vm.e.advance(1)
  vm.e.poseBaker(0, 0, 1.3, false)
  const tubes = [false, true].map(tail => {
    const tube = loft(new R.Group(), vm, null, tail)
    tube.update()
    return digest(tube.mesh.geometry)
  })
  assert.deepEqual(tubes, ['50f345f89c910955', 'f5d28b406350b784'])
})
test('the packed parts of Mimo and their fur open unchanged', () => {
  const { torso, head } = createMimo(R, world())
  const hash = createHash('sha256')
  let parts = 0
  for (const side of [torso, head])
    side.traverse(node => {
      if (!node.geometry) return
      hash.update(digest(node.geometry))
      parts++
    })
  assert.equal(parts, 19)
  assert.equal(hash.digest('hex').slice(0, 16), 'efc5ec864354fc70')
})
