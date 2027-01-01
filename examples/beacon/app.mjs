import { darkroom } from './photo.mjs'
import { wakeControl } from './wake.mjs'
import { choices, aim } from './camera.mjs'
import { Perspective, FrameProfiler } from '@veyra-lang/engine/render'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { createWorld } from './world.mjs'

const by = id => document.getElementById(id)
const text = (id, value) => (by(id).textContent = value)
const fmt = (n, places = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: places })
const clip = (x, a, b) => Math.max(a, Math.min(b, x))
const prompt = 'Нажмите на воду, чтобы отправить катер'
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const viewport = by('world')
const panel = by('panel')
function details(title, markup) {
  text('title', title)
  by('details').innerHTML = markup
  if (!panel.open) panel.showModal()
}
by('close').onclick = () => panel.close()
by('help').onclick = () =>
  details(
    'Управление',
    '<p>Потяните сцену для поворота. Колесо мыши и жест двумя пальцами меняют масштаб. Также работают стрелки, плюс и минус.</p><p>Нажмите на свободную воду, чтобы проложить маршрут. Берег и причалы закрыты для катера. Для возврата к автоматическому маршруту нажмите «Вернуть автопилот».</p><p>Кнопка динамика включает звук катера. Приблизьтесь или разверните камеру, чтобы услышать, как меняются расстояние и направление. Кнопка фотоаппарата или клавиша P открывает фоторежим. Нажмите на нужное место в кадре, чтобы сфокусироваться. Пробел ставит сцену на паузу. Клавиши 1–4 меняют ракурс. В режиме сравнения движок рисует одну и ту же сцену двумя способами и проверяет пиксели.</p>',
  )

