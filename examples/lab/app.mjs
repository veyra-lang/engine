import * as R from '@veyra-lang/engine/render'
import { cloud } from './cloud.mjs'
import { fabric } from './fabric.mjs'
import { vehicle } from './vehicle.mjs'
import { impact } from './impact.mjs'
import { light } from './light.mjs'
const gallery = { cloud, cloth: fabric, vehicle, impact, light }
const el = id => document.getElementById(id)
const set = (id, text) => {
  const node = el(id)
  if (node.textContent !== String(text)) node.textContent = text
}
const fmt = (v, d = 0) => v.toLocaleString('ru-RU', { maximumFractionDigits: d })
const canvas = el('view'),
  controls = el('controls'),
  metrics = el('metrics')
const clip = (x, a, b) => Math.max(a, Math.min(b, x))
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
function start() {
  const view = new R.Renderer({ canvas, antialias: true })
  const camera = new R.Perspective(40, 1, 0.05, 700)
  const center = new R.Vec3()
  let yaw = 0,
    pitch = 0,
    zoom = 1,
    dirty = true,
    clock = 0,
    pending = 0,
    current,
    live = true
  function request() {
    if (live && !pending && !document.hidden) pending = requestAnimationFrame(frame)
  }
  const redraw = () => {
    dirty = true
    request()
  }
  const pointers = new Map()
  const element = (tag, parent, label) => {
    const d = document.createElement(tag)
    if (label) d.textContent = label
    parent.append(d)
    return d
  }
  function button(label, run, parent = controls) {
    const b = element('button', parent, label)
    b.type = 'button'
    b.onclick = () => {
      run(b)
      redraw()
    }
    return b
  }
  function action(label, run) {
    const b = button(label, run)
    b.className = 'primary'
    return b
  }
  function choices(list, selected, choose) {
    const g = element('div', controls)
    g.className = 'group'
    const buttons = list.map(([key, label]) =>
      button(
        label,
        () => {
          select(key)
          choose(key)
        },
        g,
      ),
    )
    const select = k =>
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === k)))
    select(selected)
    return select
  }
  function slider(title, min, max, step, initial, unit, apply) {
    const label = element('label', controls),
      head = element('span', label, title),
      value = element('output', head)
    const input = element('input', label)
    input.type = 'range'
    input.min = min
    input.max = max
    input.step = step
    input.value = initial
    input.setAttribute('aria-label', title)
    const echo = () => {
      value.textContent = fmt(+input.value, 3) + unit
      input.setAttribute('aria-valuetext', value.textContent)
    }
    input.oninput = () => {
      echo()
      apply(+input.value)
      redraw()
    }
    echo()
    return input
  }
  function measure(title) {
    const group = element('div', metrics)
    element('dt', group, title)
    const dd = element('dd', group)
    return v => {
      if (dd.textContent !== String(v)) dd.textContent = v
    }
  }
  function info(type, title, about, tip) {
    set('type', type)
    set('title', title)
    set('about', about)
    set('tip', tip)
  }
  function home() {
    yaw = current.view.yaw ?? 0
    pitch = current.view.pitch ?? 0.25
    zoom = 1
    redraw()
  }
  const changeZoom = k => {
    zoom = clip(zoom * k, 0.18, 5)
    redraw()
  }
  const orbit = (x, y) => {
    yaw += x
    pitch = clip(pitch + y, -1.48, 1.48)
    redraw()
  }
  const resize = () => {
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1
    const density = Math.min(2, devicePixelRatio, Math.sqrt(2050000 / (w * h)))
    view.setSize(Math.round(w * density), Math.round(h * density), false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    redraw()
  }
  const viewport = new ResizeObserver(resize)
  viewport.observe(canvas)
  el('home').onclick = home
  el('out').onclick = () => changeZoom(1.2)
  el('in').onclick = () => changeZoom(1 / 1.2)
  const distance = () => {
    const [a, b] = pointers.values()
    return Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
  }
  canvas.onpointerdown = e => {
    if (e.button || pointers.size > 1) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  canvas.onpointermove = e => {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const before = pointers.size === 2 ? distance() : 0
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (before) changeZoom(before / distance())
    else orbit((prev.x - e.clientX) * 0.008, (e.clientY - prev.y) * 0.008)
  }
  canvas.onpointerup =
    canvas.onlostpointercapture =
    canvas.onpointercancel =
      e => pointers.delete(e.pointerId)
  canvas.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      changeZoom(Math.exp(clip(e.deltaY * 0.0012, -0.4, 0.4)))
    },
    { passive: false },
  )
  canvas.onkeydown = e => {
    const run = {
      ArrowLeft: () => orbit(0.12, 0),
      ArrowRight: () => orbit(-0.12, 0),
      ArrowUp: () => orbit(0, 0.12),
      ArrowDown: () => orbit(0, -0.12),
      '+': () => changeZoom(0.85),
      '-': () => changeZoom(1.15),
      Home: home,
    }[e.key]
    if (typeof run === 'function') {
      e.preventDefault()
      run()
    }
  }
  const chapter = () => {
    const page = Object.hasOwn(gallery, location.hash.slice(1)) ? location.hash.slice(1) : 'cloud'
    delete document.body.dataset.ready
    current?.dispose()
    controls.replaceChildren()
    metrics.replaceChildren()
    set('message', '')
    document.querySelectorAll('nav a').forEach(a => {
      if (a.hash === '#' + page) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    })
    document.body.dataset.scene = page
    document.querySelector('aside').scrollTop = 0
    window.scrollTo(0, 0)
    const scene = new R.Scene()
    current = gallery[page]({
      scene,
      info,
      button,
      action,
      choices,
      slider,
      measure,
      fmt,
      redraw,
      home,
      reduced,
      message: value => set('message', value),
      title: value => set('title', value),
    })
    current.scene = scene
    view.shadowMap.enabled = !!current.shadows
    home()
    resize()
    el('spinner').hidden = true
    clock = 0
  }
  function frame(time) {
    pending = 0
    if (!live) return
    const dt = clock ? Math.min((time - clock) / 1000, 0.1) : 0
    clock = time
    if (!document.hidden) {
      if (current.update?.(dt)) dirty = true
      if (dirty) {
        const v = current.view
        center.fromArray(v.center ?? [0, 0, 0])
        const r = v.distance * zoom * Math.max(1, (v.fit ?? 1) / camera.aspect)
        const angle = yaw + (v.turn ?? 0)
        camera.position.set(
          center.x + r * Math.sin(angle) * Math.cos(pitch),
          center.y + r * Math.sin(pitch),
          center.z + r * Math.cos(angle) * Math.cos(pitch),
        )
        camera.lookAt(center)
        camera.near = Math.max(0.002, r * 0.002)
        camera.far = Math.max(400, r * 30)
        camera.updateProjectionMatrix()
        view.render(current.scene, camera)
        current.after?.()
        const s = view.info.render
        set(
          'stats',
          fmt(s.calls + s.shadowCalls) +
            ' выз. · ' +
            fmt(s.triangles + s.shadowTriangles) +
            ' треуг.',
        )
        document.body.dataset.ready = 'true'
        dirty = false
      }
    }
    if (current.active?.()) request()
    else clock = 0
  }
  window.addEventListener('hashchange', chapter)
  document.addEventListener('visibilitychange', () => {
    clock = 0
    redraw()
  })
  window.addEventListener('pagehide', e => {
    if (e.persisted) return
    live = false
    cancelAnimationFrame(pending)
    current?.dispose()
    view.dispose()
    viewport.disconnect()
  })
  chapter()
  request()
}
try {
  start()
} catch (err) {
  console.error(err)
  el('spinner').hidden = false
  set('spinner', 'Сцену не удалось открыть. Проверьте поддержку WebGL 2. ' + err.message)
}
