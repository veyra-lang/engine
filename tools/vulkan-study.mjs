// Compile fresh, portable C11 game exports. Hardware, API validation and
// software Vulkan are intentionally separate experiments.
import './ports-source.mjs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { cpus } from 'node:os'
import { resolve, join } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync as read, writeFileSync as write } from 'node:fs'
import { createHash } from 'node:crypto'
import { sampleScene } from '../packages/engine/templates.mjs'
import { Stage } from '../packages/engine/runtime.mjs'
import { node, expandInputs } from '../packages/engine/scene.mjs'
import { importAsset } from '../packages/engine/assets/index.mjs'
import { courses } from '../web/studio/courses.mjs'
import { boat, sprite, png } from './studio-assets-fixtures.mjs'
const { exportGame, checkExport } = await import('../packages/studio/ports/index.mjs')
const { values: opts } = parseArgs({
  options: {
    out: { type: 'string' },
    cc: { type: 'string', default: 'cc' },
    rounds: { type: 'string', default: '21' },
    runs: { type: 'string', default: '3' },
    include: { type: 'string' },
    library: { type: 'string' },
    molten: { type: 'boolean' },
    lifetime: { type: 'boolean' },
    sanitizer: { type: 'boolean' },
    sysroot: { type: 'string' },
    validation: { type: 'boolean' },
    smoke: { type: 'boolean' },
    only: { type: 'string' },
    'hd-only': { type: 'boolean' },
    'uhd-only': { type: 'boolean' },
  },
})
const rounds = +opts.rounds,
  runs = +opts.runs
