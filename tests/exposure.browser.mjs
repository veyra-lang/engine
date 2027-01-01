import * as R from '@veyra-lang/engine/render'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { captureExposure, focusDepth } from '@veyra-lang/engine/optics'
window.exposure = async api => {
  const host = document.body.appendChild(document.createElement('div'))
  const renderer = await openRenderer(host, {
    backend: api,
    background: 0x000000,
    antialias: false,
  })
  const width = 300,
    height = 180
  renderer.setSize(width, height)
  const camera = new R.Perspective(42, width / height, 0.1, 30)
  camera.position.z = 8
  const scene = new R.Scene()
  const add = (w, h, color, x, y, z) => {
    const m = new R.Mesh(R.plane(w, h), new R.Flat({ color }))
    m.position.set(x, y, z)
    scene.add(m)
    return m
  }
  const anchor = add(0.44, 1.1, 0xffffff, 0, 0, 0)
  const block = add(0.44, 1.5, 0x000000, 0, 0, 4)
  const stripes = []
  for (const z of [4, 0]) {
    const d = 8 - z
    for (let i = -4; i <= 4; i++)
      stripes.push(add(d * 0.025, d * 0.3, 0xff4040, ((z ? -0.362 : 0.362) + i * 0.05) * d, 0, z))
  }
  const settings = { samples: 24, lensRadius: 0.82 }
  const result = {}
  const pictures = {}
  function snapshot(tag, frame) {
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    const bytes = new Uint8ClampedArray(frame.pixels.buffer)
    c.getContext('2d').putImageData(new ImageData(bytes, width, height), 0, 0)
    pictures[tag] = c.toDataURL('image/png')
  }
  const expose = o => captureExposure(renderer, scene, camera, o)
  const take = () => renderer.capture(scene, camera)
  const difference = (a, b) => a.pixels.reduce((s, v, i) => s + (v !== b.pixels[i]), 0)
  const contrast = (f, x) => {
    let sum = 0
    for (let i = x - 24; i < x + 24; i++) {
      const k = 4 * (i + width * 90)
      sum += Math.abs(f.pixels[k] - f.pixels[k - 4])
    }
    return sum / 48
  }
  try {
    const raw = await take()
    const single = await expose({ samples: 1 })
    const far = await expose({ ...settings, focusDistance: focusDepth(camera, anchor) })
    const near = await expose({ ...settings, focusDistance: focusDepth(camera, block) })
    const repeat = await expose({ ...settings, focusDistance: 8 })
    snapshot('pinhole', raw)
    snapshot('near', near)
    snapshot('far', far)
    const center = f => f.pixels[(90 * width + 150) * 4]
    result.lens = {
      single: difference(raw, single),
      repeat: difference(far, repeat),
      center: [center(raw), center(far)],
      front: [contrast(near, 65), contrast(far, 65)],
      back: [contrast(far, 235), contrast(near, 235)],
    }
    for (const m of [anchor, block, ...stripes]) m.visible = false
    const moving = add(0.55, 1, 0x00ff00, 1, 0, 0)
    const pose = t => {
      moving.position.x = -1 + 2 * t
    }
    const still = await take()
    const options = { samples: 24, seconds: 1, shutterSeconds: 1, pose }
    const blur = await expose(options)
    snapshot('still', still)
    snapshot('exposed', blur)
    const span = f => {
      let first = width,
        last = -1
      for (let x = 0; x < width; x++)
        if (f.pixels[(width * 90 + x) * 4 + 1] > 8) {
          first = Math.min(first, x)
          last = x
        }
      return last - first + 1
    }
    const abort = new AbortController()
    let cancelled = false
    try {
      await expose({
        ...options,
        signal: abort.signal,
        onProgress: done => {
          if (done === 3) abort.abort()
        },
      })
    } catch (e) {
      if (e.name !== 'AbortError') throw e
      cancelled = true
    }
    result.motion = {
      span: [span(still), span(blur)],
      cancelled,
      restored: difference(still, await take()),
      x: moving.position.x,
    }
    return { backend: renderer.backend, ...result, pictures }
  } finally {
    for (const mesh of scene.children) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
    renderer.dispose()
    host.remove()
  }
}
