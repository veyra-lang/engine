import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { bindECS, createECS, ecsSource } from '@veyra-lang/engine/ecs'
const components = {
  position: { x: 'real', y: 'real' },
  speed: { dx: 'real', dy: 'real' },
  asleep: {},
  points: { value: 'int', t: 'double' },
}
const source = `
pub fn move(dt:real) {
    let include = EC_position | EC_speed
    var i = ecNext(0, include, EC_asleep)
    while i >= 0 {
        ec_position[i].x += ec_speed[i].dx * dt
        ec_position[i].y += ec_speed[i].dy * dt
        i = ecNext(i + 1, include, EC_asleep)
    }
}
`
test('a Veyra system iterates typed columns, skips sleeping entities and replays an identical tick', () => {
  const opts = { capacity: 99, components }
  const world = createECS(opts, source)
  const ids = Array.from({ length: 99 }, (_, i) =>
    world.spawn({
      position: { x: i },
      speed: { dx: 4, dy: -1 },
      ...(i % 4 ? {} : { asleep: true }),
    }),
  )
  assert.equal(world.count, 99)
  assert.throws(() => world.spawn(), /free entity/)
  const before = world.hash
  assert.deepEqual(
    world.query(['speed', 'position'], ['asleep']),
    ids.filter((_, i) => i % 4),
  )
  assert.equal(before, world.hash)
  const state = world.snapshot()
  world.vm.exports.move(0.25)
  const lanes = world.lanes.position
  for (const id of ids) {
    const i = world.indexOf(id)
    assert.equal(lanes.x[i], i + (i % 4 ? 1 : 0))
    assert.equal(lanes.y[i], i % 4 ? -0.25 : 0)
  }
  const measured = world.hash
  world.restore(state)
  assert.equal(world.hash, before)
  world.vm.exports.move(0.25)
  assert.equal(world.hash, measured)
  assert.equal(world.destroy(ids[31]), true)
  assert.equal(world.destroy(ids[31]), false)
  const newId = world.spawn({ points: { value: 4, t: Math.PI } })
  assert.notEqual(ids[31], newId)
  assert.equal(world.lanes.points.t[31], Math.PI)
  assert.equal(world.indexOf(newId), 31)
  assert.equal(world.indexOf(ids[31]), -1)
  assert.equal(world.has(ids[31], ['position']), false)
  assert.equal(lanes.x[31], 0)
  world.update(newId, { position: { y: 3 } })
  assert.equal(lanes.x[31], 0)
  assert.equal(lanes.y[31], 3)
  world.remove(newId, ['position'])
  assert.equal(lanes.y[31], 0)
  assert.deepEqual(world.query(['points']), [newId])
  world.restore(state)
  assert.equal(world.indexOf(newId), -1)
  assert.deepEqual(world.query(), ids)
  assert.throws(() => world.restore({}))
  assert.throws(() => createECS(opts).restore(state))
})
test('component masks across full and partial 32-slot words match 10,000 randomized reference operations', () => {
  const tags = Object.fromEntries(Array.from({ length: 31 }, (_, i) => ['tag' + i, {}]))
  const world = createECS({ components: tags, capacity: 129 })
  let seed = 24
  const rand = n => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) % n
  const data = new Map(),
    dead = []
  for (let i = 0; i < 10000; i++) {
    const key = 'tag' + rand(31)
    const id = [...data.keys()][rand(data.size || 1)]
    const r = rand(17)
    if (!id || (r < 5 && data.size < 129)) {
      const created = world.spawn({ [key]: true })
      data.set(created, new Set([key]))
    } else if (r < 8) {
      assert.equal(world.destroy(id), true)
      dead.push(id)
      data.delete(id)
    } else if (r < 13) {
      world.update(id, { [key]: true })
      data.get(id).add(key)
    } else {
      world.remove(id, [key])
      data.get(id).delete(key)
    }
    if (i % 21 === 0) {
      const include = i % 2 ? [key] : [],
        exclude = ['tag' + rand(31)]
      const expected = [...data.keys()]
        .filter(
          id => include.every(k => data.get(id).has(k)) && !exclude.some(k => data.get(id).has(k)),
        )
        .sort((a, b) => world.indexOf(a) - world.indexOf(b))
      assert.deepEqual(world.query(include, exclude), expected)
      assert.equal(world.count, data.size)
    }
  }
  for (const id of dead) assert.equal(world.has(id), false)
})
test('invalid edits are atomic, declarations are deterministic and a different schema cannot attach', () => {
  const opts = { capacity: 16, components }
  const code = ecsSource(source, opts)
  const reverse = Object.fromEntries(Object.entries(components).reverse())
  assert.equal(code, ecsSource(source, { capacity: 16, components: reverse }))
  const vm = load(code, { tests: true })
  for (const t of vm.manifest.tests) vm.call(t.name)
  const w = bindECS(vm, opts)
  const id = w.spawn({ position: { x: 1 } })
  const hash = w.hash
  for (const values of [
    { position: { x: 2, y: NaN } },
    { speed: { dy: 1e60 } },
    { points: { value: 1.2 } },
    { speed: { bad: 8 } },
    { unknown: true },
  ]) {
    assert.throws(() => w.update(id, values))
    assert.throws(() => w.spawn(values))
    assert.equal(w.hash, hash)
  }
  assert.throws(() => w.update(null, {}))
  assert.throws(() => w.remove(2 ** 32 + id, ['asleep']))
  assert.throws(() => w.query(['alien']))
  assert.throws(() =>
    bindECS(vm, { capacity: 16, components: { position: {}, speed: {}, asleep: {}, other: {} } }),
  )
  for (const input of [
    { components: {} },
    { components, capacity: 0 },
    { components, capacity: 262145 },
    { components: { 'name;': {} } },
    { components: { p: { x: 'hello' } } },
    { components: { p: { 'x:int}\nfn': 'real' } } },
  ])
    assert.throws(() => ecsSource('', input))
})
test('packed groups stay exact across swaps, tag-only transitions, revivals and time travel', () => {
  const options = {
    capacity: 257,
    components,
    groups: {
      active: { include: ['position', 'speed'], exclude: ['asleep'] },
      rest: { include: ['asleep'] },
      visible: { include: ['position'], exclude: ['points', 'asleep'] },
    },
  }
  const w = createECS(
    options,
    `
pub fn moveGroup() {
    for k in 0..ecSize_active {
        let i=ecRows_active[k]
        ec_position[i].x+=ec_speed[i].dx
    }
}`,
  )
  const ids = Array.from({ length: w.capacity }, (_, i) =>
    w.spawn({ position: { x: i }, speed: { dx: 2 }, ...(i % 3 ? {} : { asleep: true }) }),
  )
  const check = () => {
    const before = w.hash
    for (const [name, { include, exclude }] of Object.entries(options.groups)) {
      const matches = w.groups[name]()
      assert.equal(matches.length, new Set(matches).size)
      assert.deepEqual(
        matches.sort((a, b) => a - b),
        w.query(include, exclude).sort((a, b) => a - b),
      )
      const inverse = w.vm.arrays['ecRank_' + name]
      const rows = w.vm.arrays['ecRows_' + name]
      w.groups[name]().forEach((id, k) => {
        assert.equal(rows[k], w.indexOf(id))
        assert.equal(inverse[rows[k]], k + 1)
      })
      for (let k = matches.length; k < rows.length; k++) assert.equal(rows[k], 0)
    }
    assert.equal(w.hash, before)
  }
  check()
  const saved = w.snapshot()
  const before = w.hash
  let seed = 13
  const rand = n => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) % n
  const change = () => {
    seed = 13
    for (let j = 0; j < 4500; j++) {
      const k = rand(ids.length),
        id = ids[k]
      const key = Object.keys(components)[rand(113) % 4]
      const action = rand(11)
      if (action < 4) w.update(id, { [key]: true })
      else if (action < 9) w.remove(id, [key])
      else {
        w.destroy(id)
        ids[k] = w.spawn({ [key]: true })
      }
      if (j % 79 === 0) check()
    }
    check()
    const active = new Set(w.groups.active())
    const positions = w.lanes.position.x.slice()
    w.vm.exports.moveGroup()
    for (const id of ids) {
      const i = w.indexOf(id)
      assert.equal(w.lanes.position.x[i], positions[i] + (active.has(id) ? w.lanes.speed.dx[i] : 0))
    }
    return w.hash
  }
  const measured = change()
  w.restore(saved)
  assert.equal(w.hash, before)
  ids.splice(0, ids.length, ...w.query())
  assert.equal(change(), measured)
  for (const id of ids) assert.equal(w.destroy(id), true)
  check()
  assert.throws(() => bindECS(w.vm, { ...options, groups: {} }))
  assert.throws(() =>
    bindECS(w.vm, { ...options, groups: { ...options.groups, active: { include: ['position'] } } }),
  )
  for (const bad of [
    { include: [] },
    { include: ['bad'] },
    { include: ['position'], exclude: ['position'] },
    { include: ['position'], wrong: 1 },
  ]) {
    assert.throws(() => createECS({ ...options, groups: { active: bad } }))
  }
  assert.throws(() =>
    createECS({
      ...options,
      groups: Object.fromEntries(
        Array.from({ length: 17 }, (_, i) => ['g' + i, { include: ['position'] }]),
      ),
    }),
  )
  assert.throws(() => createECS({ components: { ALL: {} } }))
})
test('capacity-one generation exhaustion retires a slot without reviving the original id', () => {
  const w = createECS({ components: { tag: {} }, capacity: 1, groups: { g: { include: ['tag'] } } })
  w.spawn({ tag: true })
  w.vm.arrays.ecId[0] = 2147483647
  assert.equal(w.destroy(2147483647), true)
  assert.deepEqual(w.groups.g(), [])
  assert.equal(w.count, 0)
  assert.throws(() => w.spawn(), /free entity/)
  assert.equal(w.has(1), false)
})
test('clear retains expired generations, resets fields and restores ascending allocation', () => {
  const world = createECS({
    capacity: 4,
    components,
    groups: { active: { include: ['position'] } },
  })
  const ids = Array.from({ length: 4 }, (_, i) => world.spawn({ position: { x: i + 1 } }))
  world.destroy(ids[2])
  world.destroy(ids[0])
  world.clear()
  world.clear()
  assert.deepEqual(world.groups.active(), [])
  assert.equal(world.count, 0)
  for (let i = 0; i < 4; i++) {
    const id = world.spawn({ position: true })
    assert.equal(world.indexOf(id), i)
    assert.equal(world.has(ids[i]), false)
    assert.equal(world.lanes.position.x[i], 0)
  }
})