async function start() {
  const api = new URL(location.href).searchParams.get('api')
  const profile = new FrameProfiler(64)
  const view = await openRenderer(viewport, {
    profile,
    shadows: true,
    antialias: true,
    backend: ['webgl2', 'webgpu'].includes(api) ? api : 'auto',
  })
  const world = createWorld()
  const camera = new Perspective(37, 1, 0.13, 200)
  const scene = world.scene
  const wake = wakeControl(camera, world, by('sound'), message => text('hint', message))
  const syncWake = () => wake.activity(!hidden && !measuring && playing && !panel.open)
  let playing = !reduced.matches,
    cameraMode = 'bay',
    measuring = false,
    hidden = false
  panel.addEventListener('close', syncWake)
  let yaw = 0,
    pitch = 0.4,
    distance = 32,
    x = 0,
    y = 2.1,
    z = 0,
    last = 0,
    logical = 0
  let t0 = 0,
    frames = 0,
    raf,
    needsFrame = true,
    pointer = null
  const touches = new Map()
  let portrait = viewport.clientWidth < viewport.clientHeight
  const choose = key => {
    cameraMode = key
    const choice = choices.find(c => c[0] === key)
    ;[, x, y, z, yaw, pitch, distance] = choice
    if (portrait) {
      if (key === 'bay') {
        x = 0.7
        y = 2.4
        pitch = 0.48
        distance = 39
      }
      if (key === 'tower') distance = 20
      if (key === 'map') distance = 47
    }
    for (const b of document.querySelectorAll('[data-view]'))
      b.setAttribute('aria-pressed', String(b.dataset.view === key))
    needsFrame = true
  }
  function resize() {
    if (measuring) return
    const w = Math.max(1, viewport.clientWidth),
      h = Math.max(1, viewport.clientHeight)
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(2350000 / (w * h)))
    view.setSize(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)))
    camera.aspect = w / h
    if (portrait !== w < h) {
      portrait = w < h
      choose(cameraMode)
    }
    camera.fov = portrait ? 47 : 37
    camera.updateProjectionMatrix()
    text('size', view.canvas.width + ' × ' + view.canvas.height)
    needsFrame = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(viewport)
  function update() {
    const boat = world.boat.position
    const cx = cameraMode === 'boat' ? boat.x : x,
      cz = cameraMode === 'boat' ? boat.z : z
    aim(camera, scene, cx, y, cz, yaw, pitch, distance)
    wake.update()
    const r = view.render(scene, camera)
    const calls = fmt(r.calls + r.shadowCalls),
      triangles = fmt(r.triangles + r.shadowTriangles)
    if (by('calls').textContent !== calls) text('calls', calls)
    if (by('faces').textContent !== triangles) text('faces', triangles)
    const label =
      (view.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2') +
      '  ·  ' +
      fmt(world.stats.meshes) +
      ' деталей'
    if (by('api').textContent !== label) text('api', label)
    needsFrame = false
    return r
  }
  function loop(now) {
    if (hidden) return
    const dt = last ? Math.min(0.08, (now - last) / 1000) : 0
    last = now
    syncWake()
    if (!measuring && !panel.open && playing) {
      logical += dt
      while (logical >= 1 / 60) {
        world.tick(1 / 60)
        logical -= 1 / 60
      }
      needsFrame = true
      frames++
      if (!t0) t0 = now
      if (now - t0 > 600) {
        text('fps', fmt((1000 * (frames - 1)) / (now - t0)))
        t0 = now
        frames = 1
      }
    } else {
      t0 = frames = 0
    }
    if (!measuring && needsFrame) update()
    raf = requestAnimationFrame(loop)
  }
  function play(enabled) {
    playing = enabled
    syncWake()
    by('pause').setAttribute('aria-label', playing ? 'Пауза' : 'Продолжить')
    by('pause').setAttribute('aria-pressed', String(!playing))
    by('play').setAttribute('d', playing ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 2v16l13-8z')
    text('fps', playing ? '…' : 'Пауза')
    text('hint', playing ? prompt : 'Камеру можно двигать и на паузе')
  }
  function zoom(f) {
    if (measuring) return
    distance = clip(f * distance, 8, 66)
    needsFrame = true
  }
  function rotate(dx, dy) {
    yaw -= dx * 0.0055
    pitch = clip(pitch + dy * 0.004, 0.135, 1.52)
    needsFrame = true
  }
  function gap() {
    const [a, b] = [...touches.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  viewport.onpointerdown = e => {
    if (e.button !== 0 || measuring) return
    viewport.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    pointer = touches.size === 1 ? { x: e.clientX, y: e.clientY } : null
  }
  viewport.onpointermove = e => {
    const last = touches.get(e.pointerId)
    if (!last) return
    const was = gap()
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touches.size > 1) {
      if (was > 6 && gap() > 6) zoom(was / gap())
      return
    }
    if (pointer && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 5) return
    pointer = null
    rotate(e.clientX - last.x, e.clientY - last.y)
  }
  viewport.onpointerup = e => {
    if (!touches.delete(e.pointerId)) return
    if (!pointer || touches.size || measuring) return
    pointer = null
    const r = viewport.getBoundingClientRect()
    if (
      world.navigate(
        camera,
        ((e.clientX - r.left) * 2) / r.width - 1,
        1 - ((e.clientY - r.top) * 2) / r.height,
      )
    ) {
      play(true)
      text('hint', 'Маршрут проложен. Можно выбрать другую точку.')
      by('route').hidden = false
    } else text('hint', 'Выберите открытую воду в пределах бухты')
  }
  viewport.onpointercancel = viewport.onlostpointercapture = e => {
    if (touches.delete(e.pointerId)) pointer = null
  }
  viewport.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      zoom(Math.exp(clip(e.deltaY * 0.001, -0.4, 0.4)))
    },
    { passive: false },
  )
  by('route').onclick = () => {
    world.resumeRoute()
    play(true)
    by('route').hidden = true
  }
  by('closer').onclick = () => zoom(0.79)
  by('away').onclick = () => zoom(1 / 0.79)
  by('reset').onclick = () => choose('bay')
  by('pause').onclick = () => play(!playing)
  for (const button of document.querySelectorAll('[data-view]'))
    button.onclick = () => choose(button.dataset.view)
  by('batch').onclick = () => {
    world.toggle(!world.grouped)
    by('batch').setAttribute('aria-checked', String(world.grouped))
    needsFrame = true
    t0 = frames = 0
  }
  document.addEventListener('keydown', e => {
    if (panel.open || measuring || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'KeyP' && !e.repeat) by('photo').click()
    else if (e.key === ' ' && e.target.tagName !== 'BUTTON') play(!playing)
    else if (e.key === '+' || e.key === '=') zoom(0.9)
    else if (e.key === '-') zoom(1.1)
    else if (e.key === 'ArrowLeft') rotate(-18, 0)
    else if (e.key === 'ArrowRight') rotate(18, 0)
    else if (e.key === 'ArrowUp') rotate(0, 18)
    else if (e.key === 'ArrowDown') rotate(0, -18)
    else if (/^[1-4]$/.test(e.key)) choose(choices[+e.key - 1][0])
    else return
    e.preventDefault()
  })
  by('photo').onclick = async () => {
    if (measuring || panel.open) return
    measuring = true
    pointer = null
    touches.clear()
    syncWake()
    try {
      update()
      await darkroom(view, world, camera, distance, cameraMode)
    } catch {
      details(
        'Не удалось открыть фоторежим',
        '<p>Проверьте доступ к графике и попробуйте ещё раз.</p>',
      )
    } finally {
      measuring = false
      last = t0 = frames = 0
      resize()
      syncWake()
    }
  }
  by('measure').onclick = async () => {
    if (measuring) return
    measuring = true
    syncWake()
    const grouped = world.grouped
    const controls = [...document.querySelectorAll('header button, main button, footer button')]
    for (const button of controls) button.disabled = true
    try {
      text('hint', 'Сравниваем кадры с одной и той же камеры…')
      const cases = [false, true].map(enabled => ({ enabled, times: [], ids: [] }))
      const pause = () => new Promise(r => requestAnimationFrame(r))
      await pause()
      update()
      for (let j = 0; j < 9; j++) {
        for (let i = 0; i < 2; i++) {
          const c = cases[(i + j) % 2]
          world.toggle(c.enabled)
          const start = performance.now()
          const state = view.render(scene, camera)
          if (j > 1) {
            c.times.push(performance.now() - start)
            c.ids.push(profile.latest)
          }
          await view.waitForGPU()
          c.calls = state.calls + state.shadowCalls
          c.tris = state.triangles + state.shadowTriangles
        }
        await pause()
      }
      for (const c of cases) {
        world.toggle(c.enabled)
        c.frame = await view.capture(scene, camera)
        c.ms = c.times.sort((a, b) => a - b)[3]
      }
      for (const c of cases) {
        const gpu = c.ids
          .map(id => profile.sample(id)?.gpu)
          .filter(Number.isFinite)
          .sort((a, b) => a - b)
        if (gpu.length >= 4) c.gpu = gpu[Math.ceil(gpu.length * 0.5) - 1]
        c.gpuCount = gpu.length
      }
      const [a, b] = cases
      const timed = a.gpu !== undefined && b.gpu !== undefined
      if (a.frame.width !== b.frame.width || a.frame.height !== b.frame.height)
        throw Error('Размер окна изменился. Повторите сравнение.')
      const p = a.frame.pixels,
        q = b.frame.pixels
      let changed = 0,
        peak = 0
      for (let i = 0; i < p.length; i += 4) {
        const delta = Math.max(
          Math.abs(p[i] - q[i]),
          Math.abs(p[i + 1] - q[i + 1]),
          Math.abs(p[i + 2] - q[i + 2]),
        )
        if (delta) changed++
        peak = Math.max(peak, delta)
      }
      const ms = n => (n === 0 ? '&lt;1' : fmt(n, 2))
      details(
        'Один кадр, два режима',
        '<table><thead><tr><th>Метрика</th><th>По одному</th><th>Группы</th></tr></thead><tbody>' +
          '<tr><th>Вызовы</th><td>' +
          fmt(a.calls) +
          '</td><td>' +
          fmt(b.calls) +
          '</td></tr>' +
          '<tr><th>Треугольники</th><td>' +
          fmt(a.tris) +
          '</td><td>' +
          fmt(b.tris) +
          '</td></tr>' +
          '<tr><th>CPU, мс</th><td>' +
          ms(a.ms) +
          '</td><td>' +
          ms(b.ms) +
          '</td></tr>' +
          (timed
            ? '<tr><th>GPU, мс</th><td>' + ms(a.gpu) + '</td><td>' + ms(b.gpu) + '</td></tr>'
            : '') +
          '</tbody></table>' +
          '<p><strong>Сокращение вызовов ×' +
          fmt(a.calls / b.calls, 1) +
          '</strong></p><p>Различия в цвете у ' +
          fmt(changed) +
          ' из ' +
          fmt(p.length / 4) +
          ' пикселей. Максимальная разница в канале ' +
          peak +
          ' из 255. Объекты за краем кадра могут попасть в отрисовку вместе с видимой частью группы.</p>' +
          '<p>CPU показывает медиану семи вызовов рендера после прогрева. Учитываются основной кадр и тени. Замер исключает ожидание видеокарты и построение групп.</p>' +
          (timed
            ? '<p>GPU показывает медиану времени отрисовки на видеокарте. Получено замеров по одному и в группах — ' +
              a.gpuCount +
              ' и ' +
              b.gpuCount +
              '. CPU и GPU работают параллельно.</p>'
            : '<p>Недостаточно показаний таймера GPU в этом браузере.</p>'),
      )
    } catch (e) {
      details('Не удалось сравнить', '<p>Проверьте размер окна и доступ к графике.</p>')
      console.error(e)
    } finally {
      world.toggle(grouped)
      for (const button of controls) button.disabled = false
      measuring = false
      resize()
      needsFrame = true
      text('hint', playing ? prompt : 'Камеру можно двигать и на паузе')
    }
  }
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden
    syncWake()
    last = t0 = frames = 0
    cancelAnimationFrame(raf)
    if (!hidden) raf = requestAnimationFrame(loop)
  })
  window.addEventListener('pagehide', e => {
    if (e.persisted) return
    hidden = true
    cancelAnimationFrame(raf)
    if (by('darkroom').open) by('darkroom').close()
    wake.dispose()
    observer.disconnect()
    view.dispose()
    world.dispose()
  })
  play(playing)
  choose('bay')
  resize()
  update()
  by('loading').hidden = true
  raf = requestAnimationFrame(loop)
}
start().catch(e => {
  console.error(e)
  text('loading', 'Не удалось открыть сцену. Нужна поддержка WebGPU или WebGL 2.')
})
