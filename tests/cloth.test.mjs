import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { createCloth, bindCloth, clothSource } from '@veyra-lang/engine/cloth'
import { Raycaster, Mesh, Flat, Vec3 } from '@veyra-lang/engine/render'

const cfg = {
  columns: 13,
  rows: 13,
  horizontal: true,
  width: 2,
  height: 2,
  origin: [-1, 2, -1],
  stretch: 0.00006,
  drag: 4,
}
const near = (a, b, e = 0.00001) => assert.ok(Math.abs(a - b) < e, a + ' vs ' + b)
const fixed = [0, 12, 156, 168]
test('a freely falling panel keeps its rest dimensions and follows the discrete gravity equation', () => {
  const sheet = createCloth({ ...cfg, drag: 0 })
  for (let i = 0; i < 20; i++) {
    sheet.step()
    const n = 2 * sheet.tick
    const y = 2 - (9.81 * n * (n + 1)) / (2 * 120 * 120)
    for (let j = 0; j < sheet.count; j++) near(sheet.position(j)[1], y, 0.0001)
  }
  near(sheet.position(12)[0] - sheet.position(0)[0], 2)
  near(sheet.position(156)[2] - sheet.position(0)[2], 2)
})
test('a sustained centre load increases sag, exact pin constraints and all forces survive a snapshot', () => {
  const sheet = createCloth(cfg)
  const corners = fixed.map(id => sheet.position(id))
  fixed.forEach(i => sheet.pin(i))
  const state = sheet.snapshot()
  const hang = force => {
    sheet.load(84, [0, -force, 0])
    sheet.step(240)
    assert.deepEqual(
      fixed.map(id => sheet.position(id)),
      corners,
    )
    return { sag: 2 - sheet.position(84)[1], hash: sheet.hash }
  }
  const light = hang(0)
  sheet.restore(state)
  const heavy = hang(15)
  assert.ok(light.sag > 0.12 && light.sag < 0.34)
  assert.ok(heavy.sag > light.sag + 0.1 && heavy.sag < 0.6)
  sheet.restore(state)
  assert.deepEqual(hang(15), heavy)
  sheet.release(12)
  sheet.step(3)
  assert.ok(sheet.position(12)[1] < 2)
  sheet.pin(12, [2, 3, 4])
  sheet.step()
  assert.deepEqual(sheet.position(12), [2, 3, 4])
})
test('a falling cloth covers a ball, refreshes a prepared ray query and restores the old surface', () => {
  const sheet = createCloth({ ...cfg, columns: 11, rows: 11 })
  const geom = sheet.geometry()
  assert.equal(geom.index.count, 600)
  const mesh = new Mesh(geom, new Flat({ side: 'both' }))
  const ray = new Raycaster(new Vec3(0.012, 3, 0.007), new Vec3(0, -1, 0))
  ray.prepare(mesh)
  const hit = () => ray.intersectObject(mesh)[0].point.y
  near(hit(), 2)
  const initial = sheet.snapshot()
  sheet.sphere(0, [0, 0, 0], 0.6)
  sheet.floor(0)
  sheet.step(120)
  for (let j = 0; j < sheet.count; j++) {
    const p = sheet.position(j)
    assert.ok(p[1] >= 0)
    assert.ok(Math.hypot(...p) > 0.59999)
  }
  assert.equal(sheet.geometry(), geom)
  assert.ok(hit() > 0.53 && hit() < 0.63)
  sheet.sphere(0, null)
  sheet.step(90)
  sheet.geometry()
  assert.ok(hit() < 0.08)
  sheet.restore(initial)
  sheet.geometry()
  near(hit(), 2)
  let released = false
  geom.listen(() => (released = true))
  sheet.reset({ ...cfg, columns: 10, rows: 12 })
  assert.ok(released)
  assert.notEqual(sheet.geometry(), geom)
  sheet.dispose()
})
test('a smaller reset clears stale state. Invalid commands cannot modify a previous result', () => {
  const sheet = createCloth(cfg)
  const same = createCloth(cfg)
  const smaller = { columns: 8, rows: 9, origin: [2, 3, 0] }
  fixed.forEach(i => sheet.pin(i))
  sheet.acceleration([1, -2, 3])
  sheet.sphere(8, [3, 0.5, 0.1], 0.5)
  sheet.floor(0.01)
  sheet.step(40)
  sheet.reset(smaller)
  same.reset(smaller)
  assert.equal(sheet.hash, same.hash)
  const before = sheet.hash
  for (const call of [
    () => sheet.reset({ columns: 128, rows: 127 }),
    () => sheet.reset({ width: -1 }),
    () => sheet.reset({ hz: 1 }),
    () => sheet.sphere(16, [0, 0, 0], 1),
    () => sheet.pin(4, [NaN, 2, 3]),
    () => sheet.release(-1),
    () => sheet.load(700, [0, 0, 0]),
    () => sheet.step(0.5),
    () => sheet.floor(Infinity),
    () => sheet.restore(same.snapshot()),
    () => sheet.acceleration([0, 0]),
  ]) {
    assert.throws(call)
    assert.equal(sheet.hash, before)
  }
})
test('compiled Veyra rules agree with the ready library and work at a custom point capacity', () => {
  const vm = load(
    clothSource(
      `
pub fn settle(){
    clReset(13,13,-1.0,2.0,-1.0,2.0,2.0,1.0,true)
    clConfigure(60,2,5,4.0,.00006,.000005,.0005)
    clPin(0,-1.0,2.0,-1.0)
    repeat 30 { clStep() }
}`,
      { points: 169 },
    ),
  )
  const bound = bindCloth(vm)
  vm.exports.settle()
  const other = createCloth(cfg)
  other.pin(0)
  other.step(30)
  assert.equal(bound.capacity, 169)
  assert.equal(bound.tick, 30)
  for (let i = 0; i < 169; i++) assert.deepEqual(bound.position(i), other.position(i))
})
