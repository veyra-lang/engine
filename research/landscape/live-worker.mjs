import { moduleBytes } from '../../packages/engine/app/binary.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { bindPhysics3 as original } from 'previous-binding'
import { bindPhysics3 } from '@veyra-lang/engine/physics3'
import { createRayIndex } from '@veyra-lang/engine/rays'
import { fixture, fill, singles, width } from '../scale/ray-scene.mjs'

const clock = () => performance.now()
const trials = 21
function ensure(v) {
  if (!v) throw Error('result mismatch')
}
function world(make, data) {
  const module = new WebAssembly.Module(moduleBytes(data))
  const w = make(instantiate(module))
  w.reset()
  return w
}
function summary(times) {
  const sort = times.slice().sort((x, y) => x - y)
  return {
    median: sort[Math.ceil(times.length * 0.5) - 1],
    p95: sort[Math.ceil(times.length * 0.95) - 1],
    times,
  }
}
function compare(entries, phase) {
  const keys = Object.keys(entries)
  const batches = {}
  const times = {}
  const run = (f, n) => {
    let check = 0
    const start = clock()
    for (let i = 0; i < n; i++) check += f()
    const ms = clock() - start
    ensure(Number.isFinite(check))
    return ms
  }
  for (const k of keys) {
    const f = entries[k]
    for (let j = 0; j < 3; j++) f()
    let n = 1
    while (run(f, n) < 9 && n < 8192) n *= 2
    batches[k] = n
    times[k] = []
  }
  for (let round = 0; round < trials; round++) {
    for (let j = 0; j < keys.length; j++) {
      const name = keys[(j + round) % keys.length],
        n = batches[name]
      const dt = run(entries[name], n)
      ensure(dt > 0)
      times[name].push(dt / n)
    }
    self.postMessage({ phase, done: round + 1, total: trials })
  }
  return Object.fromEntries(keys.map(k => [k, { ...summary(times[k]), repeats: batches[k] }]))
}
function contacts(a, b) {
  const make = w => {
    const ground = w.plane({})
    const ids = Array.from({ length: 256 }, (_, i) =>
      w.sphere({ position: [(i % 16) * 2, 0.5, (i >>> 4) * 2], radius: 0.5 }),
    )
    w.step(64)
    ensure(w.stats.awake === 0 && !w.stats.overflow)
    const x = new Int32Array(256),
      y = new Int32Array(256)
    for (let i = 0; i < 256; i++) {
      const left = ids[i],
        right = i % 2 === 0 ? ground : ids[(i + 1) % 256]
      x[i] = i % 3 ? left : right
      y[i] = i % 3 ? right : left
      ensure(w.touching(x[i], y[i]) === (i % 2 === 0))
    }
    return () => {
      let hits = 0
      for (let i = 0; i < 256; i++) if (w.touching(x[i], y[i])) hits++
      return hits
    }
  }
  const old = make(a),
    now = make(b)
  const hash = a.hash
  ensure(hash === b.hash)
  const data = compare({ old, now }, 'touch')
  ensure(old() === 128 && now() === 128 && b.hash === hash && a.hash === hash)
  return { ...data, hash, count: 256, hits: 128 }
}
function rays(a, b, count) {
  a.reset()
  b.reset()
  const { lines, bodies, packed } = fixture(count)
  fill(a, bodies)
  fill(b, bodies)
  const then = clock()
  const ix = createRayIndex(b)
  const firstBuild = clock() - then
  const packet = new Float32Array(width * 9)
  const options = { out: packet }
  const old = singles(a, lines),
    full = singles(b, lines),
    one = singles(ix, lines)
  const scan = () => ix.scan(packed, options)
  const refresh = () => {
    ix.refresh()
    return scan()
  }
  const check = () => {
    const baseline = old(),
      ref = full(),
      indexed = one(),
      filtered = refresh()
    let hits = 0,
      peak = 0
    for (let k = 0; k < ref.length; k++) {
      ensure(indexed[k] === ref[k] && filtered[k] === ref[k])
      if (k % 9 === 0) {
        ensure(baseline[k] === lines[k / 9].id && ref[k] === baseline[k])
        if (ref[k] > 0) hits++
      }
      peak = Math.max(peak, Math.abs(ref[k] - baseline[k]))
    }
    ensure(hits === 384 && peak < 0.001)
    return { hits, peak }
  }
  check()
  const sample = f => () => f()[0]
  const data = compare(
    {
      old: sample(old),
      full: sample(full),
      indexed: sample(one),
      scan: sample(scan),
      refresh: sample(refresh),
    },
    'rays',
  )
  return { ...data, ...check(), count, width, firstBuild, indexBytes: ix.stats.bytes }
}
self.onmessage = ({ data: count }) => {
  try {
    ensure([64, 1024, 16383].includes(count))
    const a = world(original, __OLD__),
      b = world(bindPhysics3, __NEW__)
    const touch = contacts(a, b)
    const casts = rays(a, b, count)
    self.postMessage({
      result: {
        base: 'f068e70f545b33e67a5d64c3ee269010c63578bd',
        unit: 'ms per packet',
        trials,
        touch,
        rays: casts,
      },
    })
  } catch (e) {
    self.postMessage({ failure: e.message === 'result mismatch' ? 'validation' : 'unsupported' })
  }
}
