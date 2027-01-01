import { FrameProfiler, Perspective } from '@veyra-lang/engine/render'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { createWorld } from '../../examples/beacon/world.mjs'
import { choices, aim } from '../../examples/beacon/camera.mjs'
const assert = (ok, why) => {
  if (!ok) throw Error(why)
}
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.ceil(a.length * p) - 1]
function stats(rows, k) {
  const a = rows.map(s => s[k]).filter(Number.isFinite)
  if (!a.length) return null
  return { count: a.length, median: q(a, 0.5), p95: q(a, 0.95) }
}
function delta(base, frame) {
  let changed = 0,
    peak = 0
  for (let i = 0; i < frame.length; i += 4) {
    const c = Math.max(
      Math.abs(base[i] - frame[i]),
      Math.abs(base[i + 1] - frame[i + 1]),
      Math.abs(base[i + 2] - frame[i + 2]),
    )
    if (c) changed++
    peak = Math.max(peak, c)
  }
  return { changed, peak, total: frame.length / 4 }
}
window.harbour = async ({ backend, rounds, names, sizes }) => {
  const host = document.body
  const profile = new FrameProfiler(4096)
  const view = await openRenderer(host, { profile, backend, shadows: true, antialias: true })
  const width = 1360,
    height = 688
  view.setSize(width, height)
  const camera = new Perspective(37, width / height, 0.13, 200)
  const scene = createWorld()
  const paths = [
    { name: 'single', w: scene, grouped: false },
    { name: 'instances', w: scene, grouped: true },
  ]
  for (const cellSize of sizes)
    paths.push({ name: 'cells-' + cellSize, w: createWorld({ cellSize }), grouped: true })
  const tests = []
  try {
    for (const choice of choices.filter(c => names.includes(c[0]))) {
      const [name, x, y, z, yaw, pitch, d] = choice
      const select = path => {
        const { w } = path
        w.toggle(path.grouped)
        aim(
          camera,
          w.scene,
          name === 'boat' ? w.boat.position.x : x,
          y,
          name === 'boat' ? w.boat.position.z : z,
          yaw,
          pitch,
          d,
        )
      }
      let base
      for (const path of paths) {
        select(path)
        const { pixels } = await view.capture(path.w.scene, camera)
        base ??= pixels
        const diff = delta(base, pixels)
        assert(
          diff.changed / diff.total < 0.002,
          'colour mismatch for ' + name + ' ' + path.name + ' ' + JSON.stringify(diff),
        )
        const result = { name, mode: path.name, diff, times: [] }
        path.result = result
        tests.push(result)
      }
      for (let i = -4; i < rounds; i++) {
        for (let j = 0; j < paths.length; j++) {
          const at = (((i + j) % paths.length) + paths.length) % paths.length
          const path = paths[at],
            result = path.result
          select(path)
          const start = performance.now()
          const draw = view.render(path.w.scene, camera)
          const id = profile.latest
          await view.waitForGPU()
          const sync = performance.now() - start
          if (i >= 0) {
            result.calls = draw.calls + draw.shadowCalls
            result.triangles = draw.triangles + draw.shadowTriangles
            result.times.push({ id, sync })
          }
        }
      }
      for (const path of paths) {
        const r = path.result
        for (const record of r.times) {
          Object.assign(record, profile.sample(record.id))
          delete record.id
        }
        for (const k of ['cpu', 'gpu', 'sync', 'scene', 'prepare', 'shadows', 'main', 'submit'])
          r[k] = stats(r.times, k)
      }
    }
    return { width, height, rounds, backend: view.backend, software: view.software, tests }
  } finally {
    for (const w of new Set(paths.map(path => path.w))) w.dispose()
    view.dispose()
  }
}
