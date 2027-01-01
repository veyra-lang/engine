// Optional comparison. Keep schema, lanes, active set, update count and
// positions identical. Exclude compilation and world creation from timing.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createECS } from '@veyra-lang/engine/ecs'

const args = process.argv.slice(2)
const opt = (key, fallback) => (args.includes(key) ? args[args.indexOf(key) + 1] : fallback)
const home = resolve(opt('--reference', '.tmp/scale/reference'), 'node_modules/bitecs')
const E = await import(pathToFileURL(resolve(home, 'dist/core/index.min.mjs')))
const rounds = +opt('--rounds', 21)
assert.ok(Number.isSafeInteger(rounds) && rounds >= 3 && rounds <= 100)
const capacity = 65536
const components = {
  position: { x: 'real', y: 'real' },
  velocity: { x: 'real', y: 'real' },
  asleep: {},
}
const code = `
pub fn moveIndexed() {
    for k in 0..ecSize_active {
        let i = ecRows_active[k]
        ec_position[i].x += ec_velocity[i].x
        ec_position[i].y += ec_velocity[i].y
    }
}
pub fn move() {
    for w in 0..EC_WORDS {
        var bits = ecWord(w, EC_position | EC_velocity, EC_asleep)
        while bits != 0 {
            let i = w * 32 + ctz(bits)
            ec_position[i].x += ec_velocity[i].x
            ec_position[i].y += ec_velocity[i].y
            bits = bits & (bits - 1)
        }
    }
}
pub fn toggle(n: int) {
    for i in 0..n {
        let id = ecId[i]
        if (ecBits[i] & EC_asleep) == 0 {
            ecGive(id, EC_asleep)
        } else {
            ecDrop(id, EC_asleep)
        }
    }
}
`
const report = {
  runtime: process.version,
  cpu: cpus()[0].model,
  bitecs: JSON.parse(readFileSync(resolve(home, 'package.json'))).version,
  rounds,
  capacity,
  unit: 'ms per system tick',
  samples: [],
}
const q = (a, p) => [...a].sort((a, b) => a - b)[Math.ceil(a.length * p) - 1]
const dx = i => ((i & 7) + 1) / 8
const dy = i => -((i & 15) + 1) / 16
const awake = (i, count) => ((40503 * i + 17) & 65535) < count
function makeVeyra(count, toggled, indexed = false) {
  const groups = { active: { include: ['position', 'velocity'], exclude: ['asleep'] } }
  const rules = indexed ? code : code.slice(code.indexOf('pub fn move()'))
  const w = createECS({ capacity, components, groups: indexed ? groups : {} }, rules)
  const api = w.vm.exports
  const { position: p, velocity: v } = w.lanes
  for (let i = 0; i < capacity; i++) {
    assert.equal(
      api.ecSpawn(w.masks.position | w.masks.velocity | (awake(i, count) ? 0 : w.masks.asleep)),
      i + 1,
    )
    p.x[i] = i
    p.y[i] = i % 13
    v.x[i] = dx(i)
    v.y[i] = dy(i)
  }
  const move = indexed ? api.moveIndexed : api.move
  return {
    name: indexed ? 'Veyra' : 'scan',
    p,
    at: i => i,
    tick() {
      if (toggled) api.toggle(toggled)
      move()
    },
    active() {
      return w.query(['position', 'velocity'], ['asleep']).length
    },
  }
}
function makeBitEcs(count, toggled, cached = false) {
  const pair = () => ({ x: new Float32Array(capacity + 1), y: new Float32Array(capacity + 1) })
  const p = pair(),
    v = pair(),
    asleep = {}
  const w = E.createWorld()
  const ids = new Uint32Array(capacity)
  for (let i = 0; i < capacity; i++) {
    const id = (ids[i] = E.addEntity(w))
    assert.ok(id <= capacity)
    E.addComponents(w, id, p, v)
    if (!awake(i, count)) E.addComponent(w, id, asleep)
    p.x[id] = i
    p.y[id] = i % 13
    v.x[id] = dx(i)
    v.y[id] = dy(i)
  }
  const terms = [p, v, E.Not(asleep)]
  const registered = cached ? E.registerQuery(w, terms) : null
  return {
    name: cached ? 'registered' : 'bitECS',
    p,
    at: i => ids[i],
    tick() {
      for (let i = 0; i < toggled; i++) {
        const id = ids[i]
        if (E.hasComponent(w, id, asleep)) E.removeComponent(w, id, asleep)
        else E.addComponent(w, id, asleep)
      }
      if (registered && toggled) E.commitRemovals(w)
      const matched = registered ? registered.dense : E.query(w, terms)
      for (let k = 0; k < matched.length; k++) {
        const i = matched[k]
        p.x[i] += v.x[i]
        p.y[i] += v.y[i]
      }
    },
    active() {
      return E.query(w, terms).length
    },
  }
}
for (const [count, toggled, repeats] of [
  [65536, 0, 64],
  [6554, 0, 240],
  [655, 0, 512],
  [32768, 2048, 32],
]) {
  const engines = [
    makeVeyra(count, toggled),
    makeVeyra(count, toggled, true),
    makeBitEcs(count, toggled),
    makeBitEcs(count, toggled, true),
  ]
  const data = {}
  function check(engine, ticks) {
    assert.equal(ticks % 2, 0)
    assert.equal(engine.active(), count)
    for (let i = 0; i < capacity; i++) {
      const k = i < toggled ? ticks / 2 : awake(i, count) ? ticks : 0
      const j = engine.at(i)
      assert.equal(engine.p.x[j], Math.fround(i + dx(i) * k))
      assert.equal(engine.p.y[j], Math.fround((i % 13) + dy(i) * k))
    }
  }
  const warm = 80
  for (const engine of engines) {
    data[engine.name] = { times: [] }
    check(engine, 0)
    for (let j = 0; j < warm; j++) engine.tick()
    check(engine, warm)
  }
  for (let i = 0; i < rounds; i++)
    for (let order = 0; order < engines.length; order++) {
      const engine = engines[(order + i) % engines.length]
      const start = performance.now()
      for (let j = 0; j < repeats; j++) engine.tick()
      data[engine.name].times.push((performance.now() - start) / repeats)
    }
  for (const e of engines) {
    check(e, warm + repeats * rounds)
    const row = data[e.name]
    row.median = q(row.times, 0.5)
    row.p95 = q(row.times, 0.95)
    console.log(count, toggled, e.name, row.median, row.p95)
  }
  report.samples.push({ count, toggled, repeats, warm, data })
}
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
