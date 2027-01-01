import * as R from '@veyra-lang/engine/render'
import { createCloth } from '@veyra-lang/engine/cloth'
import { workshop } from './kit.mjs'
function woven() {
  const width = 256,
    buf = new Uint8Array(width * width * 4)
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const edge = Math.min(x, y, 255 - x, 255 - y)
      const a = x % 32,
        b = y % 32
      const stripe = k => k >= 9 && k <= 20
      const value = (stripe(a) ? 1 : 0) + (stripe(b) ? 1 : 0)
      let color = [
        [255, 238, 196],
        [233, 125, 94],
        [184, 48, 41],
      ][value]
      if (edge < 4 || edge === 9) color = [159, 50, 41]
      else if (edge < 9) color = [253, 225, 179]
      else if (a === 4 || b === 4 || a === 25 || b === 25) color = [231, 143, 89]
      const intensity = (x + y) % 2 ? 0.92 : 1
      buf[i * 4] = color[0] * intensity
      buf[i * 4 + 1] = color[1] * intensity
      buf[i * 4 + 2] = color[2] * intensity
      buf[i * 4 + 3] = 255
    }
  const t = new R.Texture(buf, width, width)
  t.colorSpace = 'srgb'
  t.generateMipmaps = true
  t.minFilter = 'linear-mip-linear'
  return t
}
export function fabric(ui) {
  const { scene, info, action, button, slider, measure, fmt } = ui
  info(
    'Мягкие тела · XPBD',
    'Полотно',
    'Четыре зажима удерживают ткань над шаром. Измените нагрузку в центре или освободите углы.',
    'В расчёте участвуют силы тяжести, растяжение, сдвиг и сопротивление изгибу. Модель учитывает пол и шар. Самостолкновений нет.',
  )
  const w = workshop(scene, { distance: 4, background: 0x20383f, sunlight: 2.63, sky: 0xf9fbff })
  const field = new R.Group(),
    base = 0x174b52,
    brass = 0xdd9b4d
  w.cylinder(field, 0x0f3036, 0, -0.18, 0, 5.9, 0.3, 5.9)
  w.cylinder(field, brass, 0, -0.085, 0, 5.86, 0.032, 5.86)
  w.cylinder(field, base, 0, -0.032, 0, 5.78, 0.064, 5.78)
  for (let i = 0; i < 80; i++) {
    const a = (Math.PI * 2 * i) / 80
    const block = w.box(
      field,
      i % 5 === 0 ? 0xe2c897 : 0x4c8283,
      2.68 * Math.sin(a),
      0.004,
      2.68 * Math.cos(a),
      0.022,
      0.008,
      i % 5 ? 0.1 : 0.21,
    )
    block.rotation.y = a
  }
  for (const x of [-1.5, 1.5])
    for (const z of [-1.5, 1.5]) {
      w.cylinder(field, brass, x, 0.13, z, 0.28, 0.26, 0.28)
      w.cylinder(field, 0x885739, x, 0.12, z, 0.31, 0.05, 0.31)
      w.cylinder(field, 0xdeb179, x, 1.11, z, 0.061, 2.16, 0.061)
      w.cylinder(field, 0x1b3333, x, 1.93, z, 0.12, 0.16, 0.12)
      w.ball(field, 0xffc476, x, 2.15, z, 0.17, 0.17, 0.17)
    }
  w.batch(scene, field)
  const ball = w.ball(scene, 0x31c0ab, 0, 0.79, 0, 1.48, 1.48, 1.48)
  const settings = {
    columns: 25,
    rows: 25,
    width: 3,
    height: 3,
    origin: [-1.5, 2.15, -1.5],
    horizontal: true,
    stretch: 0.00002,
    drag: 3,
    hz: 60,
    iterations: 6,
    substeps: 2,
  }
  const sheet = createCloth(settings)
  const corners = [0, 24, 600, 624],
    mid = 312
  const mat = w.keep(new R.Diffuse({ map: w.keep(woven()), side: 'both' }))
  const mesh = new R.Mesh(sheet.geometry(), mat)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  scene.add(mesh)
  const weight = w.ball(scene, 0x3e4858, 0, 0, 0, 0.17, 0.17, 0.17)
  let load = 0,
    lift = 0.79,
    attached = true,
    paused = ui.reduced,
    time = 0
  const sag = measure('Провисание'),
    touch = measure('Зазор в центре'),
    frames = measure('Шаг модели')
  measure('Частицы')(fmt(sheet.count))
  function sync() {
    mesh.geometry = sheet.geometry()
    const [x, y, z] = sheet.position(mid)
    weight.position.set(x, y + 0.09, z)
    weight.visible = load > 0
    sag(fmt((2.15 - y) * 100, 1) + ' см')
    touch(fmt(Math.max(0, Math.hypot(x, y - lift, z) - 0.74) * 100, 1) + ' см')
    frames(fmt(sheet.tick))
  }
  function init() {
    sheet.reset(settings)
    sheet.floor(0.012)
    sheet.sphere(0, [0, lift, 0], 0.753)
    for (const id of corners) sheet.pin(id)
    sheet.load(mid, [0, -load, 0])
    sheet.step(75)
    time = 0
    attached = true
    sync()
  }
  init()
  function setPause(next) {
    paused = next
    pause.textContent = next ? 'Продолжить' : 'Пауза'
  }
  slider('Нагрузка', 0, 20, 1, load, ' Н', n => {
    load = n
    sheet.load(mid, [0, -load, 0])
    setPause(false)
  }).id = 'load'
  slider('Высота центра шара', 0.75, 1.46, 0.01, lift, ' м', n => {
    lift = n
    ball.position.y = lift
    sheet.sphere(0, [0, lift, 0], 0.753)
    setPause(false)
  }).id = 'lift'
  const release = action('Освободить углы', () => {
    if (attached) {
      for (const id of corners) sheet.release(id)
      attached = false
    } else init()
    release.textContent = attached ? 'Освободить углы' : 'Закрепить заново'
    setPause(false)
  })
  release.id = 'release'
  const pause = button(paused ? 'Продолжить' : 'Пауза', () => setPause(!paused))
  pause.id = 'pause'
  return {
    view: { center: [0, 1.18, 0], distance: 8.05, fit: 1.16, yaw: 0.56, pitch: 0.52 },
    shadows: true,
    active: () => !paused,
    update(dt) {
      if (paused) return false
      time += dt
      const steps = Math.floor(time * 60)
      if (!steps) return false
      time -= steps / 60
      sheet.step(steps)
      sync()
      return true
    },
    dispose() {
      sheet.dispose()
      w.dispose()
    },
  }
}
