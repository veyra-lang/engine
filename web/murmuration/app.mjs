import { openSurface } from '../../packages/engine/render/surface.mjs'
import { createLake } from './lake.mjs'

const $ = id => document.getElementById(id)
const view = $('view')
const settings = $('settings')
const aim = $('aim')
const prefersStill = matchMedia('(prefers-reduced-motion: reduce)')
const query = new URLSearchParams(location.search)
const lightButtons = Array.from(document.querySelectorAll('button[data-light]'))
const tools = Array.from(document.querySelectorAll('button[data-tool]'))
const allowed = (key, choices, fallback) =>
  choices.includes(query.get(key)) ? query.get(key) : fallback
const mode = allowed('mode', ['worker', 'main'], 'auto')
const birdFile = Uint8Array.from(atob(__FLOCK__), letter => letter.charCodeAt(0))
const flock = new WebAssembly.Module(birdFile)
let n = Number(allowed('birds', ['512', '2048', '4096', '8192'], '4096'))
$('birds').value = String(n)
const seed = 2191
let light = Number(allowed('light', ['0', '1', '2'], '1')),
  tool = 1
let paused = prefersStill.matches || query.get('still') === '1'
let stopped = false,
  closing = false,
  surface = null,
  dirty = true,
  last = 0,
  raf = 0,
  initial = true
let snapshot = false,
  restart = null,
  pointer = null,
  x = 0.5,
  y = 0.35
let samples = 0,
  average = null,
  since = 0,
  stamp = 0,
  carry = 0,
  failed = false
const arrows = new Set()

function showControls() {
  $('gesture').textContent = paused
    ? 'Flight paused.'
    : tool === 1
      ? 'Drag across the sky to gather the birds.'
      : 'Drag through the flock to open a gap.'
  const p = $('pause')
  p.title = paused ? 'Resume flight' : 'Pause flight'
  p.setAttribute('aria-label', p.title)
  $('pause-mark').setAttribute('d', paused ? 'M7 5L19 12 7 19z' : 'M8 5v14m8-14v14')
  $('pause-mark').setAttribute('fill', paused ? 'currentColor' : 'none')
}
function resetClock() {
  carry = last = samples = since = stamp = 0
  average = null
}
function schedule() {
  if (raf || !surface || stopped || failed || document.hidden || surface.busy) return
  if (!dirty && !snapshot && !restart && (paused || settings.open)) return
  raf = requestAnimationFrame(draw)
}
function change() {
  dirty = true
  schedule()
}
function place() {
  aim.hidden = false
  aim.style.left = x * 100 + '%'
  aim.style.top = y * 100 + '%'
  aim.classList.toggle('scatter', tool === 2)
}
function release() {
  pointer = null
  arrows.clear()
  aim.hidden = true
}
function pause(value) {
  if (failed) return
  paused = value
  if (paused) release()
  showControls()
  resetClock()
  change()
}
function selectLight(id) {
  light = id
  for (const item of lightButtons)
    item.setAttribute('aria-pressed', String(Number(item.dataset.light) === id))
  change()
}
function selectTool(id) {
  if (failed) return
  tool = id
  for (const item of tools)
    item.setAttribute('aria-pressed', String(Number(item.dataset.tool) === id))
  showControls()
}
function reset() {
  restart = { count: n, seed }
  release()
  resetClock()
  change()
}
function coordinates(ev) {
  const box = view.getBoundingClientRect()
  x = Math.min(0.99, Math.max(0.01, (ev.clientX - box.x) / box.width))
  y = Math.min(0.67, Math.max(0.05, (ev.clientY - box.y) / box.height))
  place()
}
view.addEventListener('pointerdown', ev => {
  if (ev.button !== 0 || pointer !== null || !surface || failed) return
  view.focus({ preventScroll: true })
  view.setPointerCapture(ev.pointerId)
  pointer = ev.pointerId
  if (paused) pause(false)
  coordinates(ev)
})
view.addEventListener('pointermove', ev => {
  if (pointer === ev.pointerId) coordinates(ev)
})
for (const type of ['pointercancel', 'lostpointercapture', 'pointerup'])
  view.addEventListener(type, ev => {
    if (pointer === ev.pointerId) release()
  })
for (const button of lightButtons) button.onclick = () => selectLight(Number(button.dataset.light))
for (const button of tools) button.onclick = () => selectTool(Number(button.dataset.tool))
$('birds').onchange = () => {
  n = Number($('birds').value)
  reset()
}
$('quality').onchange = change
$('speed').onchange = resetClock
$('pause').onclick = () => (failed ? boot('main') : pause(!paused))
$('still').onclick = () => {
  if (snapshot) return
  snapshot = true
  $('still').disabled = true
  change()
}
$('details').onclick = () => {
  release()
  settings.showModal()
  change()
}
settings.addEventListener('close', () => {
  resetClock()
  schedule()
})
$('restart').onclick = () => {
  reset()
  pause(true)
  settings.close()
}
window.addEventListener('keydown', ev => {
  if (settings.open || ev.altKey || ev.ctrlKey || ev.metaKey || !surface || failed) return
  if (ev.code === 'Space' && !ev.repeat && (ev.target === view || ev.target === document.body)) {
    ev.preventDefault()
    pause(!paused)
  }
  if (ev.target === view && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
    ev.preventDefault()
    if (paused) pause(false)
    arrows.add(ev.key)
    place()
  }
})
window.addEventListener('keyup', ev => {
  if (arrows.delete(ev.key) && !arrows.size && pointer === null) aim.hidden = true
})
window.addEventListener('blur', release)
window.addEventListener('resize', change)
prefersStill.addEventListener('change', ev => {
  if (ev.matches) pause(true)
})
window.addEventListener('pagehide', ev => {
  stopped = true
  release()
  closing = !ev.persisted
  if (raf) cancelAnimationFrame(raf)
  raf = 0
  if (closing) surface?.dispose()
})
window.addEventListener('pageshow', () => {
  stopped = false
  resetClock()
  change()
})
document.addEventListener('visibilitychange', () => {
  release()
  resetClock()
  if (!document.hidden) change()
})

