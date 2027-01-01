import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = name =>
  JSON.parse(readFileSync(new URL('./' + name + '.json', import.meta.url), 'utf8'))
export const quantile = (values, fraction) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1]

export function harbourSamples(backend) {
  const prefix = backend === 'chromium' ? 'harbour' : 'harbour-webkit'
  const files = [prefix, prefix + '-b', prefix + '-c']
  const runs = files.map(read)
  const tests = runs[0].tests.map(first => {
    const set = runs.map(r => {
      assert.equal(r.browser, backend)
      assert.equal(r.backend, runs[0].backend)
      assert.equal(r.version, runs[0].version)
      assert.equal(r.rounds, 21)
      assert.equal(r.tests.length, 8)
      const a = r.tests.find(v => v.name === first.name && v.mode === first.mode)
      for (const k of ['calls', 'triangles']) assert.equal(a[k], first[k])
      assert.equal(a.diff.total, r.width * r.height)
      assert.ok(a.diff.changed / a.diff.total < 0.002)
      assert.equal(a.times.length, r.rounds)
      return a
    })
    const times = set.flatMap(t => t.times)
    function stats(key) {
      const observations = times.map(x => x[key]).filter(Number.isFinite)
      if (!observations.length) return null
      for (const v of observations) assert.ok(v >= 0)
      return {
        median: quantile(observations, 0.5),
        p95: quantile(observations, 0.95),
        count: observations.length,
      }
    }
    return {
      name: first.name,
      mode: first.mode,
      calls: first.calls,
      triangles: first.triangles,
      cpu: stats('cpu'),
      gpu: stats('gpu'),
      sync: stats('sync'),
      individual: set.map(t => t.sync.median),
      pixels: Math.max(...set.map(t => t.diff.changed)),
      peak: Math.max(...set.map(t => t.diff.peak)),
    }
  })
  return { browser: backend, backend: runs[0].backend, tests, files }
}
export function measurements() {
  const raw = [
    'godot',
    'vehicle',
    'graph',
    'occlusion',
    'ecs',
    'beacon',
    'batch',
    'flow',
    'device',
    'splats',
    'lab',
    'maker',
    'menu',
    'nesting',
    'pair',
    'particles',
    'native',
    'mobile',
    'garden',
    'rooms',
    'rooms-load',
    'fbx',
    'fbx-browser',
    'metal',
    'sweeps',
    'rays-browser',
    'mosaic',
    'startup',
    'startup-original',
    'modules',
    'debug',
    'extensions',
    'optics',
    'optics-before',
    'exposure',
    'photo',
    'lens',
    'composer',
    'turns',
    'bindings',
    'spatial',
    'sensors',
    'surface',
    'height',
    'peers-chromium',
    'peers-webkit',
  ]
  return {
    ...Object.fromEntries(raw.map(k => [k, read(k)])),
    vulkan: vulkanSamples(),
    grid: gridSamples(),
    rays: physicsSamples('rays'),
    pile: physicsSamples('pile'),
    stream: streamSamples(),
    picking: repeated('picking'),
    contact: repeated('contact'),
    views: ['chromium', 'webkit'].map(harbourSamples),
  }
}

export function gridSamples() {
  const files = ['godot-grid', 'godot-grid-b', 'godot-grid-c']
  const runs = files.map(read)
  const samples = runs[0].samples.map(initial => {
    const set = runs.map(run => {
      assert.equal(run.godot, runs[0].godot)
      assert.equal(run.cpu, runs[0].cpu)
      assert.equal(run.rounds, 21)
      const trial = run.samples.find(x => x.name === initial.name)
      for (const k of ['n', 'repeats', 'paths', 'reached']) assert.equal(trial[k], initial[k])
      assert.deepEqual(trial.lengths, initial.lengths)
      assert.equal(trial.data.indexed.indexBytes, 20 * trial.n ** 2)
      assert.equal(trial.data.indexed.points, trial.data.Veyra.points)
      assert.equal(trial.data.Godot.points, trial.data.Veyra.points)
      assert.equal(
        trial.data.Godot.points,
        trial.lengths.reduce((sum, n) => sum + n + 1, 0),
      )
      return trial
    })
    const data = {}
    for (const key of ['Godot', 'jump', 'Veyra', 'indexed']) {
      const times = set.flatMap(t => t.data[key].times)
      assert.ok(times.length === 63 && times.every(x => Number.isFinite(x) && x >= 0))
      data[key] = {
        points: initial.data[key].points,
        median: quantile(times, 0.5),
        p95: quantile(times, 0.95),
      }
    }
    const setup = set.flatMap(s => s.data.indexed.build)
    assert.equal(setup.length, 21)
    data.indexed.buildMedian = quantile(setup, 0.5)
    data.indexed.indexBytes = initial.data.indexed.indexBytes
    return { ...initial, data }
  })
  return { samples, files, version: runs[0].godot }
}

