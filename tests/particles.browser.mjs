import { openRenderer } from '@veyra-lang/engine/render/device'
import { createEmitter } from '@veyra-lang/engine/particles'
import { createComputeField } from '@veyra-lang/engine/compute'
import { compile, instantiate } from '@veyra-lang/veyra'
import { Scene, Group, Orthographic, Perspective, Mesh, box, Flat } from '@veyra-lang/engine/render'

function check(yes, description) {
  if (!yes) throw Error(description)
}
const host = () => document.body.appendChild(document.createElement('div'))
function difference(a, b) {
  let sum = 0,
    max = 0,
    off = 0,
    lit = 0
  const total = a.pixels.length / 4
  for (let i = 0; i < a.pixels.length; i += 4) {
    let peak = 0
    for (let k = 0; k < 3; k++) {
      const v = Math.abs(a.pixels[i + k] - b.pixels[i + k])
      peak = Math.max(peak, v)
    }
    if (a.pixels[i] + a.pixels[i + 1] + a.pixels[i + 2] > 0) lit++
    if (peak > 2) off++
    max = Math.max(max, peak)
    sum += peak
  }
  return { mean: sum / total, max, off, lit, total }
}
async function fieldTest(renderer) {
  const source =
    'field demo[259] { x: real, y: real } pub kernel fn advance(u: real=0.5) {each p in demo{p.x+=u p.y=p.x*3.0}}'
  const vm = instantiate(compile(source))
  const field = createComputeField(vm, 'advance', { renderer })
  field.repeat(8)
  field.run(0.25)
  const latest = field.read(['demo.x', 'demo.y'], 253, 6)
  if (field.backend === 'webgpu') {
    const overlap = await field.read(['demo.x'], 0, 3).then(
      () => false,
      () => true,
    )
    check(overlap, 'concurrent read accepted')
    check(vm.arrays['demo.x'][0] === 0, 'unexpected implicit download')
  }
  field.run(0.25)
  const packet = await latest
  check(packet['demo.x'][5] === 4.25 && packet['demo.y'][0] === 12.75, 'in-flight slice')
  const now = await field.read(['demo.x'], 258, 1)
  check(now['demo.x'][0] === 4.5, 'last row')
  vm.arrays['demo.x'][258] = 7
  field.upload()
  field.run()
  check((await field.read(['demo.x'], 258, 1))['demo.x'][0] === 7.5, 'explicit upload')
  const stats = field.stats
  field.dispose()
  return stats
}
window.particles = async () => {
  const renderer = await openRenderer(host())
  const control = await openRenderer(host(), { backend: 'webgl2' })
  const backend = renderer.backend
  const kernel = await fieldTest(renderer)
  const game = new Scene(),
    group = new Group()
  game.add(group)
  const camera = new Orthographic(-3, 3, 2.25, -2.25, 0.1, 100)
  camera.position.z = 10
  const settings = {
    count: 4093,
    seed: 932,
    lifetime: 1.4,
    origin: [0, -1.4, 0],
    velocity: [0, 4.2, 0],
    spread: 1.8,
    radius: 0.2,
    gravity: [0.3, -5, 0.2],
    drag: 0.4,
    center: [0.4, 0.2, 0],
    spin: 1.5,
    pull: 1.2,
    size: 0.043,
    low: '#1599ff',
    high: '#ffcc77',
  }
  const a = createEmitter(renderer, settings),
    b = createEmitter(control, settings)
  group.add(a.node, b.node)
  const refs = [renderer, control]
  for (const view of refs) view.setSize(512, 384)
  const sample = async (cam = camera) => {
    const pair = await Promise.all(refs.map(r => r.capture(game, cam)))
    return difference(pair[0], pair[1])
  }
  const results = []
  let drift = 0,
    velocity = 0,
    ageMismatch = 0,
    rows = 0
  const axes = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life']
  for (const count of [100, 500, 900, 901]) {
    a.step(count)
    b.step(count)
    const [data, reference] = await Promise.all([
      a.read(0, a.count, axes),
      b.read(0, b.count, axes),
    ])
    for (let i = 0; i < a.count; i++) {
      let pos = 0,
        v = 0
      for (const key of ['x', 'y', 'z']) {
        pos += (data[key][i] - reference[key][i]) ** 2
        v += (data['v' + key][i] - reference['v' + key][i]) ** 2
      }
      if (data.life[i] !== reference.life[i] || data.age[i] !== reference.age[i]) ageMismatch++
      drift = Math.max(drift, Math.sqrt(pos))
      velocity = Math.max(velocity, Math.sqrt(v))
      rows++
    }
    const pixels = await sample()
    check(pixels.lit > 2000, 'blank billboard frame')
    results.push({ tick: a.tick, ...pixels })
  }
  check(!ageMismatch, 'particle births diverged')
  check(drift < 0.0005 && velocity < 0.002, 'compute drift ' + drift + '/' + velocity)
  check(
    results.every(v => v.mean < 0.12),
    'renderer disagreement ' + JSON.stringify(results),
  )
  a.configure({ streak: 0.025 })
  b.configure({ streak: 0.025 })
  const trails = await sample()
  check(trails.lit > results.at(-1).lit && trails.mean < 0.2, 'streak intensity or orientation')
  const first = renderer.render(game, camera)
  check(first.calls === 1 && first.triangles === a.count * 2, 'particle calls')
  const uploads = b.stats.vertexUploads
  const repeated = await sample()
  check(uploads === b.stats.vertexUploads, 'extra GL vertex upload')
  group.rotation.set(0.2, 0.1, 0.25)
  const perspective = new Perspective(38, 4 / 3, 0.05, 50)
  perspective.position.z = 8
  const rotated = await sample(perspective)
  check(rotated.lit > 2500 && rotated.mean < 0.18, 'transformed emitter')
  group.visible = false
  check(renderer.render(game, camera).calls === 0, 'parent visibility')
  group.visible = true
  const wall = new Mesh(box(9, 9, 0.2), new Flat({ color: 0 }))
  wall.position.z = 5
  game.add(wall)
  const blocked = await sample()
  check(blocked.lit === 0 && blocked.max === 0, 'depth leak ' + JSON.stringify(blocked))
  wall.visible = false
  a.configure({ gravity: [0, -10, 0], floor: -1.65, bounce: 0.65 })
  b.configure({ gravity: [0, -10, 0], floor: -1.65, bounce: 0.65 })
  a.reset()
  b.reset()
  a.step(180)
  b.step(180)
  const impact = await sample()
  const y = (await a.read(0, a.count, ['y'])).y
  check(
    y.every(v => v >= -1.65001),
    'floor contact',
  )
  const large = createEmitter(renderer, { ...settings, count: 65536 })
  const initial = large.stats
  large.step(120)
  const draw = renderer.render(game, camera)
  check(draw.calls === 1, 'unattached emitter was drawn')
  group.add(large.node)
  const full = renderer.render(game, camera)
  check(full.calls === 2 && full.triangles === 2 * (large.count + a.count), 'two emitters')
  await renderer.waitForGPU()
  const end = large.stats
  if (backend === 'webgpu')
    check(
      end.downloaded === 0 && end.uploaded - initial.uploaded === 80,
      'unexpected state transfer',
    )
  const tail = await large.read(65532, 4, ['x', 'y', 'z'])
  check(tail.y.every(Number.isFinite), 'last four rows')
  const slice = large.stats.downloaded
  large.dispose()
  check(!large.node.parent, 'disposed attached node')
  let resets = 0
  if (backend === 'webgpu') {
    wall.visible = true
    wall.onBeforeRender = () => {}
    wall.position.z = -5
    const frame = renderer.render(game, camera)
    check(frame.calls === 2 && renderer.backend === 'webgl2', 'fallback scene')
    check(a.backend === 'wasm' && a.tick === 0, 'effect after renderer migration')
    a.step()
    await renderer.waitForGPU()
    resets = a.stats.restarts
    check(resets === 1, 'duplicate reset')
  }
  renderer.dispose()
  control.dispose()
  check(a.node.parent === null && b.node.parent === null, 'renderer did not release effects')
  const antialias = await openRenderer(host(), { antialias: true, effectBudget: 69000 })
  const e = createEmitter(antialias, { count: 64, radius: 0.4, size: 0.18 })
  const charged = antialias.effectBytes
  check(charged > 65536 && charged <= 69000, 'missing pool charge')
  let rejected = false
  try {
    createEmitter(antialias, { count: 65536 })
  } catch (error) {
    rejected = error instanceof RangeError
  }
  check(
    rejected && antialias.effectBytes === charged,
    'pool overflow changed the current reservation',
  )
  const ref = await e.read(0, 1, ['x'])
  if (antialias.backend === 'webgpu') {
    const initial = antialias.effectBytes
    check(initial === charged + 4, 'staging budget')
    const tooBig = await e.read(0, 64, ['x']).then(
      () => false,
      error => error instanceof RangeError,
    )
    check(tooBig && antialias.effectBytes === initial, 'failed staging growth changed the budget')
    check((await e.read(0, 1, ['x'])).x[0] === ref.x[0], 'staging recovery')
  }
  const clean = new Scene()
  clean.add(e.node)
  antialias.setSize(192, 144)
  const msaa = await antialias.capture(clean, camera)
  check(
    msaa.pixels.some((value, i) => i % 4 === 0 && value > 0),
    'empty msaa',
  )
  e.dispose()
  check(antialias.effectBytes === 0, 'retained pool after dispose')
  for (let i = 0; i < 10; i++) {
    const next = createEmitter(antialias, { count: 64 })
    next.step()
    next.node.dispose()
    check(antialias.effectBytes === 0, 'pool leak after replacement')
  }
  const finalPool = createEmitter(antialias, { count: 64 })
  const pending = finalPool.read(0, 1, ['y']).then(
    () => true,
    () => false,
  )
  antialias.dispose()
  const completed = await pending
  check(antialias.effectBytes === 0, 'leaked live read')
  if (finalPool.backend === 'webgpu') check(!completed, 'stale result after disposal')
  return {
    budget: { charged, rejected, after: antialias.effectBytes },
    backend,
    kernel,
    rows,
    drift,
    velocity,
    ageMismatch,
    results,
    repeated,
    trails,
    rotated,
    blocked,
    impact,
    large: {
      count: large.count,
      steps: 120,
      initial: initial.uploaded,
      extra: end.uploaded - initial.uploaded,
      downloads: end.downloaded,
      vertexUploads: end.vertexUploads,
      storage: end.storageBytes,
      slice,
    },
    resets,
    msaa: true,
  }
}
