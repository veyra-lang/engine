import * as R from '@veyra-lang/engine/render'
import { openRenderer } from '@veyra-lang/engine/render/device'
const $ = id => document.getElementById(id)
export function download(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function backdrop() {
  const c = document.createElement('canvas')
  c.width = c.height = 640
  const ctx = c.getContext('2d')
  const bg = ctx.createRadialGradient(280, 270, 8, 320, 300, 360)
  bg.addColorStop(0, '#35485b')
  bg.addColorStop(0.48, '#263347')
  bg.addColorStop(1, '#121926')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 640, 640)
  const map = new R.Bitmap(c)
  map.colorSpace = 'srgb'
  return new R.Mesh(R.plane(1, 1), new R.Flat({ map }))
}
export async function preview(report) {
  const stage = $('stage'),
    host = $('host')
  const renderer = await openRenderer(host, { antialias: true, background: 0x151d2b })
  const scene = new R.Scene(),
    camera = new R.Orthographic(-2, 2, 2, -2, 0.05, 20)
  const shapes = [
    R.sphere(1, 128, 96),
    R.roundedBox(1.45, 1.45, 1.45, 9, 0.22),
    R.torus(0.72, 0.32, 56, 124),
    R.roundedBox(1.73, 1.73, 0.21, 8, 0.075),
  ]
  const mesh = new R.Mesh(shapes[0], new R.Flat()),
    bg = backdrop()
  camera.position.z = 5
  bg.position.z = -2
  const main = new R.Sun(0xfff7e3, 2.5),
    rim = new R.Sun(0xaed3ff, 3.4)
  rim.position.set(2, 0.25, -2.8)
  scene.add(bg, new R.Hemisphere(0xedf6ff, 0xffd5e4, 1.5), main, main.target, rim, rim.target, mesh)
  let next = 0,
    spin = false,
    t = 0,
    disposed = false,
    form = 0
  function queue() {
    if (!disposed && !next) next = requestAnimationFrame(draw)
  }
  function draw(now) {
    next = 0
    if (disposed) return
    if (spin && t) mesh.rotation.y += Math.min(0.05, (now - t) * 0.00057)
    t = now
    try {
      renderer.render(scene, camera)
      $('backend').textContent = (renderer.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2') + ' · PBR'
      document.body.dataset.ready = 'true'
      if (spin) queue()
    } catch (e) {
      report('Не удалось отобразить материал. Выберите другой образец.', true)
      console.error(e)
    }
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    const ratio = Math.min(2, devicePixelRatio || 1)
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio))
    const scale = Math.max(1.27 / w, 1.14 / Math.max(100, h - (h < 350 ? 95 : 158)))
    camera.top = h * scale
    camera.bottom = -camera.top
    camera.right = w * scale
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    bg.scale.set(camera.right * 2.01, camera.top * 2.01, 1)
    mesh.position.y = -scale * (h < 350 ? 8 : 12)
    queue()
  }
  const sensor = new ResizeObserver(resize)
  sensor.observe(host)
  function rotate(on) {
    t = 0
    spin = on
    $('rotate').setAttribute('aria-pressed', String(spin))
    queue()
  }
  function reset() {
    mesh.rotation.set(
      ...[
        [0.17, -0.27, -0.02],
        [0.27, -0.51, 0],
        [0.23, -0.36, -0.1],
        [0, 0, 0],
      ][form],
    )
    rotate(false)
  }
  function lighting() {
    const degrees = Number($('sun').value)
    const a = (degrees / 180) * Math.PI
    main.position.set(Math.sin(a), 0.68, Math.cos(a))
    $('degree').textContent = degrees + '°'
    queue()
  }
  $('sun').oninput = lighting
  $('rotate').onclick = () => rotate(!spin)
  $('reset').onclick = reset
  for (const button of $('shapes').children) {
    button.onclick = () => {
      form = Number(button.dataset.form)
      mesh.geometry = shapes[form]
      for (const child of $('shapes').children)
        child.setAttribute('aria-pressed', String(button === child))
      reset()
    }
  }
  let drag
  stage.onpointerdown = e => {
    if (e.target.closest('button') || e.button !== 0 || drag) return
    rotate(false)
    stage.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, a: mesh.rotation.x, b: mesh.rotation.y, id: e.pointerId }
  }
  stage.onpointermove = e => {
    if (e.pointerId !== drag?.id) return
    mesh.rotation.y = drag.b + (e.clientX - drag.x) * 0.012
    mesh.rotation.x = drag.a + (e.clientY - drag.y) * 0.012
    queue()
  }
  stage.onlostpointercapture = e => {
    if (e.pointerId === drag?.id) drag = null
  }
  stage.onkeydown = e => {
    if (e.target !== stage || !e.key.startsWith('Arrow')) return
    e.preventDefault()
    rotate(false)
    mesh.rotation.y += e.key === 'ArrowRight' ? 0.15 : e.key === 'ArrowLeft' ? -0.15 : 0
    mesh.rotation.x += e.key === 'ArrowDown' ? 0.15 : e.key === 'ArrowUp' ? -0.15 : 0
    queue()
  }
  const button = $('snapshot')
  button.onclick = async () => {
    button.disabled = true
    try {
      const { pixels, width, height } = await renderer.capture(scene, camera)
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      c.getContext('2d').putImageData(
        new ImageData(new Uint8ClampedArray(pixels.buffer), width, height),
        0,
        0,
      )
      const png = await new Promise(resolve => c.toBlob(resolve, 'image/png'))
      if (!png) throw Error('PNG')
      download(png, 'Veyra-material.png')
    } catch {
      report('Браузер не смог сохранить снимок.', true)
    } finally {
      button.disabled = false
    }
  }
  lighting()
  reset()
  resize()
  return {
    show(material) {
      mesh.material = material
      queue()
    },
    redraw: queue,
    dispose() {
      if (disposed) return
      disposed = true
      sensor.disconnect()
      cancelAnimationFrame(next)
      for (const shape of shapes) shape.dispose()
      bg.material.map.dispose()
      bg.material.dispose()
      bg.geometry.dispose()
      renderer.dispose()
    },
  }
}
