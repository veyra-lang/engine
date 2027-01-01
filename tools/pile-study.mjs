// Time complete solver ticks at one identical crowded starting state.
// A different fall while filling the box would change all later contacts.
// Warm-up, state restore, identity checks and rearming are outside timing.
import { createPit } from './lib/physics-pile.mjs'
import * as current from '@veyra-lang/engine/physics3'
import { parseArgs } from 'node:util'
import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const { values: o } = parseArgs({
  options: {
    out: { type: 'string' },
    base: { type: 'string', default: '.tmp/scale/base' },
    rounds: { type: 'string', default: '21' },
    counts: { type: 'string', default: '200,1000,4000' },
  },
})
const before = await import(pathToFileURL(resolve(o.base, 'packages/engine/physics3/index.mjs')))
const rounds = Number(o.rounds),
  batch = 8
assert.ok(rounds >= 3 && rounds <= 101 && Number.isInteger(rounds))
const summary = times => {
  const values = times.toSorted((a, b) => a - b)
  const at = p => values[Math.ceil(p * values.length) - 1]
  return { median: at(0.5), p95: at(0.95), times }
}
// The old revision kept a touch bit when the final feature disappeared
// inside a broad-phase pair. Verify each state element. An exception is
// allowed only for a 1 -> 0 transition in that exact empty pair.
function comparison(a, b) {
  const old = a.vm.arrays,
    now = b.vm.arrays
  for (const slot of a.vm.manifest.globals)
    if (!slot.name.startsWith('$'))
      assert.equal(a.vm.exports[slot.name].value, b.vm.exports[slot.name].value, slot.name)
  assert.deepEqual(Object.keys(now), Object.keys(old))
  const view = x => Buffer.from(x.buffer, x.byteOffset, x.byteLength)
  const retired = []
  for (const key of Object.keys(old)) {
    if (view(old[key]).equals(view(now[key]))) continue
    assert.equal(key, 'p3Pair.touch', 'Unexpected change in ' + key)
    for (let i = 0; i < old[key].length; i++)
      if (old[key][i] !== now[key][i]) {
        assert.equal(old[key][i], 1)
        assert.equal(now[key][i], 0)
        assert.equal(now['p3Pair.count'][i], 0)
        retired.push(i)
      }
  }
  return retired
}
const data = {
  cpu: cpus()[0].model,
  system: [process.platform, process.arch],
  runtime: process.version,
  rounds,
  batch,
  unit: 'ms per active solver tick at 60 Hz',
  samples: [],
}
for (const count of o.counts.split(',').map(Number)) {
  assert.ok(Number.isInteger(count) && count >= 20 && count <= 4500)
  const worlds = [before, current].map(api =>
    createPit(count, api.physics3Source, api.bindPhysics3),
  )
  const [a, b] = worlds
  for (let i = 0; i < 240; i++) {
    for (const id of a.bodies) a.vm.arrays['p3Body.rest'][id] = 0
    a.vm.exports.p3Step()
  }
  assert.equal(a.world.stats.awake, count)
  assert.equal(a.world.stats.overflow, false)
  for (const id of a.bodies) a.vm.arrays['p3Body.rest'][id] = 0
  const start = a.world.snapshot()
  b.world.restore(start)
  const origin = a.world.hash
  assert.equal(b.world.hash, origin)
  const retired = []
  for (let i = 0; i < batch; i++) {
    for (const { world } of worlds) world.step()
    retired.push(comparison(a, b))
  }
  const end = worlds.map(item => item.world.hash)
  const times = [[], []]
  function measure(which) {
    const { world, vm } = worlds[which]
    world.restore(start)
    const step = vm.exports.p3Step
    const then = performance.now()
    for (let i = 0; i < batch; i++) step()
    return (performance.now() - then) / batch
  }
  for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) measure(k)
  for (let i = 0; i < rounds; i++) {
    for (let j = 0; j < 2; j++) {
      const k = (i + j) & 1
      times[k].push(measure(k))
    }
  }
  for (const [i, { world }] of worlds.entries()) {
    assert.equal(world.hash, end[i])
    assert.equal(world.stats.overflow, false)
    assert.equal(world.stats.awake, count)
  }
  const [base, now] = times.map(summary)
  const row = {
    count,
    origin,
    end,
    retired,
    contacts: b.world.stats.contacts,
    pairs: b.world.stats.pairs,
    base,
    now,
    gain: base.median / now.median,
  }
  data.samples.push(row)
  console.log(
    count,
    row.pairs,
    base.median.toFixed(4),
    now.median.toFixed(4),
    'x' + row.gain.toFixed(3),
    row.end,
  )
}
if (o.out) writeFileSync(o.out, JSON.stringify(data, null, 2) + '\n')
