// The same packed 32-bit positions and endpoints go to two public,
// two-sided segment queries. Each returns at most the first intersection.
import { writeFileSync, readFileSync, copyFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { createTriangleSurface } from '@veyra-lang/engine/physics3'
const args = process.argv.slice(2)
const opt = (key, d) => (args.includes(key) ? args[args.indexOf(key) + 1] : d)
const binary = opt('--godot', resolve('.tmp/scale/godot/Godot.app/Contents/MacOS/Godot'))
const rounds = +opt('--rounds', 21),
  repeats = +opt('--repeats', 32)
assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 100)
assert.ok(Number.isInteger(repeats) && repeats >= 1 && repeats <= 256)
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/godot-'))
const file = name => join(dir, name)
const quantile = (a, p) => [...a].sort((a, b) => a - b)[Math.ceil(p * a.length) - 1]
const trials = []
function height(x, z) {
  return 0.27 * Math.sin(x * 2) * Math.cos(z * 1.8) + 0.4 * Math.cos(x * 0.7 + z)
}
function grid(n) {
  const p = new Float32Array(n * n * 18)
  let k = 0
  function corner(i, j) {
    const x = 20 * (i / n - 0.5),
      z = 20 * (j / n - 0.5)
    p[k++] = x
    p[k++] = height(x, z)
    p[k++] = z
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      corner(i, j)
      corner(i, j + 1)
      corner(i + 1, j)
      corner(i + 1, j)
      corner(i, j + 1)
      corner(i + 1, j + 1)
    }
  return p
}
function add(name, vertices, extent) {
  let seed = 39
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const points = new Float32Array(256 * 6)
  const rays = []
  for (let i = 0; i < 256; i++) {
    const x = (random() - 0.5) * extent,
      z = (random() - 0.5) * extent
    points.set([x, 9, z, x + 4 * random() - 2, i % 5 ? -5 : 3, z + 4 * random() - 2], i * 6)
    const a = Array.from(points.subarray(i * 6, i * 6 + 3))
    const d = Array.from(points.subarray(i * 6 + 3, i * 6 + 6), (v, k) => v - a[k])
    rays.push([a, d])
  }
  writeFileSync(file(name + '.bin'), vertices)
  writeFileSync(file(name + '-rays.bin'), points)
  trials.push({ name, vertices, rays })
}
for (const n of [4, 32, 128, 256]) add('terrain-' + n, grid(n), 15)
writeFileSync(
  file('project.godot'),
  'config_version=5\n[application]\nconfig/name="Veyra offline query comparison"\n',
)
copyFileSync('research/scale/godot.gd', file('run.gd'))
writeFileSync(
  file('parameters.json'),
  JSON.stringify({ names: trials.map(t => t.name), rounds, repeats }),
)
const opts = [
  '--headless',
  '--quiet',
  '--log-file',
  file('godot.log'),
  '--path',
  dir,
  '--script',
  'res://run.gd',
]
execFileSync(binary, opts, { cwd: dir, stdio: 'inherit', timeout: 120000 })
const peer = JSON.parse(readFileSync(file('results.json'), 'utf8'))
const report = {
  runtime: process.version,
  cpu: cpus()[0].model,
  system: [process.platform, process.arch],
  rounds,
  repeats,
  godot: peer.version,
  unit: 'ms per nearest segment hit or miss',
  samples: [],
}
function summarize(row) {
  const { times, build } = row
  assert.equal(times.length, rounds)
  assert.equal(build.length, 7)
  return {
    build,
    times,
    median: quantile(times, 0.5),
    p95: quantile(times, 0.95),
    buildMedian: quantile(build, 0.5),
  }
}
for (const { name, vertices, rays } of trials) {
  let surface
  const godot = peer.results[name],
    build = [],
    times = []
  for (let i = 0; i < 8; i++) {
    const t = performance.now()
    surface = createTriangleSurface({ positions: vertices })
    const dt = performance.now() - t
    if (i) build.push(dt)
  }
  let hits = 0,
    different = 0,
    faces = 0,
    peak = 0,
    angle = 0
  assert.equal(godot.answers.length, rays.length)
  for (let i = 0; i < rays.length; i++) {
    const a = surface.ray(...rays[i]),
      b = godot.answers[i]
    if (!a !== !b) {
      different++
      continue
    }
    if (!a) continue
    hits++
    if (a.face !== b[0]) faces++
    peak = Math.max(peak, Math.hypot(...a.point.map((v, k) => v - b[k + 1])))
    angle = Math.max(
      angle,
      Math.acos(
        Math.min(
          1,
          Math.abs(a.normal.reduce((s, v, k) => s + v * b[k + 4], 0)) / Math.hypot(...b.slice(4)),
        ),
      ),
    )
  }
  const run = () => {
    const t = performance.now()
    let n = 0
    for (let j = 0; j < repeats; j++)
      for (const [origin, delta] of rays) if (surface.ray(origin, delta)) n++
    const dt = performance.now() - t
    assert.equal(n, hits * repeats)
    return dt / (repeats * rays.length)
  }
  for (let i = 0; i < 4; i++) run()
  for (let i = 0; i < rounds; i++) times.push(run())
  const data = { Veyra: summarize({ times, build }), Godot: summarize(godot) }
  const result = {
    name,
    triangles: vertices.length / 9,
    rays: rays.length,
    hits,
    different,
    faces,
    peak,
    angle,
    data,
  }
  console.log(
    name,
    hits,
    different,
    faces,
    peak,
    angle,
    ...Object.values(data).map(x => [x.median, x.buildMedian]),
  )
  assert.equal(different, 0)
  assert.ok(peak < 0.001 && angle < 0.01)
  report.samples.push(result)
}
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
