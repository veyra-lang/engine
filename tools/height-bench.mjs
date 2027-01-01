import { createHeightfield } from '@veyra-lang/engine/terrain'
import { inspectHeights } from '../research/scale/terrain-audit.mjs'
import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const report = { runtime: process.version, cpu: cpus()[0].model, samples: [] }
for (const [world, n] of [
  ['hills', 1024],
  ['rough', 256],
  ['steps', 256],
]) {
  let seed = 7246
  const samples = Float32Array.from({ length: (n + 1) ** 2 }, (_, i) => {
    const x = i % (n + 1),
      z = Math.floor(i / (n + 1))
    const h = 2 * Math.sin((7 * x) / n) * Math.sin((8 * z) / n)
    if (world === 'steps') return Math.round(h * 5) / 5
    if (world === 'rough')
      return h + (((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296) * 0.5
    return h
  })
  const t0 = performance.now()
  const terrain = createHeightfield(samples)
  const build = performance.now() - t0
  for (const error of [0.01, 0.1, 0.5]) {
    const time = performance.now()
    const g = terrain.geometry(error)
    const elapsed = performance.now() - time
    const verify = inspectHeights(g, samples, 1, true)
    const { bound, vertices, triangles } = g.userData.terrain
    assert.ok(verify.maximum <= bound + 1e-9 && bound <= error)
    const full = 2 * n * n
    const bytes = Object.values(g.attributes).reduce(
      (sum, attr) => sum + attr.array.byteLength,
      g.index.array.byteLength,
    )
    report.samples.push({
      world,
      n,
      full,
      build,
      elapsed,
      source: terrain.bytes,
      bytes,
      vertices,
      triangles,
      error,
      bound,
      ...verify,
    })
    console.log(world, n, error, triangles, 'x' + (full / triangles).toFixed(1), verify.maximum)
    g.dispose()
  }
}
if (args.includes('--out'))
  writeFileSync(args[args.indexOf('--out') + 1], JSON.stringify(report, null, 2) + '\n')
