import { readSplats, createSplatCloud } from '@veyra-lang/engine/splats'
import { RGB, Vec3, Quat } from '@veyra-lang/engine/render'
const { sin, cos, sqrt, pow, PI } = Math
const tau = PI * 2
function jellyfish() {
  const count = 65536
  const positions = new Float32Array(count * 3),
    rotations = new Float32Array(count * 4)
  const colors = new Float32Array(count * 4),
    scales = new Float32Array(count * 3)
  let seed = 146,
    n = 0
  const noise = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const mix = (a, b, k) => a.map((v, i) => v * (1 - k) + b[i] * k)
  const light = [0.84, 1, 1],
    sea = [0.04, 0.46, 0.8],
    teal = [0.16, 0.96, 0.94],
    violet = [0.5, 0.26, 0.92],
    rose = [1, 0.33, 0.55],
    gold = [1, 0.76, 0.39]
  const q = new Quat(),
    tangent = new Vec3(),
    up = new Vec3(0, 1, 0)
  function point(x, y, z, color, alpha, radius, length = radius, axis = null) {
    positions.set([x, y, z], 3 * n)
    scales.set([radius, length, radius], 3 * n)
    if (axis)
      q.setFromUnitVectors(up, tangent.fromArray(axis).normalize()).toArray(rotations, 4 * n)
    else rotations[4 * n + 3] = 1
    colors.set([...color, alpha], 4 * n)
    n++
  }
  function bell(a, t) {
    const wave = sin(16 * a + 0.5 * sin(t * 3))
    const hem = pow(t, 7)
    const r = 1.44 * sin(t * 1.88) * (1 + 0.028 * wave * t + 0.031 * hem * sin(32 * a))
    const y = 1.98 + 1.11 * (cos(t * 1.88) - 1) + hem * (0.091 * wave + 0.025 * cos(32 * a))
    return [r * cos(a), y, r * sin(a)]
  }
  // A translucent umbrella, radial canals and thousands of inset cells.
  for (let j = 0; j < 21400; j++) {
    const a = tau * noise(),
      t = sqrt(noise())
    const [x, y, z] = bell(a, t)
    const rim = pow(t, 6),
      spec = pow(Math.max(0, sin(a + 0.2)), 4)
    const side = 0.5 + 0.5 * cos(8 * a + sin(t * 3.0))
    const hue = mix(mix(sea, violet, 0.45 * (1 - side)), teal, 0.22 + 0.48 * spec + 0.23 * rim)
    const r = 0.011 + noise() * 0.018
    const c = noise() < 0.085 ? light : hue
    point(x, y, z, c, 0.055 + noise() * 0.23 + 0.14 * rim, r, r * (1.4 + 0.45 * noise()), [
      sin(a),
      0,
      -cos(a),
    ])
  }
  for (let j = 0; j < 16; j++) {
    for (let k = 0; k < 151; k++) {
      const t = (k + 1) / 151
      const a = (tau * j) / 16 + 0.035 * sin(t * 6 + j * 0.5) + 0.11 * t
      const [x, y, z] = bell(a, t)
      const c = mix(j % 2 ? rose : teal, light, 0.2 + t * 0.6)
      point(x, y + 0.006, z, c, 0.28 + noise() * 0.4, 0.009 + 0.006 * noise())
      if (k % 4 === 0) point(x, y, z, c, 0.08, 0.048)
    }
  }
  for (let i = 0; i < 2304; i++) {
    const a = (tau * i) / 2304
    const [x, y, z] = bell(a, 1)
    point(x, y, z, mix(light, teal, noise()), 0.64, 0.008 + 0.007 * noise())
    if (i % 4 === 0) point(x, y, z, teal, 0.11, 0.057)
  }
  for (let k = 0; k < 4700; k++) {
    const a = noise() * tau,
      t = noise()
    const r = (0.19 + 0.6 * t) * (0.71 + 0.28 * cos(4 * a)) + 0.055 * noise()
    const y = 1.45 - 0.82 * t + 0.075 * noise()
    point(
      r * cos(a),
      y,
      r * sin(a),
      mix(rose, gold, noise()),
      0.085 + noise() * 0.16,
      0.018 + noise() * 0.026,
    )
  }
  // Soft folds around the mouth, each with a pale scalloped edge.
  for (let arm = 0; arm < 8; arm++) {
    const a = (arm * tau) / 8
    for (let k = 0; k < 1940; k++) {
      const t = noise(),
        s = noise() * 2 - 1
      const radius = 0.23 + 0.1 * cos(t * 12.5 + arm) + 0.1 * t
      const angle = a + t * 4.7 + 0.17 * sin(t * 9 + arm)
      const bend = 1 - t * 0.72
      const ribbon = s * (0.105 + 0.055 * sin(31 * t + arm)) * bend
      const twist = angle + sin(21 * t + arm) * 1.02 + t * 5
      const x = radius * cos(angle) + ribbon * cos(twist) + 0.15 * sin(t * 6) - 0.18 * t
      const z = radius * sin(angle) + ribbon * sin(twist) + 0.22 * cos(t * 5) * t
      const y = 0.79 - t * (1.9 + 0.48 * sin(arm * 1.3) + 0.64) + 0.041 * cos(s * 4 + t * 8 + arm)
      const hue = mix(arm % 3 === 0 ? teal : rose, gold, 0.4 + 0.4 * sin(t * 8 + arm))
      point(
        x,
        y,
        z,
        Math.abs(s) > 0.83 ? mix(hue, light, 0.76) : hue,
        0.15 + 0.48 * Math.abs(s),
        0.011 + 0.006 * noise(),
        0.023,
      )
    }
  }
  // Fine marginal tentacles with different lengths and phases.
  for (let arm = 0; arm < 64; arm++) {
    const a = (arm * tau) / 64
    const [sx, sy, sz] = bell(a, 1)
    const length = 1.14 + 1.94 * noise()
    const bend = 0.08 + 0.16 * noise()
    const color = arm % 5 === 0 ? gold : arm % 3 === 0 ? rose : teal
    for (let k = 0; k < 214; k++) {
      const t = k / 214
      const span = 1 - 0.42 * t + 0.051 * sin(9 * t + a * 4)
      const x = sx * span + bend * t * sin(12 * t + arm) - 0.3 * t
      const z = sz * span + 0.16 * t * cos(9 * t + a) + 0.1 * sin(7 * t) * t
      const y = sy - length * t
      point(
        x,
        y,
        z,
        mix(color, light, 0.26 * noise()),
        (0.33 + 0.46 * noise()) * (1 - t * 0.67),
        (0.005 + 0.005 * noise()) * (1 - t * 0.46),
        length / 112,
      )
    }
  }
  while (n < count) {
    if (n < 63900) {
      const a = tau * noise(),
        t = pow(noise(), 0.47)
      const [x, y, z] = bell(a, t)
      point(x, y, z, mix(teal, light, noise()), 0.11 + noise() * 0.65, 0.005 + noise() ** 4 * 0.024)
    } else {
      const r = 2.18 + noise() * 3.6,
        a = tau * noise()
      point(
        r * cos(a),
        r * sin(a),
        noise() * 4 - 2.4,
        mix(teal, violet, noise()),
        0.1 + noise() * 0.37,
        0.004 + 0.009 * noise(),
      )
    }
  }
  return { positions, scales, rotations, colors }
}

