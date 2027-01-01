import { openRenderer } from '@veyra-lang/engine/render/device'
import { Perspective, Raycaster } from '@veyra-lang/engine/render'
import { createEmitter } from '@veyra-lang/engine/particles'
import { garden } from './world.mjs'

const $ = id => document.getElementById(id)
const text = (id, value) => {
  if ($(id).textContent !== String(value)) $(id).textContent = value
}
const fmt = (n, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d })
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const mode = {
  spring: {
    title: 'Северный вихрь',
    power: 5.6,
    gravity: 2.3,
    spin: 8.4,
    spread: 1.15,
    pull: 6.7,
    low: '#23aedf',
    high: '#88ffcb',
    lifetime: 2.4,
  },
  gold: {
    title: 'Золотой фонтан',
    power: 7.6,
    gravity: 9.3,
    spin: 0,
    spread: 2.15,
    pull: 1.5,
    low: '#ff6047',
    high: '#fff58d',
    lifetime: 2.15,
  },
  nova: {
    title: 'Лунные искры',
    power: 0.3,
    gravity: 1,
    spin: -1.5,
    spread: 2.38,
    pull: 3.4,
    low: '#8545ff',
    high: '#ff9cc7',
    lifetime: 2.55,
  },
}
const controls = [
  ['power', 'Начальная скорость', 0, 10, 0.1, ' м/с'],
  ['gravity', 'Гравитация', 0, 15, 0.1, ' м/с²'],
  ['spin', 'Вращение', -9, 9, 0.1, ' м/с²'],
  ['pull', 'Притяжение', -3, 10, 0.1, ' м/с²'],
  ['spread', 'Разброс', 0, 5, 0.01, ' м/с'],
]
const allowed = [4096, 16384, 65536, 262144]
let toast
function note(s) {
  text('message', s)
  clearTimeout(toast)
  toast = setTimeout(() => text('message', ''), 4000)
}
function download(data, filename) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 15000)
}
async function start() {
  const stage = $('stage')
  const params = new URL(location.href).searchParams
  const renderer = await openRenderer(stage, {
    shadows: true,
    antialias: true,
    backend: params.get('api') === 'webgl2' ? 'webgl2' : 'auto',
    onChange: () => note('Сцена перешла на WebGL 2. Частицы запущены заново.'),
  })
  const camera = new Perspective(38, 1, 0.13, 120),
    caster = new Raycaster()
  const world = garden()
  let active = 'spring',
    chosen = 16384,
    values,
    emitter
  let running = !matchMedia('(prefers-reduced-motion: reduce)').matches,
    raf = 0,
    previous = 0,
    carry = 0,
    frames = 0,
    begin = 0
  let yaw = 0,
    pitch = 0.25,
    distance = 1,
    orbit = false,
    press,
    dirty = true,
    resetPending = false,
    warm = 0,
    fresh = false
  function request() {
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame)
  }
  function refresh() {
    dirty = true
    request()
  }
  function options() {
    const { x, y, low, high, spin, power, pull, gravity, spread } = values
    const size = { spring: 0.014, gold: 0.018, nova: 0.021 }[active] * (16384 / chosen) ** 0.24
    const opacity = clamp(
      { spring: 0.31, gold: 0.64, nova: 0.86 }[active] * (16384 / chosen) ** 0.48,
      0.09,
      1,
    )
    return {
      origin: [x, y, 0],
      velocity: [0, power, 0],
      gravity: [0, -gravity, 0],
      center: [x, Math.max(1.65, y + 1.1), 0],
      radius: 0.125,
      streak: active === 'nova' ? 0.006 : 0.018,
      spread,
      drag: 0.45,
      pull,
      spin,
      floor: 0.38,
      bounce: 0.42,
      low,
      high,
      size,
      opacity,
    }
  }
  function full() {
    return {
      count: chosen,
      nozzles: { spring: 3, gold: 12, nova: 0 }[active],
      lifetime: mode[active].lifetime,
      seed: 18621,
      ...options(),
    }
  }
  function setEmitter() {
    emitter?.dispose()
    emitter = createEmitter(renderer, full())
    world.scene.add(emitter.node)
    fresh = true
    resetPending = true
    document.body.dataset.primed = 'false'
    text('memory', fmt((emitter.capacity * 48) / 1024) + ' КиБ')
    $('stats').textContent = ''
    carry = 0
    previous = 0
    frames = 0
    begin = 0
    refresh()
  }
  function source() {
    world.move(values.x, values.y, 0, values.high)
    stage.dataset.x = values.x.toFixed(2)
    stage.dataset.y = values.y.toFixed(2)
  }
  function modify() {
    source()
    emitter.configure(options())
    if (!running) {
      resetPending = true
      document.body.dataset.primed = 'false'
    }
    $('stats').textContent = ''
    refresh()
  }
  function populate() {
    text('name', mode[active].title)
    for (const b of document.querySelectorAll('[data-mode]'))
      b.setAttribute('aria-pressed', String(b.dataset.mode === active))
    for (const [key, , , , , unit] of controls) {
      $(key).value = values[key]
      text(key + '-value', fmt(values[key], 2) + unit)
    }
    $('total').value = chosen
    $('low').value = values.low
    $('high').value = values.high
    $('blend').style.background = 'linear-gradient(90deg,' + values.low + ',' + values.high + ')'
    source()
  }
  function choose(key) {
    active = key
    values = { ...mode[key], x: 0, y: active === 'nova' ? 1.85 : 0.82 }
    populate()
    setEmitter()
  }
  function resize() {
    const w = Math.max(stage.clientWidth, 1),
      h = Math.max(stage.clientHeight, 1)
    const scale = Math.min(2, devicePixelRatio, Math.sqrt(1740000 / (w * h)))
    renderer.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
    camera.aspect = w / h
    refresh()
  }
  function aim() {
    const r =
      distance * 11.2 * Math.max(1, 1.12 / camera.aspect, stage.clientHeight < 370 ? 1.19 : 1)
    const center = 1.87
    camera.position.set(
      r * Math.sin(yaw) * Math.cos(pitch),
      center + r * Math.sin(pitch),
      r * Math.cos(yaw) * Math.cos(pitch),
    )
    camera.lookAt(0, center, 0)
    camera.updateProjectionMatrix()
    world.scene.fog.near = r + 2.6
    world.scene.fog.far = r + 21
  }
  function frame(time) {
    raf = 0
    if (document.hidden) return
    if (resetPending) {
      if (!fresh) emitter.reset()
      fresh = false
      warm = Math.ceil(mode[active].lifetime * 120) + 8
      $('warm').max = warm
      resetPending = false
    }
    if (warm) {
      const limit = emitter.backend === 'webgpu' ? 12582912 : 1048576
      const n = Math.min(warm, Math.max(1, Math.floor(limit / chosen)))
      emitter.step(n)
      warm -= n
      $('warm').value = $('warm').max - warm
      $('warm').hidden = !warm
      document.body.dataset.primed = String(!warm)
      dirty = true
      previous = carry = frames = begin = 0
    } else if (running && previous) {
      carry += Math.max(0, Math.min(8, (time - previous) * 0.12))
      const ticks = Math.floor(carry)
      if (ticks) emitter.step(ticks)
      carry -= ticks
    }
    if (dirty || running) {
      aim()
      world.animate(emitter.tick / 120, camera)
      const stats = renderer.render(world.scene, camera)
      text('draws', fmt(stats.calls + stats.shadowCalls))
      text('tick', fmt(emitter.tick))
      text('backend', emitter.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2 · Wasm')
      if (!begin) begin = time
      if (running && time - begin >= 650) {
        text('speed', fmt((frames * 1000) / (time - begin)))
        frames = 0
        begin = time
      }
      frames++
      previous = time
      dirty = false
      document.body.dataset.ready = 'true'
      $('loading').hidden = true
    }
    if (running || warm) request()
  }
  function playback(next) {
    running = next
    previous = carry = frames = begin = 0
    text('speed', running ? '…' : 'Ⅱ')
    text('unit', running ? 'кадр/с' : 'пауза')
    $('pause').setAttribute('aria-label', running ? 'Пауза' : 'Продолжить')
    $('pause').title = running ? 'Пауза' : 'Продолжить'
    $('playIcon').setAttribute('d', running ? 'M8 5v14M16 5v14' : 'M7 5l11 7-11 7Z')
    refresh()
  }
  for (const [key, title, min, max, step, unit] of controls) {
    const label = document.createElement('label'),
      top = document.createElement('div'),
      meter = document.createElement('output'),
      input = document.createElement('input')
    top.className = 'adjust'
    meter.id = key + '-value'
    meter.setAttribute('for', key)
    input.type = 'range'
    input.min = min
    input.max = max
    input.step = step
    input.id = key
    input.setAttribute('aria-label', title)
    top.append(document.createTextNode(title), meter)
    label.append(top, input)
    $('tune').append(label)
    input.oninput = () => {
      values[key] = input.valueAsNumber
      text(meter.id, fmt(values[key], 2) + unit)
      modify()
    }
  }
  for (const key of ['low', 'high'])
    $(key).oninput = () => {
      values[key] = $(key).value
      $('blend').style.background = 'linear-gradient(90deg,' + values.low + ',' + values.high + ')'
      modify()
    }
  function move(x, y) {
    values.x = clamp(x, -2.1, 2.1)
    values.y = clamp(y, 0.65, 3.7)
    modify()
  }
  function track(x, y) {
    const r = stage.getBoundingClientRect()
    const ray = caster.setFromCamera(
      { x: (2 * (x - r.left)) / r.width - 1, y: 1 - (2 * (y - r.top)) / r.height },
      camera,
    ).ray
    if (Math.abs(ray.direction.z) < 1e-4) return
    const pos = ray.at(-ray.origin.z / ray.direction.z)
    move(pos.x, pos.y)
  }
  function turn(dx, dy) {
    yaw = clamp(yaw - dx, -1.24, 1.24)
    pitch = clamp(pitch + dy, 0.04, 1.21)
    refresh()
  }
  stage.oncontextmenu = e => e.preventDefault()
  stage.onpointerdown = e => {
    if (press) return
    e.preventDefault()
    stage.focus({ preventScroll: true })
    stage.setPointerCapture(e.pointerId)
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, rotate: orbit || e.button === 2 }
    if (!press.rotate) track(e.clientX, e.clientY)
  }
  stage.onpointermove = e => {
    if (press?.id !== e.pointerId) return
    if (press.rotate) {
      turn((e.clientX - press.x) * 0.007, (e.clientY - press.y) * 0.006)
      press.x = e.clientX
      press.y = e.clientY
    } else track(e.clientX, e.clientY)
  }
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stage.addEventListener(ev, e => {
      if (press?.id === e.pointerId) press = null
    })
  stage.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      distance = clamp(distance * Math.exp(clamp(e.deltaY, -110, 110) * 0.002), 0.62, 1.4)
      refresh()
    },
    { passive: false },
  )
  stage.onkeydown = e => {
    if (e.code === 'Space') {
      e.preventDefault()
      playback(!running)
      return
    }
    if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const x = e.key === 'ArrowLeft' ? -0.16 : e.key === 'ArrowRight' ? 0.16 : 0,
      y = e.key === 'ArrowDown' ? -0.16 : e.key === 'ArrowUp' ? 0.16 : 0
    if (e.shiftKey || orbit) turn(x, y)
    else move(values.x + x, values.y + y)
  }
  $('mode').onclick = () => {
    orbit = !orbit
    $('mode').setAttribute('aria-pressed', String(orbit))
    stage.classList.toggle('orbit', orbit)
    text('tip', orbit ? 'Потяните сцену для поворота' : 'Потяните источник света')
  }
  $('pause').onclick = () => playback(!running)
  $('home').onclick = () => {
    yaw = 0
    pitch = 0.25
    distance = 1
    move(0, active === 'nova' ? 1.85 : 0.82)
  }
  $('probe').onclick = async () => {
    const current = emitter,
      tick = current.tick
    $('probe').disabled = true
    try {
      const row = await current.read(0, 64, ['vx', 'vy', 'vz'])
      if (current !== emitter) return
      let sum = 0,
        peak = 0
      for (let i = 0; i < 64; i++) {
        const speed = Math.hypot(row.vx[i], row.vy[i], row.vz[i])
        sum += speed
        peak = Math.max(peak, speed)
      }
      text(
        'stats',
        'Шаг ' +
          fmt(tick) +
          ' · первые 64 частицы. Средняя скорость ' +
          fmt(sum / 64, 2) +
          ' м/с, максимум ' +
          fmt(peak, 2) +
          ' м/с.',
      )
    } catch {
      if (current === emitter) note('Сделайте повторное измерение.')
    } finally {
      $('probe').disabled = false
    }
  }
  $('photo').onclick = async () => {
    const b = $('photo')
    b.disabled = true
    try {
      const cap = await renderer.capture(world.scene, camera)
      const canvas = document.createElement('canvas')
      canvas.width = cap.width
      canvas.height = cap.height
      const ctx = canvas.getContext('2d')
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(cap.pixels.buffer), cap.width, cap.height),
        0,
        0,
      )
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw Error()
      download(blob, 'Veyra-garden.png')
    } catch {
      note('Не удалось сохранить кадр.')
    } finally {
      b.disabled = false
    }
  }
  $('total').onchange = () => {
    chosen = Number($('total').value)
    setEmitter()
  }
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => choose(b.dataset.mode)
  $('clear').onclick = () => choose(active)
  $('save').onclick = () =>
    download(
      new Blob(
        [JSON.stringify({ format: 'veyra.emitter.1', preset: active, emitter: full() }, null, 2)],
        { type: 'application/json' },
      ),
      'garden.json',
    )
  $('load').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const file = $('file').files[0]
    $('file').value = ''
    if (!file) return
    try {
      if (file.size > 16384) throw Error()
      const { format, preset, emitter: data } = JSON.parse(await file.text())
      if (
        format !== 'veyra.emitter.1' ||
        typeof preset !== 'string' ||
        !Object.hasOwn(mode, preset) ||
        !allowed.includes(data.count)
      )
        throw Error()
      const v = {
        x: data.origin[0],
        y: data.origin[1],
        low: data.low,
        high: data.high,
        spin: data.spin,
        pull: data.pull,
        power: data.velocity[1],
        spread: data.spread,
        gravity: -data.gravity[1],
      }
      const inRange = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
      if (
        typeof data.gravity[1] !== 'number' ||
        !inRange(v.x, -2.1, 2.1) ||
        !inRange(v.y, 0.65, 3.7) ||
        ![v.low, v.high].every(c => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c)) ||
        !controls.every(([k, , min, max]) => inRange(v[k], min, max))
      )
        throw Error()
      active = preset
      chosen = data.count
      values = v
      populate()
      setEmitter()
      note('Настройки загружены.')
    } catch {
      note('Выберите файл JSON, сохранённый в «Саду огней».')
    }
  }
  new ResizeObserver(resize).observe(stage)
  document.addEventListener('visibilitychange', () => {
    previous = begin = frames = 0
    if (!document.hidden) refresh()
  })
  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      cancelAnimationFrame(raf)
      renderer.dispose()
    }
  })
  resize()
  choose(active)
  playback(running)
}
start().catch(e => {
  text(
    'loading',
    'Для сада нужен WebGL 2 или WebGPU. Обновите страницу и проверьте аппаратное ускорение.',
  )
  console.error(e)
})
