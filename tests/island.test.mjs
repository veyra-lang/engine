import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createCompiler } from '@veyra-lang/veyra/compiler'
import { load } from '@veyra-lang/veyra'
import { bindIsland, islandSource, brushes, dimensions } from '../packages/engine/island/index.mjs'
import { recipes, recipeSource } from '../web/island/recipes.mjs'
const compiler = createCompiler(
  read(fileURLToPath(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))),
)
const samples = read(new URL('../packages/engine/island/tests.vey', import.meta.url), 'utf8')
const module = new WebAssembly.Module(compiler.compile(islandSource(), { metadata: true }).bytes)
const make = () => bindIsland(module)
test('Cala Luma exercises geometry, drawing, walk and navigation on both compilation paths', () => {
  for (const optimize of [false, true]) {
    const code = compiler.compile(islandSource(samples), {
      tests: true,
      optimize,
      simd: optimize,
      metadata: true,
    })
    const mod = new WebAssembly.Module(code.bytes)
    const meta = JSON.parse(
      new TextDecoder().decode(WebAssembly.Module.customSections(mod, 'veyra')[0]),
    )
    assert.ok(meta.tests.length >= 9)
    for (const item of meta.tests) {
      const e = new WebAssembly.Instance(mod, { math: Math }).exports
      try {
        e[item.name]()
      } catch {
        assert.fail(item.title + ' at ' + e.$testLine.value)
      }
    }
  }
})
test('an agent can extend one island from Veyra and inspect it in JavaScript', () => {
  const island = bindIsland(
    load(
      islandSource(
        'pub fn design() -> int { emptyIsland(17); beginEdit(); let h=addHouse(20,16,5,4,1); commit(); return h }',
      ),
    ),
  )
  assert.equal(island.api.design(), 0)
  assert.equal(island.s.homes, 1)
  assert.equal(island.a.house.style[0], 1)
})
test('a compact plan survives reloading; undo and redo survive a fork', () => {
  const a = make(),
    b = make()
  a.reset()
  b.clear()
  const baseline = a.save()
  assert.equal(a.planBytes, 3544)
  assert.ok(a.memory <= 2 * 1024 * 1024)
  assert.ok(b.restore(baseline))
  assert.deepEqual(b.save(), baseline)
  assert.equal(b.restore(baseline.slice(1)), false)
  assert.ok(b.stroke('flowers', [18, 22], [22, 22]) > 0)
  const change = b.save()
  assert.notDeepEqual(change, baseline)
  assert.ok(b.undo())
  assert.deepEqual(b.save(), baseline)
  assert.ok(b.redo())
  assert.deepEqual(b.save(), change)
  b.undo()
  b.stroke('path', [18, 22], [22, 22])
  assert.equal(b.redo(), false)
})
test('editing a foundation never erases a construction when cancelled', () => {
  const a = make()
  a.clear()
  const id = a.home(21, 17, 4, 4, 1)
  assert.equal(id, 0)
  const data = a.save()
  assert.throws(
    () =>
      a.edit(e => {
        e.removeHouse(id)
        throw Error('interrupted')
      }),
    /interrupted/,
  )
  assert.deepEqual(a.save(), data)
  assert.throws(() => a.home(0, 0, 11, 4))
  assert.throws(() => a.stroke('other', [13, 11]))
  assert.equal(a.home(23, 17, 4, 4, 2), -1)
})
test('dense gardens keep moving parts inside the fixed instance budget', () => {
  const m = make()
  for (const key of ['flowers', 'lemon', 'cypress', 'olive', 'planter', 'path']) {
    m.clear()
    m.edit(e => {
      for (let v = 0; v < 40; v++) e.paintLine(0, v, 47, v, brushes[key], 0)
    })
    const fixed = m.api.buildVillage(),
      all = m.api.animate(0.75)
    assert.ok(all > fixed, key)
    assert.ok(!m.s.overflow, key)
    assert.ok(m.restore(m.save()), key)
  }
})
test('multi-cell edits retain the last 47 independent undo points', () => {
  const m = make()
  m.clear()
  for (let n = 0; n < 61; n++) m.stroke(n % 2 ? 'path' : 'flowers', [20, 20], [22, 20], 0)
  let n = 0
  while (m.undo()) n++
  assert.equal(n, dimensions.maxUndo)
  assert.equal(m.s.cursor, m.s.depth)
  while (m.redo()) n--
  assert.equal(n, 0)
})
test('a real path search follows edits to both banks', () => {
  const m = make()
  m.clear()
  const route = () => m.api.planRoute(-5, 0, 5, 0)
  assert.equal(route(), 15)
  m.stroke('river', [24, 0], [24, 39], 1)
  assert.equal(route(), -1)
  assert.equal(m.bridge([20, 20], [28, 20]), 0)
  assert.equal(route(), 15)
  assert.ok(m.undo())
  assert.equal(route(), -1)
  assert.ok(m.redo())
  assert.equal(route(), 15)
})
test('all displayed programs compile independently and lead the walker to the beacon', () => {
  const combined = bindIsland(load(islandSource(recipeSource)))
  const expected = {
    terrace: [12, 2, 17.3, 330],
    canal: [11, 3, 14.1, 627],
    garden: [10, 2, 16.7, 330],
  }
  for (const { id, source } of recipes) {
    const each = bindIsland(load(islandSource(source)))
    const { api: e, s, a } = each
    e[id]()
    combined.api[id]()
    assert.deepEqual(combined.save(), each.save(), id)
    const [homes, spans, hour, ticks] = expected[id]
    assert.equal(s.homes, homes)
    assert.equal(s.spans, spans)
    assert.equal(s.problem, 0)
    assert.ok(Math.abs(s.sunHour - hour) < 0.001)
    if (id === 'terrace') {
      assert.equal(a.house.style[0], 1)
      assert.equal(a.house.roof[1], 12)
    } else if (id === 'canal') {
      assert.equal(e.tile(24, 22), brushes.river)
      assert.ok(a.pathAt[24 + 22 * 48] > 0)
    } else {
      assert.equal(e.tile(27, 17), brushes.lemon)
      assert.equal(e.tile(30, 19), brushes.lemon)
      assert.equal(e.tile(28, 19), brushes.olive)
    }
    const plan = each.save()
    assert.ok(e.startWalk())
    assert.equal(e.interact(), 1)
    let steps = 0
    while (++steps < 900 && e.actionNear() !== 2) {
      const x = s.catX - s.playerX,
        z = s.catZ - s.playerZ
      const distance = Math.max(0.56, Math.hypot(x, z))
      e.stepWalk(x / distance, z / distance, false, false)
    }
    assert.equal(e.interact(), 2, id)
    assert.equal(steps, ticks, id)
    assert.ok(s.lit)
    assert.deepEqual(each.save(), plan, id)
  }
})
test('warmth follows rebuilt homes and does not change the stored plan', () => {
  const m = make()
  m.reset()
  const before = m.save()
  assert.equal(m.api.buildVillage(), 5067)
  assert.equal(m.api.animate(3), 5196)
  const lights = m.a.soil.warmth.slice()
  assert.ok(lights.some(v => v > 0.9))
  assert.ok(lights.every(v => Number.isFinite(v) && v >= 0 && v <= 1))
  assert.deepEqual(m.save(), before)
  m.edit(e => e.removeHouse(1))
  m.api.buildVillage()
  assert.ok(lights.some((v, i) => v > m.a.soil.warmth[i] + 0.5))
  assert.ok(m.undo())
  m.api.buildVillage()
  assert.deepEqual(m.a.soil.warmth, lights)
})
test('invalid plans and interruptions leave the previous committed state usable', () => {
  const m = make(),
    first = m.save()
  assert.equal(m.restore(new Uint8Array(m.planBytes)), false)
  assert.deepEqual(m.save(), first)
  assert.equal(m.home(15, 15, 4, 4, 1), 0)
  assert.ok(m.undo())
  assert.deepEqual(m.save(), first)
  assert.ok(m.redo())
  const valid = m.save()
  for (const [offset, bad] of [
    [2, 9],
    [3, -99],
    [5, 11],
    [7, 4],
    [8, 0],
    [9, 4],
    [10, 99],
  ]) {
    const plan = valid.slice()
    new Int32Array(plan.buffer)[offset] = bad
    assert.equal(m.restore(plan), false)
    assert.deepEqual(m.save(), valid)
  }
  assert.throws(
    () =>
      m.edit(e => {
        e.removeHouse(0)
        m.restore(valid)
      }),
    /current edit/,
  )
  assert.deepEqual(m.save(), valid)
  assert.throws(() => m.edit(() => Promise.resolve()), /synchronous/)
  assert.equal(m.s.drawing, false)
})
test('public example works from a fresh program', () => {
  const town = bindIsland(load(islandSource()))
  town.clear()
  town.stroke('river', [24, 0], [24, 39], 1)
  assert.equal(town.bridge([20, 20], [28, 20]), 0)
  assert.equal(town.home(15, 15, 4, 4, 1), 0)
  assert.equal(town.api.planRoute(-5, 0, 5, 0), 15)
  const again = bindIsland(load(islandSource()))
  assert.ok(again.restore(town.save()))
  assert.deepEqual(again.save(), town.save())
})