function fit(data) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < data.positions.length; i++) {
    const j = i % 3
    lo[j] = Math.min(lo[j], data.positions[i] - 2 * data.scales[i])
    hi[j] = Math.max(hi[j], data.positions[i] + 2 * data.scales[i])
  }
  const centre = lo.map((x, i) => (x + hi[i]) * 0.5)
  const size = Math.max(1e-8, ...hi.map((x, i) => x - lo[i]))
  const scale = 3.9 / size
  for (let i = 0; i < data.positions.length; i++) {
    data.positions[i] = (data.positions[i] - centre[i % 3]) * scale
    data.scales[i] *= scale
  }
  return data
}
export function cloud(ui) {
  const { scene, info, action, button, fmt, measure, redraw, message } = ui
  const introduction = () =>
    info(
      'Проекция гауссиан',
      'Медуза',
      'Купол, каналы и нити собраны из полупрозрачных эллипсоидов. Поверните камеру, чтобы увидеть, как они перекрывают друг друга.',
      'Можно открыть свой .splat или двоичный .ply до 128 МиБ и 524 288 точек. Цвет берётся из базового слоя. Файл остаётся на устройстве.',
    )
  introduction()
  const view = {
    center: [0, -0.15, 0],
    distance: 7.75,
    yaw: -0.24,
    pitch: 0.055,
    turn: 0,
    fit: 0.94,
  }
  scene.background = new RGB(0x041425)
  let model,
    spinning = false,
    current = true,
    request = 0
  const count = measure('Гауссианы'),
    memory = measure('Буферы CPU'),
    sorting = measure('Сортировки')
  function place(data, title, isDemo) {
    const fresh = createSplatCloud(data)
    model?.dispose()
    model = fresh
    model.mesh.rotation.z = isDemo ? -0.18 : 0
    scene.add(model.mesh)
    count(fmt(model.count))
    memory(fmt(model.bytes / (1 << 20), 2) + ' МиБ')
    ui.title(title)
    view.turn = 0
    view.center[1] = isDemo ? -0.15 : 0
    message('')
    redraw()
  }
  function reset() {
    request++
    place(jellyfish(), 'Медуза', true)
    ui.home()
  }
  const spin = action('Включить вращение', b => {
    spinning = !spinning
    b.textContent = spinning ? 'Остановить вращение' : 'Включить вращение'
    b.setAttribute('aria-pressed', String(spinning))
  })
  spin.id = 'spin'
  const file = document.createElement('input')
  file.type = 'file'
  file.accept = '.splat,.ply'
  file.hidden = true
  file.id = 'file'
  spin.parentNode.append(file)
  button('Открыть файл', () => file.click()).id = 'upload'
  file.onchange = async () => {
    const asset = file.files[0]
    file.value = ''
    if (!asset) return
    const id = ++request
    try {
      if (asset.size > 128 * 1024 * 1024) throw Error()
      const raw = await asset.arrayBuffer()
      if (!current || request !== id) return
      const data = readSplats(raw)
      place(fit(data), asset.name, false)
      ui.home()
      ui.info(
        'Проекция гауссиан',
        asset.name,
        'Перетаскивайте облако для поворота, меняйте масштаб колесом мыши или двумя пальцами.',
        'Координаты приведены к размеру сцены. Отображается основной цвет без высших сферических гармоник. Данные не отправляются в сеть.',
      )
      back.hidden = false
    } catch {
      if (current && request === id)
        message(
          'Файл не распознан. Проверьте формат, размер и наличие параметров масштаба, цвета и поворота. Предыдущая модель сохранена.',
        )
    }
  }
  const back = button('Вернуть медузу', () => {
    reset()
    back.hidden = true
    introduction()
  })
  back.id = 'back'
  back.hidden = true
  place(jellyfish(), 'Медуза', true)
  return {
    view,
    active: () => spinning,
    update(dt) {
      if (!spinning) return false
      view.turn += dt * 0.29
      return true
    },
    after() {
      sorting(fmt(model.sorts))
    },
    dispose() {
      current = false
      request++
      model.dispose()
    },
  }
}
