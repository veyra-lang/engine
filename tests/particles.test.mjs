import assert from 'node:assert/strict'
import test from 'node:test'
import { compile, instantiate } from '@veyra-lang/veyra'
import { createEmitter } from '@veyra-lang/engine/particles'
import { createComputeField } from '@veyra-lang/engine/compute'

function columns(source = '') {
  return instantiate(
    compile(
      'field testRow[257] { x: real, y: real, z: real } pub kernel fn scroll(s:real=0.25) { each q in testRow {q.x+=s q.y=q.x*2.0} }' +
        source,
    ),
  )
}
test('Fixed-row fields support named reads, defaults, offsets, and independent result storage', async () => {
  const vm = columns(),
    f = createComputeField(vm, 'scroll')
  assert.equal(f.backend, 'wasm')
  assert.equal(f.rows, 257)
  vm.arrays['testRow.x'][256] = 2
  f.repeat(4)
  f.run(-0.5)
  const vals = await f.read(['testRow.y', 'testRow.x'], 254, 3)
  assert.deepEqual(vals['testRow.x'], new Float32Array([0.5, 0.5, 2.5]))
  assert.deepEqual(vals['testRow.y'], new Float32Array([1, 1, 5]))
  vals['testRow.x'].fill(100)
  assert.equal((await f.read(['testRow.x'], 256))['testRow.x'][0], 2.5)
  assert.equal(f.stats.iterations, 5)
  assert.equal(f.stats.storageBytes, 0)
  assert.throws(() => f.run(0, 1))
  assert.throws(() => f.run(NaN))
  assert.throws(() => f.repeat(0))
  assert.throws(() => f.repeat(1025))
  assert.throws(() => f.run(1e42))
  await assert.rejects(f.read(['testRow.x', 'testRow.x']))
  await assert.rejects(f.read(['testRow.z']))
  await assert.rejects(f.read(['testRow.x'], 256, 2))
  f.dispose()
  f.dispose()
  assert.throws(() => f.run(), /closed/)
  await assert.rejects(f.read(), /closed/)
  assert.throws(() => createComputeField(vm, 'scroll', { backend: 'webgpu' }), /WebGPU/)
  assert.throws(() => createComputeField(vm, 'missing'))
  assert.throws(() => createComputeField(vm, 'scroll', { renderer: {} }), /renderer/)
})
test('Independent ballistic reference, floor impact, bounce and seeded repetition', async () => {
  const options = {
    count: 3,
    burst: true,
    lifetime: 4,
    radius: 0,
    spread: 0,
    origin: [0, 0.5, 0],
    velocity: [0, -1, 0],
    gravity: [0, -9.81, 0],
    floor: 0,
    bounce: 0.5,
    drag: 0,
  }
  const p = createEmitter(null, options)
  const start = await p.read(0, 3)
  let y = 0.5,
    v = -1
  for (let i = 0; i < 90; i++) {
    p.step()
    v -= 9.81 / 120
    y += v / 120
    if (y < 0) {
      y = 0
      v = -0.5 * v
    }
    const seen = await p.read(1, 1, ['y', 'vy'])
    assert.ok(Math.abs(seen.y[0] - y) < 0.00001)
    assert.ok(Math.abs(seen.vy[0] - v) < 0.00001)
  }
  const result = await p.read()
  assert.equal(p.tick, 90)
  p.reset()
  assert.deepEqual(await p.read(), start)
  p.step(90)
  assert.deepEqual(await p.read(), result)
  p.dispose()
  assert.throws(() => p.step())
})
test('Ages are integral through repeated births; capacities never expose padding', async () => {
  const p = createEmitter(null, { count: 257, seed: 0, lifetime: 0.06, spin: 10, pull: -13 })
  const start = await p.read()
  p.step(1024)
  p.step(1024)
  p.step(353)
  const rows = await p.read()
  assert.equal(p.capacity, 1024)
  assert.equal(p.tick, 2401)
  assert.equal(rows.x.length, 257)
  for (let i = 0; i < 257; i++) {
    assert.equal(rows.age[i], (start.age[i] + 2401) % rows.life[i])
    assert.ok(Number.isFinite(rows.y[i]))
  }
  await assert.rejects(p.read(257, 1))
  await assert.rejects(p.read(256, 2))
  await assert.rejects(p.read(0, 1, ['constructor']))
  p.node.dispose()
  assert.throws(() => p.reset(), /closed/)
})
test('Emitter settings are validated atomically and do not alias application vectors', async () => {
  const velocity = [1, 2, 3]
  const p = createEmitter(null, {
    count: 64,
    velocity,
    gravity: [0, 0, 0],
    burst: true,
    radius: 0,
    spread: 0,
    drag: 0,
  })
  velocity[0] = 17
  for (const patch of [
    { opacity: 1.1 },
    { size: 0 },
    { origin: [1, 0, NaN] },
    { pull: Infinity },
    { velocity: [1, 2] },
    { high: 'red' },
    { size: 1, seed: 2 },
    { floor: -Infinity },
    { bounce: 1.5 },
  ])
    assert.throws(() => p.configure(patch))
  p.reset()
  p.step(12)
  const row = await p.read(0, 1)
  assert.ok(Math.abs(row.x[0] - 0.1) < 0.000002)
  p.configure({ origin: [7, 1, 3], gravity: [0, -4, 0] })
  p.reset()
  assert.equal((await p.read(0, 1)).x[0], 7)
  for (const n of [0, -1, 1025, 0.5]) assert.throws(() => p.step(n))
  for (const count of [0, -1, 1048577, 0.75]) assert.throws(() => createEmitter(null, { count }))
  p.dispose()
})
