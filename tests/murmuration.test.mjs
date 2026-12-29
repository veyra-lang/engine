import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { compileFlock } from '../web/murmuration/build.mjs'
import { instantiate } from '@veyra-lang/veyra'

function capture(mod, n, seed) {
  const sim = instantiate(mod)
  const { exports: e } = sim
  const hash = createHash('sha256')
  assert.ok(e.reset(n, seed))
  assert.equal(e.population.value, n)
  const frames = []
  for (let k = 0; k < 200; k++) {
    const control = k < 55 ? 0 : k < 140 ? 1 : 2
    assert.ok(e.fly(3, 0.5 + 0.28 * Math.sin(k * 0.009), 0.3 + 0.11 * Math.cos(k * 0.011), control))
    if (k % 11 && k !== 199) continue
    const a = sim.arrays.instances.subarray(0, n * 8)
    for (let i = 0; i < n; i++) {
      const j = i * 8
      assert.ok(a[j] >= 0.011 && a[j] <= 0.989 && a[j + 1] >= 0.033 && a[j + 1] <= 0.691)
      assert.ok(a[j + 2] >= 0 && a[j + 2] <= 1)
      assert.ok(a[j + 3] > 0.54 && a[j + 3] < 1.06)
      assert.ok(Math.hypot(a[j + 4], a[j + 5]) < 0.269)
      assert.ok(a[j + 6] >= 0 && a[j + 6] < 6.29)
      assert.ok(Math.abs(a[j + 7]) <= 1)
    }
    hash.update(a)
    frames.push([e.centreX.value, e.centreY.value, e.spread.value])
  }
  assert.equal(e.tick.value, 600)
  return { digest: hash.digest('hex'), frames }
}

test('the simulation checks boundaries in scalar and optimized WebAssembly', () => {
  for (const optimize of [false, true]) {
    const artifact = compileFlock(true, optimize)
    const vm = instantiate(artifact)
    assert.ok(artifact.manifest.tests.length >= 3)
    for (const t of artifact.manifest.tests) vm.call(t.name)
  }
})
test('guiding selected birds leaves no stale tail and all motion stays inside the sky', () => {
  const reference = compileFlock(true, false)
  const release = compileFlock(true, true)
  for (const n of [1, 37, 511, 2048, 8191, 8192]) {
    assert.deepEqual(capture(release, n, 481), capture(reference, n, 481))
  }
})
test('a gesture changes the flight and reset restores every instance', () => {
  const vm = instantiate(compileFlock(true, true))
  const e = vm.exports
  function trail(input) {
    e.reset(2061, 276)
    for (let i = 0; i < 50; i++) e.fly(3, 0.83, 0.47, input)
    return { x: e.centreX.value, y: e.centreY.value, poses: vm.arrays.instances.slice(0, 2061 * 8) }
  }
  const drift = trail(0),
    led = trail(1)
  assert.ok(led.x > drift.x + 0.02)
  assert.ok(led.x > 0.61)
  assert.deepEqual(trail(0), drift)
})
