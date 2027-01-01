// Independent public queries over the same indexed, gently undulating ground.
// A second exact oracle lives in tests/triangle-surface.test.mjs.
import assert from 'node:assert/strict'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'
import { createTriangleSurface } from '@veyra-lang/engine/physics3'
const args = process.argv.slice(2)
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback)
const rounds = Number(opt('--rounds', 21))
assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 100)
const path = resolve(
  opt('--reference', '.tmp/scale/reference'),
  'node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs',
)
const { default: R } = await import(pathToFileURL(path))
await R.init()
const report = {
  runtime: process.version,
  cpu: cpus()[0].model,
  rounds,
  rapier: R.version(),
  unit: 'ms per swept sphere',
  samples: [],
}
const q = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(p * values.length) - 1]
const xyz = ([x, y, z]) => ({ x, y, z })
function mesh(side) {
  const positions = new Float32Array((side + 1) ** 2 * 3)
  const indices = new Uint32Array(side * side * 6)
  let k = 0
  for (let i = 0; i <= side; i++)
    for (let j = 0; j <= side; j++) {
      const a = i * (side + 1) + j,
        b = a + side + 1
      const x = 32 * (j / side - 0.5),
        z = 32 * (i / side - 0.5)
      positions.set([x, Math.sin(0.55 * x) * Math.cos(z * 0.5) + 0.1 * Math.cos(x + z), z], 3 * a)
      if (i < side && j < side) indices.set([a, b, a + 1, a + 1, b, b + 1], k++ * 6)
    }
  return { positions, indices }
}
const attempts = 192,
  radius = 0.15
let s = 632
const rand = () => ((s = (Math.imul(1664525, s) + 1013904223) | 0) >>> 0) / 4294967296
const queries = Array.from({ length: attempts }, (_, i) => {
  const start = [rand() * 22 - 11, 4, rand() * 22 - 11]
  const delta = [rand() * 2 - 1, i % 5 ? -8 : -2, rand() * 2 - 1]
  return { start, delta, p: xyz(start), v: xyz(delta) }
})
for (const side of [16, 64, 128]) {
  const terrain = mesh(side)
  const ball = new R.Ball(radius)
  const spin = { x: 0, y: 0, z: 0, w: 1 }
  const world = new R.World({ x: 0, y: 0, z: 0 })
  const create = performance.now()
  world.createCollider(R.ColliderDesc.trimesh(terrain.positions, terrain.indices))
  world.step()
  const built = performance.now()
  const surface = createTriangleSurface(terrain)
  const done = performance.now()
  const data = {
    Veyra: { setup: done - built, bytes: surface.indexBytes, times: [] },
    Rapier: { setup: built - create, times: [] },
  }
  const cases = {
    Veyra: ({ start, delta }) => surface.sweepSphere(start, delta, radius)?.fraction,
    Rapier: ({ p, v }) => world.castShape(p, spin, v, ball, 0, 1, true)?.time_of_impact,
  }
  let count = 0,
    peak = 0,
    different = 0
  for (const query of queries) {
    const a = cases.Veyra(query),
      b = cases.Rapier(query)
    if ((a == null) !== (b == null)) {
      different++
      continue
    }
    if (a == null) continue
    assert.ok(Number.isFinite(a) && Number.isFinite(b))
    count++
    peak = Math.max(peak, Math.abs(a - b) * Math.hypot(...query.delta))
  }
  console.log(side, count, different, peak)
  assert.equal(different, 0)
  assert.equal(count, attempts - Math.ceil(attempts / 5))
  function measure(name, reps) {
    let hits = 0
    const cast = cases[name]
    const t = performance.now()
    for (let j = 0; j < reps; j++)
      for (let i = 0; i < queries.length; i++) if (cast(queries[i]) != null) hits++
    const dt = performance.now() - t
    assert.equal(hits, reps * count)
    return dt / (queries.length * reps)
  }
  const names = Object.keys(cases)
  for (const key of names) measure(key, 12)
  for (let i = 0; i < rounds; i++) {
    for (const key of names) data[key].times.push(measure(key, 8))
    names.reverse()
  }
  for (const [name, row] of Object.entries(data)) {
    row.median = q(row.times, 0.5)
    row.p95 = q(row.times, 0.95)
    console.log(name, row.median, row.p95)
  }
  world.free()
  report.samples.push({
    triangles: surface.faces,
    queries: attempts,
    hits: count,
    different,
    radius,
    peak,
    data,
  })
}
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