// Three complete, alternating, separately warmed runs of the same binary.
// Preserve the original one-run report beside the final series.
export function repeated(key) {
  const pick = key === 'picking'
  assert.ok(pick || key === 'contact')
  const files = ['a', 'b', 'c'].map(s => key + '-' + s)
  const runs = files.map(read)
  const { samples, ...meta } = runs[0]
  for (const r of runs) {
    assert.equal(r.rounds, 21)
    assert.equal(r.cpu, meta.cpu)
    assert.equal(r.runtime, meta.runtime)
    assert.deepEqual(r.packages, meta.packages)
    assert.equal(r.samples.length, samples.length)
  }
  const combined = samples.map((base, index) => {
    const trials = runs.map(r => r.samples[index])
    for (const trial of trials) {
      for (const field of pick ? ['label', 'rays', 'hits'] : ['kind', 'pairs', 'queries'])
        assert.equal(trial[field], base[field])
      if (!pick) {
        const v = trial.verified
        assert.equal(v.arrays, 251)
        assert.equal(v.globals, 40)
        assert.equal(v.baseline, v.projected)
        assert.equal(v.baseline, v.currentHash)
        assert.equal(v.wasmBytes[0], v.wasmBytes[1])
        assert.deepEqual(v, base.verified)
      }
    }
    function pool(selector) {
      const group = trials.map(selector)
      const times = group.flatMap(s => s.times)
      assert.equal(times.length, 63)
      assert.ok(times.every(t => Number.isFinite(t) && t > 0))
      const result = {
        times,
        median: quantile(times, 0.5),
        p95: quantile(times, 0.95),
        individual: group.map(s => quantile(s.times, 0.5)),
      }
      if (pick) {
        const build = group.flatMap(s => s.build)
        for (const s of group) assert.equal(s.indexBytes, group[0].indexBytes)
        result.indexBytes = group[0].indexBytes
        result.buildMedian = build.length ? quantile(build, 0.5) : 0
        result.build = build
      }
      return result
    }
    const result = pick
      ? {
          label: base.label,
          hits: base.hits,
          rays: base.rays,
          data: Object.fromEntries(Object.keys(base.data).map(k => [k, pool(s => s.data[k])])),
        }
      : {
          kind: base.kind,
          pairs: base.pairs,
          queries: base.queries,
          verified: base.verified,
          before: pool(s => s.before),
          after: pool(s => s.after),
        }
    const before = pick ? result.data.Before : result.before,
      after = pick ? result.data.Veyra : result.after
    result.gain = before.median / after.median
    result.gainP05 = quantile(
      before.times.map((v, i) => v / after.times[i]),
      0.05,
    )
    return result
  })
  return { ...meta, samples: combined, rounds: 63, files }
}

export function streamSamples() {
  const files = ['stream', 'stream-b', 'stream-c']
  const runs = files.map(read)
  const samples = runs[0].samples.map(first => {
    const list = runs.map(r => {
      assert.equal(r.rounds, 21)
      assert.equal(r.software, false)
      assert.equal(r.version, runs[0].version)
      const trial = r.samples.find(s => s.rows === first.rows)
      for (const key of ['tick', 'steps', 'repeats']) assert.equal(trial[key], first[key])
      return trial
    })
    const results = {}
    for (const [name, initial] of Object.entries(first.results)) {
      const inputs = list.map(s => s.results[name])
      for (const q of inputs) {
        assert.equal(q.times.length, 21)
        assert.equal(q.upload, initial.upload)
        assert.equal(q.download, initial.download)
        assert.ok(q.maxError <= (name === 'wasm' ? 0.0005 : 0))
        assert.equal(q.compared, 7 * first.rows)
      }
      const times = inputs.flatMap(q => q.times)
      assert.ok(times.length === 63 && times.every(t => Number.isFinite(t) && t > 0))
      results[name] = {
        upload: initial.upload,
        download: initial.download,
        count: times.length,
        median: quantile(times, 0.5),
        p95: quantile(times, 0.95),
        error: Math.max(...inputs.map(q => q.maxError)),
      }
    }
    return { ...first, results }
  })
  return { files, samples }
}