function save(image, tick) {
  const link = document.createElement('a')
  link.download = 'Murmuration-' + tick + '.png'
  const url = URL.createObjectURL(image)
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
function error() {
  if (closing) return
  failed = true
  release()
  $('gesture').textContent = 'The lake needs WebGL 2.'
  $('message').textContent = 'Use a browser with hardware acceleration, then retry.'
  $('pause').disabled = false
  $('pause').title = 'Retry locally'
  $('pause').setAttribute('aria-label', 'Retry locally')
  $('pause').textContent = 'Retry'
  $('still').disabled = true
}
const labels = {
  main: 'On the page',
  worker: 'In a worker',
}
function report(state, now) {
  if (__INSPECT__) globalThis.flightStats = { ...state, image: undefined, engine: surface.backend }
  if (state.lost) {
    initial = true
    $('message').textContent = 'Waiting for the display to recover…'
    return
  }
  if (initial || $('message').dataset.count !== String(state.birds)) {
    initial = false
    $('message').textContent = state.birds.toLocaleString('en-US') + ' birds'
    $('message').dataset.count = String(state.birds)
  }
  if (!settings.open && !paused) {
    if (!since) since = now
    else samples++
    if (now - since >= 750) {
      average = Math.round((1000 * samples) / (now - since))
      since = now
      samples = 0
    }
  }
  if (!stamp || now - stamp >= 500 || paused || settings.open) {
    $('resolution').textContent = state.width + ' × ' + state.height
    $('cadence').textContent = average === null ? '—' : String(average)
    $('tick').textContent = String(state.tick)
    stamp = now
  }
  if (state.image) {
    save(state.image, state.tick)
    $('still').disabled = false
  }
}
async function draw(now) {
  raf = 0
  if (!surface || stopped || failed || document.hidden || surface.busy) return
  const rest = paused || settings.open
  const duration = last && !rest ? Math.min(0.1, (now - last) * 0.001) : 0
  last = now
  if (arrows.size) {
    const held = key => Number(arrows.has('Arrow' + key))
    x = Math.min(0.985, Math.max(0.015, x + duration * 0.5 * (held('Right') - held('Left'))))
    y = Math.min(0.67, Math.max(0.05, y + duration * 0.5 * (held('Down') - held('Up'))))
    place()
  }
  carry += Math.max(0, duration) * 90 * Number($('speed').value)
  const steps = Math.min(9, Math.floor(carry))
  carry -= Math.floor(carry)
  const command = {
    w: Math.max(1, view.clientWidth),
    h: Math.max(1, view.clientHeight),
    ratio: devicePixelRatio,
    now,
    light,
    x,
    y,
    action: pointer !== null || arrows.size ? tool : 0,
    steps,
    paused: rest,
    snapshot,
    restart,
    mode: $('quality').value,
  }
  snapshot = false
  dirty = false
  restart = null
  try {
    const received = await surface.frame(command)
    if (closing) return
    if (received.lost) {
      // A lost display did not consume this command. Honour newer edits first.
      snapshot ||= command.snapshot
      restart ??= command.restart
      resetClock()
      dirty = true
    }
    // Inspector values identify the frame the renderer acknowledged. A
    // click on Pause can arrive while a moving frame is still in flight.
    if (__INSPECT__) {
      received.paused = command.paused
      received.steps = command.steps
      received.light = command.light
      received.submitted = command.now
    }
    report(received, now)
    schedule()
  } catch {
    error()
  }
}
const icons = $('pause').innerHTML
async function boot(backend) {
  let workerUrl
  try {
    $('pause').innerHTML = icons
    surface?.dispose()
    surface = null
    restart = null
    snapshot = false
    failed = false
    $('pause').disabled = true
    const worker = () => {
      workerUrl = URL.createObjectURL(new Blob([__RENDERER__], { type: 'text/javascript' }))
      return new Worker(workerUrl, { name: 'Murmuration' })
    }
    surface = await openSurface(view, {
      mode: backend,
      worker,
      create: createLake,
      options: { flock, count: n, seed, offset: __OFFSET__, inspect: __INSPECT__ },
    })
    if (closing) {
      surface.dispose()
      return
    }
    surface.canvas.addEventListener('webglcontextrestored', change)
    $('backend').textContent = labels[surface.backend]
    $('fallback').hidden = !surface.reason
    $('fallback').textContent = surface.reason
      ? 'A rendering worker could not start here. The page draws the same scene locally.'
      : ''
    $('pause').disabled = false
    $('still').disabled = false
    initial = true
    resetClock()
    showControls()
    change()
  } catch {
    error()
  } finally {
    if (workerUrl) URL.revokeObjectURL(workerUrl)
  }
}
selectTool(1)
selectLight(light)
boot(mode)
