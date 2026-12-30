import assert from 'node:assert/strict'
import { test } from 'node:test'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { library } from '../web/wheel/kit.mjs'
import { scenicShapes, scenicFinishes } from '../web/wheel/scenery.mjs'

const bytes = compileWheel()
const vm = machine(bytes)
test('the planed edge has a watertight winding and outward normals', () => {
  const kit = library(vm)
  try {
    const { index, attributes } = kit.models.block
    const p = attributes.position.array
    const arrows = new Set()
    let volume = 0
    for (let i = 0; i < index.count; i += 3) {
      const ids = index.array.subarray(i, i + 3)
      for (let k = 0; k < 3; k++) {
        const key = ids[k] + '/' + ids[(k + 1) % 3]
        assert.ok(!arrows.has(key), 'Repeated directed edge')
        arrows.add(key)
      }
      const [a, b, c] = Array.from(ids, k => p.subarray(3 * k, 3 * k + 3))
      const signed =
        a[0] * (b[1] * c[2] - b[2] * c[1]) +
        a[1] * (b[2] * c[0] - b[0] * c[2]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])
      assert.ok(signed > 0, 'Inverted face')
      volume += signed / 6
    }
    for (const key of arrows) assert.ok(arrows.has(key.split('/').reverse().join('/')))
    assert.ok(volume > 0.96 && volume < 1)
    assert.equal(index.count / 3, 44)
  } finally {
    kit.dispose()
  }
})

test('normal and lightweight sets share every shape and preserve the camera depth buffer', () => {
  const rich = library(vm),
    compact = library(vm, { low: true })
  try {
    for (const key of [
      'canopy',
      'spray',
      'herb',
      'vine',
      'cord',
      'billow',
      'tongue',
      'dough',
      'open',
    ]) {
      const a = rich.models[key],
        b = compact.models[key]
      for (const model of [a, b]) {
        assert.ok(model.attributes.position.count > 0)
        for (const attribute of Object.values(model.attributes))
          assert.ok(attribute.array.every(Number.isFinite))
        assert.ok(model.index.array.every(i => i < model.attributes.position.count))
        assert.ok(model.computeBoundingSphere().radius > 0)
      }
      assert.ok(b.index.count <= a.index.count, key)
    }
    for (const key of ['corona', 'steam']) {
      assert.equal(rich.materials[key].depthWrite, false)
      assert.equal(rich.materials[key].transparent, true)
    }
    assert.equal(rich.materials.corona.blending, 'add')
  } finally {
    rich.dispose()
    compact.dispose()
  }
})

test('the swept lane includes crossfall, moving boards, bends and a parallel shortcut', () => {
  const vm = machine(bytes)
  vm.start(2)
  const { deck: d } = vm.a
  const i = 2,
    j = 3
  for (const k of [i, j]) {
    d.a[k] = 2000
    d.b[k] = 2020
    d.w0[k] = 5
    d.w1[k] = 6
    d.x0[k] = k === i ? 1.4 : -4
    d.x1[k] = k === i ? 2 : -3.8
    d.y0[k] = k === i ? -3 : 2.5
    d.y1[k] = k === i ? 2 : 2
    d.dip[k] = k === i ? 1.8 : 0
    d.drift[k] = 1.4
    d.curve[k] = k === i ? 2 : -1.6
    d.tilt[k] = -0.18
    d.lift[k] = 0.8
  }
  const top = vm.e.scClearance(2010, 1.3)
  assert.ok(top > 5.13 && top < 5.15)
  assert.ok(vm.e.scSideEdge(2010, 1, 1) > 9.39)
  assert.ok(vm.e.scSideEdge(2010, -1, 1) < -10.99)
  for (const k of [i, j])
    for (let n = 0; n <= 40; n++) {
      const s = 2000 + 0.5 * n
      for (const q of [-1, 1]) {
        const x = vm.e.lane(k, s) + q * vm.e.widthAt(k, s) * 0.5
        const high = vm.e.heightAt(k, x, s) - d.y[k] + d.lift[k]
        assert.ok(high <= top + 1e-5)
      }
    }
})

test('set dressing is bounded, deterministic and leaves gameplay state unchanged', () => {
  const vm = machine(bytes)
  for (const low of [false, true])
    for (const id of [1, 2, 3, 4]) {
      vm.start(id)
      const { e, s, a } = vm
      const state = () =>
        Object.fromEntries(Object.entries(s).filter(([key]) => !key.startsWith('scenic')))
      const before = state()
      e.prepareScenery(s.theme, id, s.finishS, low)
      let rows = 0
      for (let bay = -2; bay * 21 < s.finishS + 47; bay++) {
        const n = e.furnishBay(bay)
        assert.ok(n >= 0 && n < a.scenic.kind.length && !s.scenicFault)
        const snapshot = Object.values(a.scenic).map(v => v.slice(0, n))
        assert.equal(e.furnishBay(bay), n)
        assert.deepEqual(
          Object.values(a.scenic).map(v => v.slice(0, n)),
          snapshot,
        )
        for (let i = 0; i < n; i++) {
          if (a.scenic.kind[i] < 0) continue
          assert.ok(scenicShapes[a.scenic.kind[i]])
          assert.ok(scenicFinishes[a.scenic.finish[i]])
        }
        rows += n
      }
      if (id !== 3) assert.ok(rows > 0)
      for (let step = 0; step < 120; step++) {
        const focus = (s.finishS * step) / 120
        const count = e.scWorkLights(step * 0.73, focus)
        assert.ok(count >= 0 && count <= 2)
        if (id === 1 || id === 4) assert.equal(count, 0)
        for (let i = 0; i < count; i++) {
          assert.ok(a.scenicLamp.power[i] >= 0 && a.scenicLamp.power[i] < 50)
          assert.ok(a.scenicLamp.reach[i] > 0)
          assert.ok(Math.abs(a.scenicLamp.z[i] + focus) < 24)
        }
      }
      assert.deepEqual(state(), before)
    }
})
