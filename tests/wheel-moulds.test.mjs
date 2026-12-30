import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as R from '@veyra-lang/engine/render'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { createMimo } from '../web/wheel/mimo.mjs'
import { loft, pawGeometry } from '../web/wheel/loft.mjs'
import { tailored } from '../web/wheel/millinery.mjs'
import { carveRind } from '../web/wheel/relief.mjs'
import { library } from '../web/wheel/kit.mjs'
import { roadway } from '../web/wheel/road.mjs'
import { threadLight } from '../web/wheel/trail.mjs'

// The digests come from the JavaScript builders that the .vey files replaced.
const code = compileWheel()
const world = (course = 1) => {
  const vm = machine(code)
  vm.start(course)
  return vm
}
const add = (hash, a) => hash.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
const short = hash => hash.digest('hex').slice(0, 16)
// With a step, the digest rounds each number to it.
function digest({ attributes: { position, normal, color }, index }, step) {
  const hash = createHash('sha256')
  for (const { array } of [position, normal, color])
    add(hash, step ? Int32Array.from(array, v => Math.round(v / step)) : array)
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
test('every model in the kit keeps its surface, colours and texture coordinates', () => {
  const kits = [false, true].map(low => {
    const { models, dispose } = library(world(), { low }),
      hash = createHash('sha256'),
      names = Object.keys(models).sort()
    for (const name of names) {
      hash.update(name + digest(models[name]))
      add(hash, models[name].attributes.uv.array)
    }
    dispose()
    return [names.length, short(hash)]
  })
  assert.deepEqual(kits, [
    [64, '324d94a6fc8fa8b5'],
    [64, '331b7e39dd6820c0'],
  ])
})
test('all 40 garnishes keep every vertex, normal, colour and triangle', () => {
  const vm = world(),
    hash = createHash('sha256')
  for (let id = 0; id < 40; id++)
    for (const coarse of [false, true]) hash.update(digest(carveRind(vm, id, coarse)))
  assert.equal(short(hash), '3d8f5a15325912b5')
})
// Some coordinates were a rounding error away from zero, and that error is not
// the same. They moved by less than 4e-19, so this digest rounds to a billionth.
test('all 36 costumes keep their hat, moving trim and rosette', () => {
  const vm = world(),
    hash = createHash('sha256')
  for (let id = 4; id < 40; id++)
    for (const small of [false, true]) {
      const { hat, detail, badge } = tailored(vm, id, small)
      for (const piece of [hat, detail, badge])
        if (piece) {
          hash.update(digest(piece, 1e-9))
          add(hash, piece.attributes.uv.array)
        }
    }
  assert.equal(short(hash), 'b78e8ec410051c31')
})
