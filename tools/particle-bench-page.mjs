import { createPool, spawn, settings } from '../packages/engine/particles/pool.mjs'
import { createComputeField } from '@veyra-lang/engine/compute'
import { prepareCompute } from '@veyra-lang/veyra'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { effectDevice } from '../packages/engine/render/effects.mjs'

const config = settings({
  gravity: [0.3, -5, 0.2],
  drag: 0.4,
  center: [0.4, 0.2, 0],
  pull: 1.2,
  spin: 1.5,
})
const names = ['wasm', 'roundtrip', 'resident', 'positions', 'outputs']
const quantile = (data, q) => [...data].sort((a, b) => a - b)[Math.ceil(data.length * q) - 1]
async function study(renderer, rows, rounds) {
  const { device } = effectDevice(renderer)
  const steps = 4
  const repeats = rows <= 4096 ? 18 : rows <= 65536 ? 8 : 4
  const cases = []
  for (const name of names) {
    const vm = createPool(rows)
    spawn(vm, rows, config.s, 3881, 1.4, false)
    const k = vm.manifest.compute[0]
    const f =
      name === 'roundtrip'
        ? await prepareCompute(vm, 'drift', { device, backend: 'webgpu' })
        : createComputeField(vm, 'drift', {
            renderer,
            backend: name === 'wasm' ? 'wasm' : 'webgpu',
          })
    const keys = name === 'positions' ? ['spark.x', 'spark.y', 'spark.z'] : k.writes
    const params = 4 * Math.ceil(k.params.length / 4) * 4
    const up =
      name === 'roundtrip' ? k.reads.length * rows * 4 + params : name === 'wasm' ? 0 : params
    const down = ['resident', 'wasm'].includes(name) ? 0 : keys.length * rows * 4
    const run = async () => {
      if (name === 'roundtrip') await f.repeat(steps, ...config.args)
      else {
        f.repeat(steps, ...config.args)
        if (name === 'resident') await device.queue.onSubmittedWorkDone()
        else if (name !== 'wasm') await f.read(keys)
      }
    }
    const data = async () => (['roundtrip', 'wasm'].includes(name) ? vm.arrays : f.read(k.writes))
    cases.push({ name, f, run, data, k, up, down, times: [] })
  }
  for (const c of cases) for (let i = 0; i < 5; i++) await c.run()
  for (let i = 0; i < rounds; i++)
    for (let j = 0; j < cases.length; j++) {
      const c = cases[(j + i) % cases.length]
      const start = performance.now()
      for (let n = 0; n < repeats; n++) await c.run()
      c.times.push((performance.now() - start) / repeats)
    }
  const old = await cases[1].data()
  const results = {}
  for (const c of cases) {
    const actual = await c.data()
    let maxError = 0,
      count = 0
    for (const axis of c.k.writes) {
      for (let i = 0; i < rows; i++) {
        const delta = Math.abs(actual[axis][i] - old[axis][i])
        if (!Number.isFinite(delta) || (axis === 'spark.age' && delta > 0))
          throw Error('Particle mismatch')
        maxError = Math.max(maxError, delta)
        count++
      }
    }
    if (maxError > (c.name === 'wasm' ? 0.0005 : 0)) throw Error('Drift ' + maxError)
    results[c.name] = {
      times: c.times,
      median: quantile(c.times, 0.5),
      p95: quantile(c.times, 0.95),
      maxError,
      compared: count,
      upload: c.up,
      download: c.down,
    }
    c.f.dispose()
  }
  return { rows, repeats, steps, tick: (rounds * repeats + 5) * steps, results }
}
window.runStudy = async rounds => {
  const renderer = await openRenderer(document.body, { backend: 'webgpu' })
  try {
    const samples = []
    for (const count of [4096, 65536, 262144]) samples.push(await study(renderer, count, rounds))
    return {
      software: renderer.software,
      rounds,
      unit: 'ms per 4 steps including completion, steady state, no drawing',
      samples,
    }
  } finally {
    renderer.dispose()
  }
}
