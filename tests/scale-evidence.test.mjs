// Integrity of the published evidence is checked independently of the
// current host's timing, browser brands and graphics hardware.
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync as read } from 'node:fs'
import { templates } from '../web/studio/games/project.mjs'
import { sampleScene } from '../packages/engine/templates.mjs'
import { catalog, csv } from '../research/landscape/catalog.mjs'
import { gallery } from '../research/landscape/gallery.mjs'
import { measurements } from '../research/scale/summary.mjs'
const d = measurements()
const url = file => new URL('../' + file, import.meta.url)
const series = a => [...a].sort((a, b) => a - b)
const median = a => series(a)[Math.floor((a.length - 1) / 2)]
test('the survey distinguishes undocumented from absent and exports a row for every cited capability', () => {
  const data = catalog()
  const { items, metrics, checked, references } = data
  assert.ok(items.length >= 100 && metrics.length >= 100)
  assert.ok(new Set(metrics.map(m => m.section)).size >= 12)
  assert.equal(Object.keys(items[0].cells).length, metrics.length)
  assert.ok(checked >= 3200 && references >= 1150)
  assert.ok(data.traced >= 160)
  assert.equal(items.flatMap(e => Object.values(e.cells)).filter(c => c.check).length, data.traced)
  for (const [id, c] of Object.entries(items[0].cells)) if (c.state === '*') assert.ok(c.check, id)
  let omitted = 0,
    known = 0
  for (const [i, item] of items.entries()) {
    for (const m of metrics) {
      const c = item.cells[m.id]
      if (!c) {
        omitted++
        continue
      }
      assert.ok(Object.hasOwn(data.labels, c.state) && c.state !== '?')
      if (i) {
        const source = new URL(c.ref)
        assert.equal(source.protocol, 'https:')
        assert.equal(source.username + source.password, '')
        assert.notEqual(c.state, '*')
      }
      known++
    }
  }
  assert.equal(known, checked)
  assert.equal(known + omitted, items.length * metrics.length)
  assert.ok(omitted > 0)
  for (const detail of [false, true]) {
    const result = csv(data, detail)
    assert.ok(result.startsWith('\ufeff"'))
    assert.equal(result.split('\r\n').length, 2 + (detail ? checked : metrics.length))
    assert.doesNotMatch(result, /\/Users\/|\/private\/tmp\/|(?:^|,)"[=+@]/)
  }
  const unique = new Set()
  for (const { id, target } of gallery) {
    assert.match(target, /^[\w/-]+\.html(#[\w/-]+)?$/)
    assert.ok(!unique.has(id))
    unique.add(id)
    const bytes = read(url('research/landscape/preview/' + id + '.jpg'))
    assert.equal(bytes.readUInt16BE(), 0xffd8)
    assert.ok(bytes.length > 10000)
  }
})
test('reported ratios pool all launches and keep repeats, build time and memory separate', () => {
  for (const [type, list] of [
    ['picking', d.picking],
    ['contact', d.contact],
  ]) {
    assert.equal(list.files.length, 3)
    for (const s of list.samples) {
      const before = type === 'picking' ? s.data.Before : s.before
      const after = type === 'picking' ? s.data.Veyra : s.after
      for (const measure of [before, after]) {
        const v = measure.times
        assert.equal(v.length, 63)
        assert.ok(v.every(x => x > 0 && Number.isFinite(x)))
        assert.equal(measure.median, median(v))
        assert.equal(measure.p95, series(v)[59])
        assert.deepEqual(
          measure.individual,
          [0, 21, 42].map(i => median(v.slice(i, i + 21))),
        )
      }
      assert.equal(s.gain, before.median / after.median)
      assert.equal(s.gainP05, series(before.times.map((v, i) => v / after.times[i]))[3])
      if (type === 'contact') {
        const hashes = s.verified
        assert.equal(hashes.baseline, hashes.projected)
        assert.equal(hashes.currentHash, hashes.baseline)
        assert.equal(hashes.wasmBytes[0], hashes.wasmBytes[1])
      }
    }
  }
  const island = d.picking.samples.find(s => s.label.startsWith('Cala Luma'))
  assert.equal(island.hits, 291)
  assert.equal(island.rays, 64)
  assert.ok(island.data.Veyra.indexBytes > 0 && island.data.Veyra.buildMedian > 0)
  const contacts = d.contact.samples.find(v => v.pairs === 12288 && v.kind === 'mixed')
  assert.equal(contacts.queries, 256)
  assert.ok(d.contact.samples.some(v => v.kind === 'tick'))
})
test('a rendering comparison includes synchronized times, additional triangles and real pixel differences', () => {
  for (const view of d.views) {
    const [a, b] = view.tests
    assert.deepEqual([a.name, b.name, a.calls, b.calls], ['bay', 'bay', 8382, 39])
    assert.equal(a.sync.count, 63)
    assert.equal(b.sync.count, 63)
    assert.ok(b.triangles > a.triangles)
    assert.ok(b.peak <= 1)
    assert.ok(view.tests.some(t => t.pixels > 0) || view.browser === 'webkit')
  }
  const sample = d.particles.find(v => v.large.storage > 0)
  assert.equal(sample.large.downloads, 0)
  assert.equal(sample.large.slice, 48)
  assert.equal(sample.large.initial, sample.large.count * 48)
  for (const s of d.particles) assert.equal(s.ageMismatch, 0)
  for (const s of d.fbx.samples) assert.equal(s.numErrors + s.numWarnings, 0)
})
test('mobile and desktop results describe the same recordings and separate builds from actual launches', () => {
  assert.equal(d.native.results.length, 6)
  assert.equal(d.mobile.devices.length, 3)
  for (const { id, ticks, verified, binaries } of d.native.results) {
    assert.equal(Object.keys(binaries).length, 5)
    assert.equal(verified.length, 4)
    assert.ok(
      verified.every(
        v =>
          v.target !== 'win32-arm64' && v.final === verified[0].final && v.png === verified[0].png,
      ),
    )
    const { native, web } = d.mobile.results.find(m => m.id === id).android
    for (const a of [native, web]) {
      assert.equal(a.signatures, 'apksig-v2-v3')
      assert.equal(a.startup, null)
      assert.match(a.sha256, /^[0-9a-f]{64}$/)
    }
    assert.equal(native.libraries.length, 2)
    assert.equal(native.activity.layouts, 3)
    assert.equal(native.activity.game.tick, ticks)
    // Five Sparks accepts direct taps and has no dedicated touch buttons.
    const buttonCount = Object.hasOwn(templates, id)
      ? templates[id].create().actions.filter(a => a.touch !== 'none').length
      : sampleScene(id).mode === '2d'
        ? 3
        : 5
    for (const device of d.mobile.devices) {
      const sim = device.native.find(x => x.name === id)
      assert.ok(sim.match && sim.viewport.separated)
      assert.equal(sim.tick, ticks)
      assert.equal(sim.frame, native.activity.game.frame)
      const browser = device.web.find(x => x.name === id)
      assert.ok(browser.wasm && browser.width > 0 && browser.height > 0 && !browser.error)
      assert.equal(browser.touch, buttonCount)
    }
  }
  assert.ok(d.mobile.resize.after > d.mobile.resize.before)
})
test('two input devices, alternate views, live editing, and authored levels retain their results', () => {
  const win = JSON.parse(read(url('examples/dispatch/replays/delivery.json')))
  for (const entry of [d.turns, d.bindings, d.composer, d.spatial])
    assert.deepEqual([...new Set(entry.map(v => v.browser))].sort(), ['chromium', 'webkit'])
  for (const run of d.turns) {
    assert.equal(run.hash, win.hash)
    assert.equal(run.tick, win.tick)
    assert.notEqual(run.branch, win.hash)
    assert.equal(run.moves, win.state.moves)
    assert.ok(run.keyboardOnly && run.restored && run.fallback && run.violations.every(n => !n))
  }
  for (const run of d.bindings) assert.equal(run.victory, win.tick)
  for (const run of d.composer) {
    assert.deepEqual(run.frames, [0, 96, 552, 606, 660])
    assert.equal(run.score, 300)
    assert.ok(run.replayed)
  }
  for (const s of d.spatial) {
    assert.ok(s.staticPeak <= 2.1 && s.hrtf[1] > s.hrtf[0])
    assert.deepEqual(s.segments.slice(0, 3), [
      [0, 1],
      [1, 0],
      [0.25, 0],
    ])
  }
  const clients = d.rooms.runs.filter(r => !r.offline)
  assert.equal(clients.length, 2)
  assert.equal(clients[0].hash, clients[1].hash)
  assert.equal(
    d.rooms.server.accepted,
    clients.reduce((v, s) => v + s.ticks, 0),
  )
  assert.ok(d.pair.result.every(r => r.identical && r.blockedUndo && r.merge))
})

import { createHash } from 'node:crypto'

test('Vulkan claims use matches against actual captures, fresh processes and identical C exports', () => {
  const sha = path =>
    createHash('sha256')
      .update(read(url(path)))
      .digest('hex')
  const study = d.vulkan
  assert.equal(study.probe, sha('tools/vulkan/probe.c'))
  assert.deepEqual(
    study.scenes.map(s => s.id),
    ['orchard', 'midnight', 'crossing', 'art'],
  )
  for (const name of ['validation', 'swift']) {
    const other = JSON.parse(read(url('research/scale/vulkan-' + name + '.json')))
    assert.ok(other.sanitizer && other.validation)
    assert.equal(study.probe, other.probe)
    for (const [i, scene] of study.scenes.entries()) {
      const prior = other.scenes[i]
      for (const key of ['id', 'project', 'art', 'renderer', 'shaders', 'source'])
        assert.equal(prior[key], scene[key])
      const launch = prior.samples[0].trials[0]
      assert.ok(launch.won && launch.recovered)
      for (const warning of launch.warnings)
        assert.equal(warning, 'WARNING-CreateDevice-extension-not-found')
      if (name === 'swift') assert.equal(launch.warnings.length, 0)
    }
  }
  for (const s of study.scenes) {
    assert.deepEqual(
      s.samples.map(g => [g.width, g.height]),
      [
        [960, 540],
        [1920, 1080],
        [3840, 2160],
      ],
    )
    assert.equal(s.renderer, sha('packages/studio/ports/vulkan/veyra_vk.c'))
    assert.equal(s.shaders, sha('packages/studio/ports/vulkan/shaders.h'))
    const printed = s.samples[0]
    for (const frame of ['start', 'end'])
      for (const engine of ['cpu', 'gpu']) {
        const label = frame + '-' + engine
        assert.equal(
          printed.shots[label],
          sha('research/scale/vulkan/' + s.id + '-' + label + '.png'),
        )
      }
    for (const series of s.samples) {
      assert.ok(series.maxError < 0.35 && series.maxOff < 0.012)
      assert.ok(series.peakAllocation < 192 * 1024 * 1024)
      const frames = series.trials.flatMap(t => t.data)
      assert.equal(series.peak, Math.max(...frames.map(f => f.peak)))
      assert.equal(series.maxOff, Math.max(...frames.map(f => f.above / (f.width * f.height))))
      assert.equal(frames.filter(f => f.test === 'measure').length, 63)
      assert.equal(series.parallel === null, series.width === 3840)
    }
  }
  const after = study.lifetime.rounds.map(r => r.after)
  assert.equal(after.length, 12)
  assert.ok(Math.max(...after) - Math.min(...after) < 1024 * 1024)
  assert.equal(d.metal.counts.verifiedTapes, 4)
  assert.equal(d.metal.captures.length, 12)
})

test('rigid-body packets, three replay traces and active step timings keep accuracy and build cost visible', () => {
  const { rays, pile } = d
  const { baseline, current } = rays.errors
  assert.equal(current.rays, 3084)
  assert.equal(current.hits, 780)
  assert.equal(current.falseHits + current.missed + current.inaccurate, 0)
  assert.equal(baseline.rays, current.rays)
  assert.equal(baseline.falseHits, 1156)
  assert.equal(baseline.inaccurate, 566)
  assert.equal(rays.width, 512)
  for (const row of rays.samples) {
    assert.equal(row.hits, 384)
    assert.equal(row.build.times.length, 63)
    assert.equal(row.cold.length, 3)
    for (const [name, record] of Object.entries(row.series)) {
      assert.equal(record.times.length, 63)
      assert.equal(record.median, median(record.times))
      if (name === 'base' || name === 'rapier') assert.ok(row.peaks[name] < 0.001)
      else assert.equal(row.peaks[name], 0)
    }
  }
  const traces = d['rays-browser']
  assert.deepEqual(
    traces.map(t => t.browser),
    ['node', 'chromium', 'webkit'],
  )
  for (const t of traces) {
    assert.equal(t.queries, 24672)
    assert.ok(t.hits > t.parts && t.parts > 0)
    assert.equal(t.hash, traces[0].hash)
    assert.equal(t.state, traces[0].state)
    assert.equal(t.accuracy, current.rays)
  }
  assert.deepEqual(
    pile.samples.map(s => s.count),
    [200, 1000, 4000],
  )
  for (const row of pile.samples) {
    assert.equal(row.retired.length, pile.batch)
    assert.equal(row.base.times.length, 63)
    assert.equal(row.now.times.length, 63)
    assert.equal(row.end[0] === row.end[1], row.retired.at(-1).length === 0)
  }
})

test('startup uses complete interactive renderers with all pixels and a fresh twenty-one-run series', () => {
  for (const run of [d.startup, d['startup-original']]) {
    assert.equal(run.rounds, 21)
    assert.deepEqual(
      run.samples.map(s => s.name),
      ['before', 'veyra', 'three', 'playcanvas', 'babylon'],
    )
    for (const file of run.samples) {
      assert.ok(file.bytes > file.gzip && file.gzip > 0)
      assert.deepEqual(
        file.measurements.map(m => m.browser),
        ['chromium', 'webkit'],
      )
      for (const m of file.measurements) {
        assert.deepEqual(m.test, { frames: 42, actions: 35 })
        for (const t of [m.ready, m.graphics]) {
          assert.equal(t.times.length, 21)
          assert.equal(t.median, median(t.times))
          assert.equal(t.p95, series(t.times)[19])
        }
      }
    }
  }
  for (const [i, file] of d.startup.samples.entries()) {
    if (file.name !== 'veyra') assert.equal(file.bytes, d['startup-original'].samples[i].bytes)
  }
  for (const data of d.mosaic) {
    assert.ok(data.keyboard && data.swipe && data.flat)
    assert.ok(data.viewports.length >= 15 && data.viewports.every(v => !v.bad.length))
    assert.deepEqual(data.audits, [0, 0])
  }
})

test('every packaged module has a bidirectional LZ4 cross-check and measured records for all codecs', () => {
  const data = d.modules
  assert.ok(data.compared && data.lib)
  assert.equal(data.totals.checked, data.totals.modules)
  assert.equal(
    data.samples.reduce((sum, s) => sum + s.original, 0),
    data.totals.oldSize,
  )
  assert.equal(
    data.samples.reduce((sum, s) => sum + s.current, 0),
    data.totals.newSize,
  )
  const rows = data.samples.flatMap(s => s.rows)
  assert.equal(rows.length, data.totals.checked)
  for (const item of rows) {
    for (const path of ['previous', 'raw', 'packed', 'deflate']) {
      const v = item.records[path]
      assert.equal(v.times.length, 21)
      assert.equal(v.median, median(v.times))
      assert.equal(v.p95, series(v.times)[19])
    }
  }
})

test('both Studio interfaces stop at the expected transition and undo only the approved changes', () => {
  for (const browser of ['chromium', 'webkit'])
    for (const width of [320, 1440])
      for (const name of ['orchard', 'sparks']) {
        const key = r => r.browser === browser && r.width === width && r.name === name
        const debug = d.debug.find(key),
          tools = d.extensions.find(key)
        assert.equal(debug.mark, name === 'orchard' ? 45 : 37)
        assert.equal(debug.restored, name === 'orchard' ? 366 : 145)
        assert.equal(debug.continued, debug.restored)
        assert.equal(tools.failed, 2)
        assert.ok(tools.undo && tools.roundtrip)
        assert.equal(
          tools.count,
          name === 'orchard' ? '17 objects · 21 coordinates' : '4 objects · 4 coordinates',
        )
      }
})

import { assertOptics } from './optics-results.mjs'
test('the recorded lens scenes preserve focus, clip mirror geometry and leave no trail on static neighbours', () => {
  assert.deepEqual(
    d.optics.map(r => r.browser),
    ['chromium', 'webkit'],
  )
  for (const r of d.optics) {
    assertOptics(r)
    const prior = d['optics-before'].find(t => t.browser === r.browser)
    assert.equal(prior.version, r.version)
    assert.equal(prior.mesh.trail, 0)
    assert.ok(prior.focus.halo.every(x => x.changed > 1000))
  }
})

test('photo mode captures both PNGs and validates the shutter, sample fit and image at zero blur', () => {
  assert.deepEqual(
    d.photo.map(r => r.browser),
    ['chromium', 'webkit'],
  )
  for (const row of d.photo) {
    assert.ok(row.originalPNG && row.developedPNG && row.cancel)
    assert.deepEqual(row.issues, [[], []])
    assert.equal(row.first.total, row.size[0] * row.size[1])
    assert.ok(row.first.changed > 0 && row.second.changed > 0)
    assert.equal(row.zero.delta, 0)
    assert.ok(row.sizes.some(([w]) => w === 320))
  }
  for (const row of d.exposure) {
    assert.equal(row.lens.repeat, 0)
    assert.ok(row.motion.cancelled && row.motion.restored === 0)
    assert.ok(row.lens.center[0] < 4 && row.lens.center[1] > 70)
  }
  assert.equal(d.lens.results.length, 8)
  for (const { original, alternate, fitted } of d.lens.results) {
    assert.ok(fitted.all.max < Math.min(original.all.max, alternate.all.max))
    assert.ok(fitted.edge.p95 < original.edge.p95)
  }
})
