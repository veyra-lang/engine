// Compare complete public single-ray calls with typed packets. The same
// source and results are retained for replay and checked before timing.
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { load } from '@veyra-lang/veyra'
import * as current from '@veyra-lang/engine/physics3'
import { createRayIndex } from '@veyra-lang/engine/rays'
import { rayAccuracy } from '../research/scale/ray-cases.mjs'

const { values: args } = parseArgs({
  options: {
    base: { type: 'string', default: '.tmp/scale/base' },
    reference: { type: 'string', default: '.tmp/scale/reference' },
    rapier: { type: 'boolean' },
    out: { type: 'string' },
    rounds: { type: 'string', default: '21' },
    counts: { type: 'string', default: '64,1024,8192,16383' },
  },
})
const before = await import(pathToFileURL(resolve(args.base, 'packages/engine/physics3/index.mjs')))
const R = args.rapier
  ? (
      await import(
        pathToFileURL(
          resolve(args.reference, 'node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs'),
        )
      )
    ).default
  : null
if (R) await R.init()
const rounds = Number(args.rounds)
assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 101)
import { width, fixture, fill, singles } from '../research/scale/ray-scene.mjs'
const report = {
  cpu: cpus()[0].model,
  system: [process.platform, process.arch],
  runtime: process.version,
  rapier: R?.version(),
  rounds,
  width,
  unit: 'ms per packet of 512 rays or one index build',
  accuracy: { baseline: rayAccuracy(before), current: rayAccuracy(current) },
  samples: [],
}
const summary = times => {
  const ordered = times.toSorted((a, b) => a - b)
  return {
    median: ordered[Math.ceil(times.length * 0.5) - 1],
    p95: ordered[Math.ceil(times.length * 0.95) - 1],
    times,
  }
}
function build(api, n) {
  const src = api.physics3Source('', { bodies: n + 1, pairs: 16, joints: 1, events: 1 })
  const world = api.bindPhysics3(load(src, { simd: false, maxBytes: 64 << 20 }))
  world.reset()
  return world
}
function rapier(bodies, lines) {
  const w = new R.World({ x: 0, y: 0, z: 0 }),
    ids = new Map()
  for (const [i, { kind, position, rotation }] of bodies.entries()) {
    const desc =
      kind === 0
        ? R.ColliderDesc.ball(0.5)
        : kind === 1
          ? R.ColliderDesc.capsule(0.4, 0.4)
          : R.ColliderDesc.cuboid(0.5, 0.45, 0.55)
    const [x, y, z, real] = rotation
    const c = w.createCollider(desc.setTranslation(...position).setRotation({ x, y, z, w: real }))
    ids.set(c.handle, i + 1)
  }
  const then = performance.now()
  w.step()
  const firstStep = performance.now() - then
  const v = ([x, y, z]) => ({ x, y, z })
  const rays = lines.map(l => new R.Ray(v(l.origin), v(l.direction)))
  const out = new Float32Array(width * 9)
  return {
    firstStep,
    free: () => w.free(),
    run() {
      for (let i = 0, k = 0; i < width; i++, k += 9) {
        const r = rays[i]
        const h = w.castRayAndGetNormal(r, 1000, true)
        out[k + 1] = -1
        if (!h) {
          out[k] = -1
          continue
        }
        const p = r.pointAt(h.timeOfImpact)
        out[k] = ids.get(h.collider.handle)
        out[k + 2] = h.timeOfImpact
        out[k + 3] = p.x
        out[k + 4] = p.y
        out[k + 5] = p.z
        out[k + 6] = h.normal.x
        out[k + 7] = h.normal.y
        out[k + 8] = h.normal.z
      }
      return out
    },
  }
}
for (const count of args.counts.split(',').map(Number)) {
  assert.ok(Number.isInteger(count) && count >= 2 && count < 16384)
  const { bodies, lines, packed } = fixture(count)
  const a = build(before, count),
    b = build(current, count)
  fill(a, bodies)
  fill(b, bodies)
  const initial = performance.now()
  let index = createRayIndex(b)
  const firstBuild = performance.now() - initial
  const out = new Float32Array(width * 9),
    options = { out }
  const peer = R ? rapier(bodies, lines) : null
  const runners = {
    base: singles(a, lines),
    linear: singles(b, lines),
    indexed: singles(index, lines),
    scan: () => index.scan(packed, options),
    refreshScan: () => {
      index.refresh()
      return index.scan(packed, options)
    },
    ...(peer ? { rapier: peer.run } : {}),
  }
  const reference = runners.linear().slice()
  const peaks = {}
  function check(name) {
    const actual = runners[name]()
    let peak = 0
    for (let i = 0; i < width; i++) {
      assert.equal(actual[i * 9], lines[i].id, name + ' id ' + i)
      for (let j = i * 9; j < i * 9 + 9; j++)
        peak = Math.max(peak, Math.abs(actual[j] - reference[j]))
    }
    if (name === 'base' || name === 'rapier') assert.ok(peak < 0.001, name + ' ' + peak)
    else assert.deepEqual(actual, reference, name)
    peaks[name] = peak
  }
  const names = Object.keys(runners)
  const repeats = {},
    times = {},
    builds = []
  for (const name of names) {
    check(name)
    for (let j = 0; j < 3; j++) runners[name]()
    const t = performance.now()
    runners[name]()
    repeats[name] = Math.min(64, Math.max(1, Math.ceil(3 / Math.max(0.001, performance.now() - t))))
    times[name] = []
  }
  for (let i = 0; i < rounds; i++) {
    const buildStart = performance.now()
    const fresh = createRayIndex(b)
    builds.push(performance.now() - buildStart)
    assert.equal(fresh.stats.shapes, count)
    assert.deepEqual(fresh.scan(packed), reference)
    for (let j = 0; j < names.length; j++) {
      const name = names[(i + j) % names.length],
        run = runners[name],
        n = repeats[name]
      const start = performance.now()
      for (let k = 0; k < n; k++) run()
      times[name].push((performance.now() - start) / n)
    }
  }
  for (const name of names) check(name)
  peer?.free()
  const series = Object.fromEntries(names.map(k => [k, summary(times[k])]))
  const buildTimes = summary(builds)
  const gain = series.base.median / series.indexed.median
  const packedGain = series.base.median / series.scan.median
  const firstRay = Math.ceil(
    (width * buildTimes.median) / (series.linear.median - series.indexed.median),
  )
  const row = {
    count,
    hits: lines.filter(l => l.id >= 0).length,
    peaks,
    bytes: index.stats.bytes,
    firstBuild,
    firstStepRapier: peer?.firstStep,
    build: buildTimes,
    repeats,
    series,
    gain,
    packedGain,
    breakEven: firstRay > 0 && Number.isFinite(firstRay) ? firstRay : null,
  }
  report.samples.push(row)
  console.log(
    count,
    'build',
    row.build.median.toFixed(3),
    'ms',
    ...names.map(k => k + ' ' + series[k].median.toFixed(4)),
    'x' + gain.toFixed(1),
    'packet x' + packedGain.toFixed(1),
  )
}
if (args.out) writeFileSync(args.out, JSON.stringify(report, null, 2) + '\n')
