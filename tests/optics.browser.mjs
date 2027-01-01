import * as R from '@veyra-lang/engine/render'
import { createLighting, channels } from '@veyra-lang/engine/lighting'
const width = 480,
  height = 240
const settings = Object.fromEntries(channels.map(key => [key, 0]))
const verify = (ok, why) => {
  if (!ok) throw Error(why)
}
function compare(a, b) {
  let peak = 0,
    changes = 0,
    left = 0,
    right = 0
  for (let i = 0; i < width * height; i++) {
    const j = i * 4
    const d = Math.max(...[0, 1, 2].map(c => Math.abs(a[j + c] - b[j + c])))
    peak = Math.max(peak, d)
    if (d > 3) {
      changes++
      if (i % width < width / 2) left++
      else right++
    }
  }
  return { changes, peak, left, right }
}
function energy(data, left) {
  let delta = 0,
    total = 0
  const start = left ? 42 : 290
  for (let y = 72; y < 168; y++)
    for (let x = start; x < start + 142; x++) {
      const j = (y * width + x) * 4
      delta += Math.abs(data[j] - data[j - 4])
      total++
    }
  return +(delta / total).toFixed(4)
}
window.verifyOptics = () => {
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const renderer = new R.Renderer({ canvas, preserveDrawingBuffer: true, antialias: false })
  const gl = renderer.getContext(),
    shots = {}
  const cleanup = []
  function setup(animate) {
    const camera = new R.Perspective(46, 2, 0.05, 60)
    camera.position.set(0, 0, 9)
    camera.lookAt(0, 0, 0)
    const scene = new R.Scene()
    const light = createLighting(renderer, scene, camera, {
      values: settings,
      animate,
      dust: false,
      quality: 'economy',
    })
    const size = light.resize(width, height, 1)
    verify(size[0] === width && size[1] === height, 'Unexpected optical fixture resolution ' + size)
    const allocated = []
    function add(geometry, material, x, y, z, n = 0) {
      const node = n ? new R.Instances(geometry, material, n) : new R.Mesh(geometry, material)
      node.position.set(x, y, z)
      scene.add(node)
      allocated.push(node)
      return node
    }
    function capture(key, time = 1) {
      const stats = light.render(time)
      const pixels = new Uint8Array(4 * width * height)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      verify(!gl.getError() && !gl.isContextLost(), 'Graphics issue')
      if (key) shots[key] = canvas.toDataURL('image/png')
      return { pixels, stats }
    }
    function close() {
      light.dispose()
      for (const mesh of allocated) {
        mesh.dispose()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      cleanup.push({ ...renderer.info.memory })
    }
    return { camera, scene, light, add, capture, close }
  }
  const report = {}
  {
    const { light, add, capture, close } = setup()
    const anchors = []
    for (const depth of [4, 10]) {
      const x = (depth === 4 ? -1 : 1) * depth * 0.423
      for (let j = -10; j <= 10; j++) {
        const m = add(
          R.plane(depth * 0.036, depth * 0.59),
          new R.Flat({ color: j % 2 ? 0xffffff : 0x101522 }),
          x + j * depth * 0.036,
          0,
          9 - depth,
        )
        if (!j) anchors.push(m)
      }
    }
    const sharp = capture('sharp')
    light.apply({ values: { ...settings, focus: 1 } })
    const d0 = light.focusAt(anchors[0])
    const near = capture('near')
    const d1 = light.focusAt(anchors[1])
    const far = capture('far')
    let rejected = 0
    for (const action of [
      () => light.focusAt(new R.Vec3(0, 0, 20)),
      () => light.apply({ focusDistance: -2 }),
      () => light.apply({ focusDistance: 3, shutterSeconds: -1 }),
    ]) {
      try {
        action()
      } catch {
        rejected++
      }
    }
    verify(rejected === 3 && light.stats().focusDistance === d1, 'Invalid focus changed the lens')
    light.apply({ focusDistance: 4 })
    const restored = capture('')
    const front = [energy(near.pixels, true), energy(far.pixels, true)],
      back = [energy(near.pixels, false), energy(far.pixels, false)]
    const halo = []
    for (const [frame, start] of [
      [near, 52],
      [far, 293],
    ]) {
      let changed = 0,
        peak = 0,
        sum = 0,
        pixels = 0
      for (let x = start; x < start + 130; x++)
        for (let y = 0; y < height; y++) {
          if (y >= 36 && y < height - 36) continue
          const i = (y * width + x) * 4
          const diff = Math.abs(frame.pixels[i] - sharp.pixels[i])
          if (diff > 3) changed++
          peak = Math.max(peak, diff)
          sum += diff
          pixels++
        }
      halo.push({ changed, peak, pixels, mean: sum / pixels })
    }
    report.focus = {
      d0,
      d1,
      front,
      back,
      halo,
      reset: compare(near.pixels, restored.pixels),
      image: compare(near.pixels, far.pixels),
    }
    close()
  }
  {
    const { camera, light, add, capture, close } = setup()
    const floor = add(
      R.plane(8, 5.7),
      new R.Standard({ color: 0x141419, side: 'both', roughness: 0.05, metalness: 0.5 }),
      0,
      0,
      0,
    )
    const front = add(R.box(0.82, 0.92, 0.52), new R.Flat({ color: 0xfc4121 }), -1.7, 0, 2.5)
    const back = add(R.box(1.2, 1.1, 0.2), new R.Flat({ color: 0x29ff93 }), 1.45, 0, -1.9)
    front.rotation.z = 0.3
    light.reflect(floor, new R.Plane(new R.Vec3(0, 0, 1), 0))
    const mirror = []
    for (let i = 0; i < 3; i++) {
      camera.position.set([0, -1.2, 0.72][i], 0, 9)
      camera.lookAt(0, 0, 0)
      floor.rotation.y = [0, -0.14, -0.2][i]
      floor.rotation.x = [0, 0.08, 0.15][i]
      floor.scale.set(1 + 0.07 * i, 1, 0.8)
      back.visible = true
      light.apply({ values: settings })
      const none = capture(i === 1 ? 'flat' : '')
      light.apply({ values: { ...settings, reflection: 1 } })
      const reflected = capture('mirror' + i)
      back.visible = false
      const clipped = capture('')
      const n = new R.Vec3(0, 0, 1).transformDirection(floor.matrixWorld)
      const p = front.position
        .clone()
        .addScaledVector(n, -2 * front.position.dot(n))
        .project(camera)
      const px = (p.x + 1) * 0.5 * width,
        py = (p.y + 1) * 0.5 * height
      let visiblePixels = 0,
        nearest = Infinity
      for (let at = 0; at < width * height; at++) {
        const j = at * 4,
          a = reflected.pixels,
          b = none.pixels
        if (a[j] < a[j + 1] + 35 || a[j] < b[j] + 35) continue
        visiblePixels++
        nearest = Math.min(
          nearest,
          Math.hypot((at % width) + 0.5 - px, Math.floor(at / width) + 0.5 - py),
        )
      }
      mirror.push({
        visiblePixels,
        nearest,
        changed: compare(none.pixels, reflected.pixels),
        hidden: compare(reflected.pixels, clipped.pixels),
        passes: reflected.stats.passes.mirror,
      })
    }
    report.mirror = mirror
    close()
  }
  for (const mode of ['instances', 'vertices', 'mesh']) {
    let object, base
    const matrix = new R.Mat4()
    const { add, light, capture, close } = setup(time => {
      const x = -2 + 5 * (time - 1)
      if (mode === 'instances') {
        object.setMatrixAt(0, matrix.makeTranslation(x, 0, 0))
        object.setMatrixAt(1, matrix.makeTranslation(2, 0, 0))
        object.instanceMatrix.needsUpdate = true
      } else if (mode === 'vertices') {
        const p = object.geometry.attributes.position
        for (let i = 0; i < p.array.length; i += 3) p.array[i] = base[i] + x
        p.needsUpdate = true
      } else object.position.x = x
    })
    object = add(
      R.box(0.73, 1.9, 0.45),
      new R.Flat({ color: 0xfbf8ec }),
      0,
      0,
      0,
      mode === 'instances' ? 2 : 0,
    )
    base = object.geometry.attributes.position.array.slice()
    if (mode !== 'instances') add(R.box(0.73, 1.9, 0.45), new R.Flat({ color: 0xfbf8ec }), 2, 0, 0)
    light.track(object, { vertices: mode === 'vertices' })
    light.apply({ values: { ...settings, blur: 0.97 }, shutterSeconds: 0 })
    const plain = capture(mode + '-still')
    light.apply({ shutterSeconds: 0.16 })
    const moving = capture(mode + '-moving')
    verify(moving.stats.passes.velocityTiles === 1, 'Missing motion reconstruction tiles')
    const again = capture('')
    light.untrack(object)
    const stopped = capture('')
    let trail = 0,
      rightEdge = 0
    for (let y = 90; y < 150; y++)
      for (let x = 0; x < width / 2; x++) {
        const i = 4 * (y * width + x)
        if (moving.pixels[i] - plain.pixels[i] > 6) trail++
        if (plain.pixels[i] - moving.pixels[i] > 6) rightEdge++
      }
    report[mode] = {
      trail,
      rightEdge,
      bytes: moving.stats.memory.motionBytes,
      passes: moving.stats.passes.motion,
      delta: compare(plain.pixels, moving.pixels),
      repeat: compare(moving.pixels, again.pixels),
      untrack: compare(plain.pixels, stopped.pixels),
      released: stopped.stats.memory.motionBytes,
    }
    close()
  }
  // An odd-size viewport leaves the last tile only partly covered.
  // Check the history when the app updates transforms without an animator.
  {
    const { scene, light, add, close } = setup()
    const target = add(R.box(0.43, 1, 0.2), new R.Flat({ color: 0xffffee }), 6.47, 0, 0, 1)
    const group = new R.Group()
    scene.add(group)
    group.add(target)
    light.track(group, { vertices: true })
    const [w, h] = light.resize(477, 237)
    light.apply({ values: { ...settings, blur: 1 } })
    const shot = () => {
      const stats = light.render(0)
      const pixels = new Uint8Array(4 * w * h)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      verify(!gl.getError() && !gl.isContextLost(), 'Graphics issue with a partial tile')
      return { pixels, stats }
    }
    const changed = (a, b, x0 = 0) => {
      let total = 0
      for (let i = 0; i < w * h; i++)
        if (i % w >= x0 && Math.abs(a.pixels[i * 4] - b.pixels[i * 4]) > 3) total++
      return total
    }
    const first = shot()
    const next = shot()
    target.position.x = 7.5
    const moving = shot()
    const parked = shot()
    group.visible = false
    const hidden = shot()
    group.visible = true
    target.position.x = 6.47
    const revealed = shot()
    scene.remove(group)
    const removed = shot()
    scene.add(group)
    const returned = shot()
    target.count = 0
    const empty = shot()
    target.count = 1
    const newInstance = shot()
    light.untrack(group)
    const ordinary = shot()
    report.history = {
      size: [w, h],
      repeat: changed(first, next),
      edge: changed(moving, parked, w - 32),
      hidden: [hidden, removed, empty].map(f => f.stats.passes.motion),
      revealed: [revealed, returned, newInstance, ordinary].map(f => changed(first, f)),
      release: ordinary.stats.memory.motionBytes,
    }
    close()
  }
  renderer.dispose()
  report.cleanup = cleanup
  report.disposed = { ...renderer.info.memory }
  canvas.remove()
  return { report, shots }
}