// Each native launch samples the same 21 game ticks. The aggregate
// divides two pooled medians, not the median of the three speedups.
export function vulkanSamples() {
  const study = read('vulkan')
  const parallel = read('vulkan-parallel')
  assert.equal(study.rounds, 21)
  assert.equal(study.runs, 3)
  assert.ok(!study.validation && !study.sanitizer)
  for (const scene of study.scenes) {
    const before = parallel.scenes.find(s => s.id === scene.id)
    assert.equal(before.art, scene.art)
    assert.equal(before.renderer, scene.renderer)
    for (const sample of scene.samples) {
      assert.equal(sample.trials.length, study.runs)
      const trials = sample.trials.map((trial, i) => {
        assert.equal(trial.project, scene.project)
        assert.equal(trial.frames, 32)
        assert.ok(trial.won)
        if (!i) assert.ok(trial.recovered)
        const frames = trial.data.filter(d => d.test === 'measure')
        assert.equal(frames.length, study.rounds)
        assert.equal(new Set(frames.map(f => f.tick)).size, study.rounds)
        for (const f of frames)
          assert.ok(
            f.width === sample.width && f.height === sample.height && f.cpu > 0 && f.gpu > 0,
          )
        if (i)
          assert.deepEqual(
            frames.map(v => [v.tick, v.cpuFrame]),
            sample.trials[0].data.filter(s => s.test === 'measure').map(v => [v.tick, v.cpuFrame]),
          )
        return frames
      })
      for (const field of ['cpu', 'gpu']) {
        const frames = trials.flat().map(t => t[field])
        assert.equal(sample[field].median, quantile(frames, 0.5))
        assert.equal(sample[field].p95, quantile(frames, 0.95))
      }
      assert.equal(sample.ratio, sample.cpu.median / sample.gpu.median)
      sample.individual = trials.map(
        list =>
          quantile(
            list.map(s => s.cpu),
            0.5,
          ) /
          quantile(
            list.map(s => s.gpu),
            0.5,
          ),
      )
      sample.peakAllocation = Math.max(...sample.trials.map(v => v.peakBytes))
      sample.open = quantile(
        sample.trials.map(v => v.startup),
        0.5,
      )
      sample.parallel = before.samples.find(m => m.width === sample.width)?.ratio ?? null
    }
  }
  return study
}

// Collect raw packet means. Timings from a slower process count just as
// much as the faster ones. Surface the three medians to show that spread.
export function physicsSamples(key) {
  const files = ['a', 'b', 'c'].map(s => key + '-' + s)
  const runs = files.map(read),
    first = runs[0]
  const rays = key === 'rays'
  assert.ok(rays || key === 'pile')
  for (const trial of runs) {
    assert.equal(trial.rounds, 21)
    for (const k of ['cpu', 'system', 'runtime', 'width', 'batch', 'rapier', 'accuracy', 'unit'])
      assert.deepEqual(trial[k], first[k])
    assert.equal(trial.samples.length, first.samples.length)
  }
  function pooled(group) {
    const times = group.flatMap(s => s.times)
    assert.equal(times.length, 63)
    assert.ok(times.every(v => Number.isFinite(v) && v > 0))
    for (const s of group) {
      assert.equal(s.times.length, 21)
      assert.equal(s.median, quantile(s.times, 0.5))
      assert.equal(s.p95, quantile(s.times, 0.95))
    }
    return {
      times,
      median: quantile(times, 0.5),
      p95: quantile(times, 0.95),
      individual: group.map(s => s.median),
    }
  }
  const samples = first.samples.map((s, i) => {
    const trials = runs.map(r => r.samples[i])
    for (const a of trials) {
      for (const k of rays
        ? ['count', 'hits', 'peaks', 'bytes']
        : ['count', 'origin', 'end', 'retired', 'contacts', 'pairs'])
        assert.deepEqual(a[k], s[k])
    }
    if (!rays) {
      return {
        ...s,
        base: pooled(trials.map(t => t.base)),
        now: pooled(trials.map(t => t.now)),
        gain: undefined,
      }
    }
    const build = pooled(trials.map(t => t.build))
    const series = Object.fromEntries(
      Object.keys(s.series).map(k => [k, pooled(trials.map(t => t.series[k]))]),
    )
    const diff = series.linear.median - series.indexed.median
    return {
      count: s.count,
      hits: s.hits,
      bytes: s.bytes,
      peaks: s.peaks,
      series,
      build,
      cold: trials.map(t => t.firstBuild),
      breakEven: diff > 0 ? Math.ceil((first.width * build.median) / diff) : null,
    }
  })
  const errors = {}
  if (rays)
    for (const [version, rows] of Object.entries(first.accuracy)) {
      errors[version] = Object.fromEntries(
        ['rays', 'hits', 'missed', 'falseHits', 'inaccurate'].map(k => [
          k,
          rows.reduce((sum, s) => sum + s[k], 0),
        ]),
      )
      errors[version].peakPoint = Math.max(...rows.map(s => s.peakPoint))
      errors[version].peakNormal = Math.max(...rows.map(s => s.peakNormal))
    }
  return {
    files,
    samples,
    errors,
    accuracy: first.accuracy,
    batch: first.batch,
    width: first.width,
    rapier: first.rapier,
  }
}
