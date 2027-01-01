// Include host argument checks in all measurements. Also time a complete
// physics tick followed by 256 gameplay queries. No rendering or timers in
// the solver. Store each interval and compare all return values outside it.
import assert from 'node:assert/strict'
import { cpus, loadavg } from 'node:os'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { stateHash, stateParts } from '../packages/engine/app/state.mjs'
import * as current from '@veyra-lang/engine/physics3'
import { load } from '@veyra-lang/veyra'
const args = process.argv.slice(2)
const opt = (key, d) => (args.includes(key) ? args[args.indexOf(key) + 1] : d)
const previous = await import(
  pathToFileURL(resolve(opt('--base', '.tmp/scale/base'), 'packages/engine/physics3/index.mjs'))
)
const rounds = Number(opt('--rounds', 21))
assert(Number.isInteger(rounds) && rounds >= 3 && rounds <= 100)
const report = {
  cpu: cpus()[0].model,
  runtime: process.version,
  load: loadavg(),
  rounds,
  unit: 'ms per batch',
  samples: [],
}
function build(api, small) {
  const w = small
    ? api.bindPhysics3(load(api.physics3Source('', { bodies: 32, pairs: 64, joints: 2 })))
    : api.createWorld3()
  w.reset()
  const ground = w.plane({})
  const balls = Array.from({ length: small ? 16 : 256 }, (_, i) =>
    w.sphere({ radius: 0.5, position: [2 * (i % 16), 0.5, Math.floor(i / 16) * 2] }),
  )
  w.step(64)
  assert.equal(w.stats.overflow, false)
  assert.equal(w.stats.awake, 0)
  for (const b of balls) assert.equal(w.touching(ground, b), true)
  return { w, ground, balls }
}
// Compare each original field, the projected hash and the complete hash.
// The default kernel maintains its existing memory layout.
function equivalent(before, after) {
  const old = before.vm,
    now = after.vm
  const slots = stateParts(now)
  const names = new Map(now.manifest.arrays.map((v, i) => [v.name, slots.lanes[i]]))
  const globals = old.manifest.globals
    .filter(g => !g.name.startsWith('$'))
    .map(g => {
      assert.equal(now.exports[g.name].value, old.exports[g.name].value, g.name)
      return now.exports[g.name]
    })
  const lanes = old.manifest.arrays.map(v => {
    const a = old.arrays[v.name],
      b = now.arrays[v.name]
    assert.equal(a.constructor, b.constructor, v.name)
    assert.equal(a.byteLength, b.byteLength, v.name)
    assert.ok(
      Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(
        Buffer.from(b.buffer, b.byteOffset, b.byteLength),
      ),
      v.name,
    )
    return names.get(v.name)
  })
  const projected = stateHash(now, { globals, lanes })
  assert.equal(before.hash, projected)
  assert.equal(before.hash, after.hash)
  return {
    globals: globals.length,
    arrays: lanes.length,
    baseline: before.hash,
    projected,
    currentHash: after.hash,
    wasmBytes: [old, now].map(vm => vm.exports.memory.buffer.byteLength),
  }
}
const q = (a, p) => [...a].sort((a, b) => a - b)[Math.ceil(a.length * p) - 1]
for (const small of [true, false]) {
  const worlds = [previous, current].map(api => build(api, small))
  for (const kind of ['touch', 'miss', 'mixed', 'tick']) {
    const steps = kind === 'tick'
    const work = worlds.map(({ w, ground, balls }) => {
      const a = new Int32Array(256),
        b = new Int32Array(256)
      const bitset = new Uint8Array(256)
      let expected = 0
      for (let i = 0; i < a.length; i++) {
        const hit = kind === 'touch' || (kind !== 'miss' && i % 2 === 0)
        const l = balls[i % balls.length],
          r = hit ? ground : balls[(i + 1) % balls.length]
        a[i] = i % 3 ? l : r
        b[i] = i % 3 ? r : l
        expected += +hit
        bitset[i] = +hit
      }
      function run(count) {
        let sum = 0
        const start = performance.now()
        for (let k = 0; k < count; k++) {
          if (steps) w.step()
          for (let i = 0; i < a.length; i++) sum += w.touching(a[i], b[i])
        }
        const dt = performance.now() - start
        assert.equal(sum, count * expected)
        return dt / count
      }
      function check() {
        for (let i = 0; i < a.length; i++) assert.equal(+w.touching(a[i], b[i]), bitset[i])
      }
      check()
      // Keep the number of simulated ticks equal in the composite workload.
      const repeats = steps
        ? 8
        : Math.min(4096, Math.max(1, Math.ceil(4 / Math.max(run(8), 0.001))))
      for (let i = 0; i < 4; i++) run(repeats)
      return { run, check, repeats, times: [] }
    })
    for (let i = 0; i < rounds; i++)
      for (let j = 0; j < work.length; j++) {
        const w = work[(i + j) % 2]
        w.times.push(w.run(w.repeats))
      }
    for (const w of work) w.check()
    const verified = equivalent(worlds[0].w, worlds[1].w)
    const [before, after] = work.map(({ times, repeats }) => ({
      times,
      repeats,
      median: q(times, 0.5),
      p95: q(times, 0.95),
    }))
    const gain = before.median / after.median
    const gainP05 = q(
      before.times.map((v, i) => v / after.times[i]),
      0.05,
    )
    const { pairs } = worlds[0].w.capacity
    report.samples.push({ pairs, kind, verified, before, after, gain, gainP05, queries: 256 })
    console.log(
      pairs,
      kind,
      before.median.toFixed(4),
      after.median.toFixed(4),
      '×' + gain.toFixed(2),
      'p05 ×' + gainP05.toFixed(2),
    )
  }
}
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
