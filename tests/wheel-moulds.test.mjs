import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as R from '@veyra-lang/engine/render'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { createMimo } from '../web/wheel/mimo.mjs'
import { loft, pawGeometry } from '../web/wheel/loft.mjs'
import { library } from '../web/wheel/kit.mjs'
import { carvedModels } from '../web/wheel/forms.mjs'
import { roadway } from '../web/wheel/road.mjs'
import { threadLight } from '../web/wheel/trail.mjs'

// The digests come from the JavaScript builders that moulds.vey, forms.vey and
// sparks.vey replaced.
const code = compileWheel()
const world = (course = 1) => {
  const vm = machine(code)
  vm.start(course)
  return vm
}
const add = (hash, a) => hash.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
const short = hash => hash.digest('hex').slice(0, 16)
function digest({ attributes: { position, normal, color }, index }) {
  const hash = createHash('sha256')
  for (const { array } of [position, normal, color]) add(hash, array)
  add(hash, Uint16Array.from(index?.array ?? []))
  return short(hash)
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
  assert.equal(short(hash), 'efc5ec864354fc70')
})
test('fixed and moving decks keep their road and walls', () => {
  const vm = world(4),
    root = new R.Group(),
    kit = library(vm, { low: true }),
    road = roadway(root, kit, vm),
    hash = createHash('sha256')
  for (let i = 0; i < 200; i++) vm.e.advance(1)
  road.draw(1.5)
  let meshes = 0
  root.traverse(({ name, geometry }) => {
    if (!geometry || !/^(Ride|Edge)/.test(name)) return
    meshes++
    for (const id of ['position', 'normal']) add(hash, geometry.attributes[id].array)
  })
  assert.equal(meshes, 34)
  assert.equal(short(hash), '9b4b6664e0e78b38')
  road.dispose()
  kit.dispose()
})
test('the thread and its sparks keep their shape and colours', () => {
  const vm = world(7),
    root = new R.Group(),
    thread = threadLight(root, vm),
    hash = createHash('sha256')
  thread.reset()
  vm.e.advance(65)
  for (let i = 0; i < 360; i++) {
    vm.e.advance(1)
    if (i === 300) {
      thread.burst(24, 8)
      vm.e.driftSparks(0.01)
    }
    if (i % 2) thread.draw(i / 120, false)
  }
  for (const { visible, geometry } of root.children) {
    assert.ok(visible)
    for (const id of ['position', 'color', 'normal']) add(hash, geometry.attributes[id].array)
  }
  assert.equal(short(hash), '83840767a38a9f06')
  thread.dispose()
})
test('food, cloth and rock keep their surface, colours and texture coordinates', () => {
  const models = carvedModels(world()),
    hash = createHash('sha256')
  // The tableware is thrown by the renderer's lathe and has no colours.
  const names = Object.keys(models)
    .filter(name => models[name].attributes.color)
    .sort()
  for (const name of names) {
    hash.update(name + digest(models[name]))
    add(hash, models[name].attributes.uv.array)
  }
  assert.equal(names.length, 21)
  assert.equal(short(hash), 'e7e92f16d5f72027')
})
