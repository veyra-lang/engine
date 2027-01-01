// Time the complete flood, including the first and last call, plus its
// longest uninterrupted part. No yielding or drawing time in totals.
import assert from 'node:assert/strict'
import { cpus } from 'node:os'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { compile, instantiate } from '@veyra-lang/veyra'
import * as current from '@veyra-lang/engine/nav'
const args = process.argv.slice(2)
const opt = (key, d) => (args.includes(key) ? args[args.indexOf(key) + 1] : d)
const previous = await import(
  pathToFileURL(resolve(opt('--base', '.tmp/scale/base'), 'packages/engine/nav/index.mjs'))
)
const rounds = Number(opt('--rounds', 15))
const budget = Number(opt('--budget', 4096))
assert(Number.isInteger(rounds) && rounds >= 3 && rounds <= 100)
const report = {
  cpu: cpus()[0].model,
  runtime: process.version,
  unit: 'ms',
  rounds,
  budget,
  samples: [],
}
function make(api, n, weighted) {
  const source = api.navSource('', { cells: n * n, points: 1024 })
  const { bytes } = compile(source, { simd: false, maxBytes: 64 << 20 })
  const nav = api.bindNav(instantiate(new WebAssembly.Module(bytes)))
  nav.reset({ width: n, depth: n })
  let seed = 7
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  for (let i = 0; i < n * n; i++) {
    if (rand() < 0.25) nav.set(i, 0)
    else if (weighted) nav.set(i, 1 + Math.floor(rand() * 11))
  }
  return nav
}
const q = (a, p) => [...a].sort((a, b) => a - b)[Math.ceil(a.length * p) - 1]
for (const [side, weighted] of [
  [64, false],
  [128, false],
  [256, false],
  [512, false],
  [256, true],
]) {
  const grids = [previous, current, current].map(api => make(api, side, weighted))
  const names = ['before', 'sync', 'sliced']
  const data = Object.fromEntries(names.map(name => [name, []]))
  const times = []
  let reached
  for (let i = -3; i < rounds; i++) {
    // Keep inputs identical across implementations. Change goals every round.
    const goals =
      i % 2 === 0
        ? [[side / 2, side / 2]]
        : [
            [side * 0.25, side * 0.75],
            [side * 0.7, side * 0.3],
          ]
    let status
    for (let k = 0; k < 3; k++) {
      const mode = (k + i + 3) % 3
      const nav = grids[mode],
        name = names[mode]
      const intervals = []
      const start = performance.now()
      if (name === 'sliced') {
        const job = nav.planFlow(0, goals)
        let t = start
        do {
          status = job.step(budget)
          const now = performance.now()
          intervals.push(now - t)
          t = now
        } while (status === 'pending')
        assert.equal(status, 'done')
        reached = job.visited
      } else {
        reached = nav.flow(0, goals)
        intervals.push(performance.now() - start)
      }
      if (i >= 0) {
        const total = intervals.reduce((x, y) => x + y, 0)
        data[name].push({ total, worst: Math.max(...intervals), reached })
        if (name === 'sliced') times.push(intervals)
      }
    }
    assert.equal(grids[0].hash, grids[1].hash)
    assert.equal(grids[0].hash, grids[2].hash)
    for (const g of grids.slice(1)) {
      for (const key of ['nvAway', 'nvFlow'])
        assert.deepEqual(grids[0].vm.arrays[key], g.vm.arrays[key])
    }
  }
  const stats = Object.fromEntries(
    names.map(name => [
      name,
      {
        total: q(
          data[name].map(x => x.total),
          0.5,
        ),
        p95: q(
          data[name].map(x => x.total),
          0.95,
        ),
        longestMedian: q(
          data[name].map(x => x.worst),
          0.5,
        ),
        longestP95: q(
          data[name].map(x => x.worst),
          0.95,
        ),
      },
    ]),
  )
  report.samples.push({ side, weighted, stats, data, times })
  console.log(side, weighted ? 'weighted' : 'plain', reached, 'reachable,', grids[0].hash)
  console.table(stats)
}
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
