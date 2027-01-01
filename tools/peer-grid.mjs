// AStarGrid2D and the Veyra grid both search uniform four-neighbour grids.
// Check every returned route against an independent breadth first search.
import { writeFileSync, readFileSync, copyFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { bindRoutes, routesSource } from '@veyra-lang/engine/routes'
import { bindNav, navSource } from '@veyra-lang/engine/nav'
const args = process.argv.slice(2)
const opt = (key, d) => (args.includes(key) ? args[args.indexOf(key) + 1] : d)
const binary = opt('--godot', resolve('.tmp/scale/godot/Godot.app/Contents/MacOS/Godot'))
const rounds = +opt('--rounds', 21)
assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 100)
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/astar-'))
const file = name => join(dir, name)
const q = (a, p) => [...a].sort((a, b) => a - b)[Math.ceil(p * a.length) - 1]
function build(n, density, count, repeats) {
  let seed = 117
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const rows = Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => {
      if (density === -2) return x === n / 2 ? '#' : '.'
      if (density < 0) return x % 8 === 4 && y !== (x & 8 ? 1 : n - 2) ? '#' : '.'
      return rnd() < density ? '#' : '.'
    }).join(''),
  )
  const valid = rows.join('')
  const cell = x => {
    for (;;) {
      const i = Math.floor(rnd() * n) * n + x + Math.floor(rnd() * (n / 4))
      if (valid[i] === '.') return i
    }
  }
  const pairs = Array.from({ length: count }, () => [cell(0), cell((n * 3) / 4)])
  const name = (density === -2 ? 'split' : density < 0 ? 'maze' : density ? 'random' : 'open') + n
  const trial = { name, n, rows, pairs, repeats }
  writeFileSync(file(name + '.json'), JSON.stringify(trial))
  return trial
}
function bfs(n, map, from, to) {
  const d = new Int32Array(n * n).fill(-1),
    list = new Int32Array(n * n)
  d[from] = 0
  list[0] = from
  let end = 1
  for (let k = 0; k < end; k++) {
    const at = list[k]
    if (at === to) return d[at]
    for (const j of [at + 1, at - 1, at + n, at - n]) {
      if (
        j < 0 ||
        j >= map.length ||
        Math.abs((at % n) - (j % n)) > 1 ||
        map[j] !== '.' ||
        d[j] >= 0
      )
        continue
      list[end++] = j
      d[j] = d[at] + 1
    }
  }
  return -1
}
function check(n, map, [from, to], route, optimum) {
  if (!route?.length) {
    assert.equal(optimum, -1)
    return
  }
  assert.equal(route[0], from)
  assert.equal(route.at(-1), to)
  let steps = 0
  for (let j = 1; j < route.length; j++) {
    const a = route[j - 1],
      b = route[j]
    assert.ok(a !== b && (a % n === b % n || Math.floor(a / n) === Math.floor(b / n)))
    const dx = Math.sign(b - a) * (a % n === b % n ? n : 1)
    for (let now = a; now !== b; now += dx) {
      assert.equal(map[now], '.')
      steps++
    }
  }
  assert.equal(steps, optimum, 'shortest path')
}
const trials = [
  build(64, 0, 48, 64),
  build(64, 0.22, 48, 6),
  build(128, 0.22, 32, 3),
  build(256, 0.22, 16, 1),
  build(128, -1, 8, 12),
  build(64, -2, 12, 4),
]
writeFileSync(
  file('project.godot'),
  'config_version=5\n[application]\nconfig/name="Veyra offline query comparison"\n',
)
copyFileSync('research/scale/godot-grid.gd', file('run.gd'))
writeFileSync(file('parameters.json'), JSON.stringify({ names: trials.map(t => t.name), rounds }))
execFileSync(
  binary,
  [
    '--headless',
    '--quiet',
    '--log-file',
    file('godot.log'),
    '--path',
    dir,
    '--script',
    'res://run.gd',
  ],
  { cwd: dir, stdio: 'inherit', timeout: 180000 },
)
const peer = JSON.parse(readFileSync(file('results.json'), 'utf8'))
const report = {
  runtime: process.version,
  cpu: cpus()[0].model,
  rounds,
  godot: peer.version,
  unit: 'ms per route',
  samples: [],
}
for (const { name, n, rows, pairs, repeats } of trials) {
  const nav = bindNav(
    load(navSource('', { cells: n * n, fields: 1, points: 1024 }), {
      maxBytes: 32 << 20,
      simd: false,
    }),
  )
  nav.draw(rows, { diagonal: 'never', reach: 0, smooth: false })
  const fast = bindRoutes(
    load(routesSource('', { cells: n * n, fields: 1, points: 1024 }), {
      maxBytes: 32 << 20,
      simd: false,
    }),
  )
  fast.draw(rows, { diagonal: 'never', reach: 0, smooth: false })
  assert.equal(fast.prepareRoutes(), true)
  const build = []
  for (let trial = 0; trial < 7; trial++) {
    const t = performance.now()
    const ok = fast.prepareRoutes()
    build.push(performance.now() - t)
    assert.equal(ok, true)
  }
  const map = rows.join('')
  const lengths = pairs.map(([a, b]) => bfs(n, map, a, b))
  const variants = peer.results[name]
  const data = {}
  let expected = 0
  const stats = times => ({ times, median: q(times, 0.5), p95: q(times, 0.95) })
  for (const [k, { paths, times }] of Object.entries({
    ...variants,
    Veyra: { paths: pairs.map(([a, b]) => nav.cellPath(a, b)) },
    indexed: { paths: pairs.map(([a, b]) => fast.cellPath(a, b)) },
  })) {
    assert.equal(paths.length, pairs.length)
    for (let j = 0; j < pairs.length; j++) check(n, map, pairs[j], paths[j], lengths[j])
    const points = paths.reduce((s, x) => s + (x?.length ?? 0), 0)
    if (k === 'Veyra') expected = points * repeats
    data[k] = { points, ...(times ? stats(times) : {}) }
  }
  const measure = machine => {
    let count = 0
    const before = performance.now()
    for (let k = 0; k < repeats; k++)
      for (const [a, b] of pairs) count += machine.cellPath(a, b)?.length ?? 0
    const ms = performance.now() - before
    assert.equal(count, expected)
    return ms / (pairs.length * repeats)
  }
  const series = [[], []],
    implementations = [nav, fast]
  for (let i = -4; i < rounds; i++)
    for (let j = 0; j < 2; j++) {
      const k = (i + j) & 1
      const ms = measure(implementations[k])
      if (i >= 0) series[k].push(ms)
    }
  Object.assign(data.Veyra, stats(series[0]))
  Object.assign(data.indexed, stats(series[1]), {
    build,
    buildMedian: q(build, 0.5),
    indexBytes: fast.routeBytes,
  })
  assert.equal(data.Veyra.points, data.Godot.points)
  assert.equal(data.Veyra.points, data.indexed.points)
  report.samples.push({
    name,
    n,
    repeats,
    paths: pairs.length,
    reached: lengths.filter(x => x >= 0).length,
    lengths,
    data,
  })
  console.log(
    name,
    Object.fromEntries(Object.entries(data).map(([k, r]) => [k, [r.points, r.median]])),
  )
}
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