assert.ok(
  Number.isInteger(runs) &&
    runs > 0 &&
    runs <= 5 &&
    Number.isInteger(rounds) &&
    rounds >= 3 &&
    rounds <= 49,
)
assert.ok(!opts.molten || !opts.validation, 'Use the Vulkan loader for validation.')
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/vk-study-'))
console.log(dir)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const stats = (items, key) => {
  const sorted = items.map(a => a[key]).sort((a, b) => a - b)
  return {
    median: sorted[Math.ceil(sorted.length / 2) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  }
}
function run(command, args, cwd, tag) {
  const r = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 64 << 20,
  })
  if (r.error) throw r.error
  write(join(dir, tag + '.log'), r.stderr + '\n' + r.stdout)
  if (r.status !== 0) {
    console.error(r.stderr.split('\n').slice(-12).join('\n').slice(0, 1250))
    throw Error('Failed ' + tag + ' (' + (r.status ?? r.signal) + ')')
  }
  const data = r.stdout + '\n' + r.stderr
  if (/Validation Error|SYNC-HAZARD|VUID-|AddressSanitizer:|runtime error:/i.test(data)) {
    const line = data
      .split('\n')
      .find(s => /Validation Error|SYNC-HAZARD|VUID-|AddressSanitizer:|runtime error:/i.test(s))
    throw Error(tag + ' ' + line.slice(0, 220))
  }
  return { stdout: r.stdout, log: data }
}
function scene(name) {
  const id = name === 'art' ? 'empty' : name
  const level = sampleScene(id)
  if (name === 'art') {
    level.shot = { mode: 'fixed', x: 0, y: 1, z: 0, pitch: 18, yaw: 6, zoom: 1.55 }
    level.appearance = { backdrop: 'plain' }
    const image = boat(doc => {
      doc.materials[1].alphaMode = 'MASK'
      doc.materials[1].alphaCutoff = 0.52
      doc.materials[2].alphaMode = 'BLEND'
      doc.materials[2].pbrMetallicRoughness.baseColorFactor[3] = 0.58
    })
    level.assets = [importAsset(image, { id: 'boat' }), importAsset(sprite(), { id: 'badge' })]
    level.nodes.push(
      node('group', { id: 'display', transform: { rotationZ: 12, scaleX: 1.2, scaleY: 0.9 } }),
      node('decor', {
        id: 'ship',
        parent: 'display',
        transform: { rotationZ: 9 },
        asset: 'boat',
        x: 0.4,
        z: -1,
        y: 1,
        width: 3.5,
        height: 2.3,
        depth: 2.1,
        rotationY: 32,
      }),
      node('decor', {
        id: 'badge1',
        parent: 'display',
        asset: 'badge',
        x: -2,
        z: 0,
        y: 1,
        width: 1.55,
        height: 1.55,
        depth: 0.1,
      }),
    )
  }
  const sim = new Stage(level)
  try {
    for (const word of expandInputs(courses[id])) if (!sim.step(word)) break
    assert.ok(sim.won)
    return sim.replay()
  } finally {
    sim.dispose()
  }
}
const cc = [
  '-std=c11',
  '-ffp-contract=off',
  '-fno-math-errno',
  ...(opts.sysroot ? ['-isysroot', resolve(opts.sysroot)] : []),
  '-I.',
  '-Ivulkan',
  ...(opts.sanitizer
    ? [
        '-O1',
        '-g',
        '-fno-omit-frame-pointer',
        '-fsanitize=address,undefined',
        '-fno-sanitize-recover=all',
      ]
    : ['-O2']),
  ...(opts.include ? ['-I' + resolve(opts.include)] : []),
  'game.c',
  'board.c',
  'veyra_port.c',
  'vulkan/veyra_vk.c',
]
const libs = [
  ...(opts.library ? ['-L' + resolve(opts.library), '-Wl,-rpath,' + resolve(opts.library)] : []),
  opts.molten ? '-lMoltenVK' : '-lvulkan',
  '-lm',
]
const program = resolve('tools/vulkan/probe.c')
const result = {
  compiler: run(opts.cc, ['--version'], dir, 'compiler').stdout.split('\n')[0],
  cpu: cpus()[0].model,
  system: [process.platform, process.arch],
  rounds,
  runs,
  validation: !!opts.validation,
  sanitizer: !!opts.sanitizer,
  link: opts.molten ? 'MoltenVK' : 'Vulkan',
  probe: digest(read(program)),
  scenes: [],
}
function shot(cwd, label, w, h) {
  const file = join(cwd, label + '.rgba'),
    data = read(file)
  assert.equal(data.length, w * h * 4)
  const rows = Buffer.alloc(h * (w * 4 + 1))
  for (let y = 0; y < h; y++) data.copy(rows, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  const image = png(w, h, rows)
  write(join(cwd, label + '.png'), image)
  return digest(image)
}
const keys = ['orchard', 'midnight', 'crossing', 'art'].filter(id => !opts.only || opts.only === id)
assert.ok(keys.length)
for (const id of keys) {
  const tape = scene(id)
  const root = join(dir, id)
  const source = exportGame(tape, { target: 'abi', out: root })
  assert.ok(checkExport(root).verified)
  const abi = join(root, 'abi')
  const build = (file, output, flags = []) =>
    run(
      opts.cc,
      [...cc, file, ...libs, ...flags, '-o', join(dir, id + '-' + output)],
      abi,
      id + '-build-' + output,
    )
  build(program, 'probe')
  const record = {
    id,
    ticks: tape.state.tick,
    project: source.projectSHA256,
    renderer: digest(read(join(abi, 'vulkan/veyra_vk.c'))),
    shaders: digest(read(join(abi, 'vulkan/shaders.h'))),
    source: digest(read(join(abi, 'game.c'))),
    art: digest(read(join(abi, 'art.bin'))),
    samples: [],
  }
  result.scenes.push(record)
  const sizes = opts['uhd-only']
    ? [[3840, 2160]]
    : opts['hd-only']
      ? [[1920, 1080]]
      : opts.smoke
        ? [[960, 540]]
        : [
            [960, 540],
            [1920, 1080],
            [3840, 2160],
          ]
  for (const [width, height] of sizes) {
    const trials = []
    const group = join(dir, id + '-' + width)
    mkdirSync(group)
    const shots = {}
    for (let n = 0; n < runs; n++) {
      const { stdout, log } = run(
        join(dir, id + '-probe'),
        [rounds, width, height, n].map(String),
        abi,
        id + '-' + width + '-' + n,
      )
      const data = stdout
        .split('\n')
        .filter(s => s.startsWith('{'))
        .map(s => JSON.parse(s))
      const first = data.shift(),
        last = data.pop()
      assert.equal(first.project, record.project)
      assert.equal(last.won, true)
      assert.equal(last.recovered, n === 0)
      assert.equal(last.frames, rounds + 11)
      const device = log.match(/Veyra Vulkan device: ([^\n]+)/)?.[1]
      const warnings = [
        ...new Set(Array.from(log.matchAll(/Validation Warning: \[ ([^\]]+) \]/g), m => m[1])),
      ]
      if (opts.validation) {
        assert.ok(log.includes('Insert instance layer "VK_LAYER_KHRONOS_validation"'))
        assert.ok(log.includes('Inserted device layer "VK_LAYER_KHRONOS_validation"'))
        for (const w of warnings) {
          assert.equal(w, 'WARNING-CreateDevice-extension-not-found')
          assert.match(log, /VK_KHR_portability_subset is not a known extension string/)
        }
      }
      assert.ok(device)
      const timed = data.filter(a => a.test === 'measure')
      assert.equal(timed.length, rounds)
      assert.equal(new Set(timed.map(a => a.tick)).size, rounds)
      assert.equal(data[0].tick, 0)
      assert.equal(data.at(-1).tick, record.ticks)
      const end = data.find(a => a.test === 'end'),
        restored = data.at(-1)
      for (const key of ['changed', 'above', 'peak', 'cpuFrame', 'mae', 'width', 'height'])
        assert.equal(end[key], restored[key])
      for (const [i, row] of data.entries()) {
        if (row.mae >= 0.35 || row.above / (row.width * row.height) > 0.012)
          throw Error('High image error in ' + id + ' ' + JSON.stringify(row))
        assert.ok(row.calls === 3 || row.calls === 4)
        if (id === 'art') assert.equal(row.calls, 4)
        if (n) assert.equal(row.cpuFrame, trials[0].data[i].cpuFrame)
        if (n === 0 && !['measure', 'restored'].includes(row.test)) {
          for (const backend of ['cpu', 'gpu']) {
            const label = row.test + '-' + backend
            write(join(group, label + '.rgba'), read(join(abi, label + '.rgba')))
            shots[label] = shot(group, label, row.width, row.height)
          }
        }
      }
      trials.push({ ...first, ...last, device, warnings, data })
    }
    const samples = trials.flatMap(t => t.data.filter(a => a.test === 'measure'))
    const statsCPU = stats(samples, 'cpu'),
      statsGPU = stats(samples, 'gpu')
    const all = trials.flatMap(t => t.data)
    const entry = {
      width: all[0].width,
      height: all[0].height,
      cpu: statsCPU,
      gpu: statsGPU,
      ratio: statsCPU.median / statsGPU.median,
      maxError: Math.max(...all.map(t => t.mae)),
      maxOff: Math.max(...all.map(t => t.above / (t.width * t.height))),
      peak: Math.max(...all.map(t => t.peak)),
      shots,
      trials,
    }
    record.samples.push(entry)
    console.log(
      id,
      width,
      trials[0].device,
      statsCPU.median,
      statsGPU.median,
      entry.ratio.toFixed(2),
      entry.maxError,
      entry.maxOff,
    )
  }
  if (id === 'orchard') {
    build('vulkan/sample.c', 'sample')
    const capture = join(dir, 'example.ppm')
    run(join(dir, id + '-sample'), [capture, '19'], abi, 'sample')
    assert.ok(read(capture).length > 500000)
    if (opts.lifetime) {
      build(resolve('tools/vulkan/lifetime.m'), 'life', [
        '-fobjc-arc',
        '-framework',
        'Foundation',
        '-framework',
        'Metal',
      ])
      const { stdout } = run(join(dir, id + '-life'), [], abi, 'lifetime')
      result.lifetime = JSON.parse(stdout)
      assert.equal(result.lifetime.rounds.length, 12)
      const count = result.lifetime.rounds.map(t => t.after)
      assert.ok(Math.max(...count) - Math.min(...count) < 2 ** 20)
      console.log('device allocation after release', Math.min(...count), Math.max(...count))
    }
  }
}
const file = resolve(opts.out ?? join(dir, 'results.json'))
write(file, JSON.stringify(result, null, 2) + '\n')
console.log(file)
