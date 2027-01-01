import * as R from '@veyra-lang/engine/render'
import { openRenderer } from '@veyra-lang/engine/render/device'

function check(ok, message) {
  if (!ok) throw Error(message)
}
function compare(a, b) {
  let changed = 0,
    covered = 0
  const x = new Uint32Array(a.pixels.buffer),
    y = new Uint32Array(b.pixels.buffer)
  check(x.length === y.length && x.length === 512 * 384, 'expected a full frame')
  for (let i = 0; i < x.length; i++) {
    if (x[i] !== y[i]) changed++
    if (x[i] !== x[0]) covered++
  }
  check(covered > 3000, 'empty view')
  check(changed === 0, 'occlusion changed ' + changed + ' pixels')
  return { changed, covered }
}
const quantile = (a, p) => [...a].sort((a, b) => a - b)[Math.ceil(a.length * p) - 1]
window.occlusion = async (backend, rounds) => {
  const host = document.body.appendChild(document.createElement('div'))
  const device = await openRenderer(host, { backend, antialias: true, shadows: true })
  const scene = new R.Scene()
  const cam = new R.Perspective(55, 4 / 3, 0.15, 100)
  const ortho = new R.Orthographic(-6, 6, 4.5, -4.5, 0.15, 100)
  const mask = (scene.occlusion = new R.OcclusionCuller())
  const sun = new R.Sun(0xfff3df, 3)
  sun.position.set(6, 9, 15)
  sun.shadow.camera = new R.Orthographic(-12, 12, 12, -12, 0.1, 65)
  sun.shadow.mapSize.set(512, 512)
  const back = new R.Hemisphere(0xffffff, 0x557baa, 1.15)
  const crate = R.box(0.105, 0.105, 0.105),
    wallShape = R.box(7.6, 5.6, 0.32)
  const paint = new R.Diffuse({ color: 0xe76c31 })
  const base = new R.Diffuse({ color: 0x26688f })
  const wall = new R.Mesh(wallShape, base)
  wall.castShadow = true
  scene.add(sun, back, wall)
  wall.position.z = 1.5
  mask.add(wall)
  const figures = []
  for (let i = 0; i < 4096; i++) {
    const item = new R.Mesh(crate, paint)
    item.position.set(((i & 63) - 31.5) * 0.129, ((i >>> 6) - 31.5) * 0.108, (i % 9) * -0.09)
    item.castShadow = i % 9 === 0
    item.receiveShadow = true
    scene.add(item)
    figures.push(item)
  }
  const images = []
  const tests = []
  device.setSize(512, 384)
  const pair = async (camera, label) => {
    mask.enabled = false
    const a = device.render(scene, camera)
    const full = await device.capture(scene, camera)
    mask.enabled = true
    const b = device.render(scene, camera)
    const cut = await device.capture(scene, camera)
    check(
      a.shadowCalls === b.shadowCalls && a.shadowTriangles === b.shadowTriangles,
      'shadow drift',
    )
    check(a.calls - b.calls === mask.culled, 'count mismatch')
    images.push({
      label,
      from: a.calls,
      to: b.calls,
      shadows: b.shadowCalls,
      ...compare(full, cut),
    })
  }
  try {
    for (const [label, x] of [
      ['front', 0],
      ['edge', 0],
      ['side', 6],
      ['open', 0],
    ]) {
      cam.position.set(x, 0, 9)
      cam.lookAt(0, 0, 0)
      wall.scale.y = label === 'front' ? 1.1 : 1
      wall.position.x = label === 'open' ? 12 : 0
      await pair(cam, label)
      const measure = async active => {
        mask.enabled = active
        const start = performance.now()
        const r = device.render(scene, cam)
        await device.waitForGPU()
        return [performance.now() - start, r.calls]
      }
      if (rounds) {
        for (let j = 0; j < 10; j++) await measure(j % 2 === 0)
        const data = [[], []]
        const calls = []
        for (let i = 0; i < rounds; i++) {
          for (let j = 0; j < 2; j++) {
            const k = (i + j) % 2
            const [time, n] = await measure(!!k)
            data[k].push(time)
            calls[k] = n
          }
        }
        tests.push({
          label,
          calls,
          stats: data.map(times => ({
            median: quantile(times, 0.5),
            p95: quantile(times, 0.95),
            times,
          })),
        })
      }
    }
    wall.position.x = 0
    sun.castShadow = true
    cam.position.set(0, 0, 9)
    cam.lookAt(0, 0, 0)
    await pair(cam, 'shadow')
    check(images.at(-1).shadows > 100, 'missing shadow batch')
    ortho.position.set(0, 0, 9)
    ortho.lookAt(0, 0, 0)
    await pair(ortho, 'parallel')
    for (const a of [-0.27, 0.045, 0.35, 0.62]) {
      wall.rotation.set(0.14, a, 0.18)
      wall.scale.set(-1, 0.96, 1)
      cam.setViewOffset(1024, 768, 47, 18, 976, 720)
      cam.position.set(a * 6, 1.4, 9)
      cam.lookAt(0, 0, 0)
      await pair(cam, 'yaw ' + a)
    }
    base.transparent = true
    base.opacity = 0.47
    await pair(cam, 'clear')
    check(mask.culled === 0, 'clear wall')
    check(
      images[0].to === 1 &&
        images[1].to > images[0].to &&
        images[2].to > images[1].to &&
        images[3].from === images[3].to,
      'camera coverage ' + JSON.stringify(images.map(s => [s.label, s.from, s.to])),
    )
    return { backend: device.backend, rounds, images, tests }
  } finally {
    device.dispose()
    mask.clear()
    for (const r of [crate, wallShape, paint, base, sun.shadow]) r.dispose()
    host.remove()
  }
}
