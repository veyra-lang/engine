import { machine, hz } from './runtime.mjs'
import { moonView } from './view.mjs'
import { records } from './records.mjs'
import { bindInputs } from './input.mjs'
import { interfaceFor, by } from './ui.mjs'
import { foley } from './foley.mjs'
import { wardrobe } from './wardrobe.mjs'
import { watchGamepad, navigateGamepad, Pad } from '../../packages/engine/gamepad/index.mjs'

const params = new URLSearchParams(location.search)
const preview = params.get('cover') === '1'
const initial = Number(params.get('stage'))
const menuId = [1, 2, 3, 4].includes(initial) ? initial : 1
const skipIntro = params.get('play') === '1' && !preview
const slow = matchMedia('(prefers-reduced-motion: reduce)')
const plans = __WHEEL_LINES__
const canvas = by('game')
const book = records(),
  sound = foley()
const vm = machine(Uint8Array.from(atob(__WHEEL_WASM__), s => s.charCodeAt(0)))
const { e, a, s } = vm
vm.start(menuId)
const view = moonView(canvas, vm, { mode: book.settings.quality })
const { quality } = view
let screen = preview ? 'preview' : 'menu',
  held = false,
  beginning = true,
  elapsed = 0.63
let done = false,
  improved = false,
  recorded = 0,
  last = 0,
  credit = 0,
  frame = 0,
  destroyed = false
let clipIndex = 0,
  clipTick = 0,
  clipIntro = 0
const still = () => slow.matches || !book.settings.motion
const mode = () => screen
const ui = interfaceFor(vm, book, {
  mode,
  sound,
  run,
  select,
  pauseClock,
  resumeClock,
  restart,
  retry,
  settings,
  touch: () => controls.touch,
  auto: () => controls.auto,
  pad: () => pad,
})
const controls = bindInputs({
  stage: by('stage'),
  steer: by('steer'),
  enabled: !preview,
  mode,
  run,
  modal: ui.modal,
  pause: () => {
    if (screen === 'ride') ui.open('pause')
  },
  restart,
  clearDialog: ui.dismiss,
})
const pad = preview
  ? null
  : watchGamepad({
      onUse(active) {
        document.body.classList.toggle('touch', !active && controls.touch)
        ui.gamepad(active)
      },
      onLost(reason) {
        if (screen === 'ride' && !held && !done)
          ui.open('pause', true, reason === 'disconnected' || reason === 'unavailable')
      },
      onInput(input) {
        const { pressed, move } = input
        if (!pressed && !move) return
        if (ui.modal()) {
          if (pressed & (Pad.east | Pad.start)) ui.dismiss()
          else if (by('dialog').dataset.card === 'pause' && pressed & Pad.west) {
            ui.exit(false)
            retry()
          } else navigateGamepad(by('content'), input)
          if (pressed & (Pad.south | Pad.east | Pad.start | Pad.west)) pad.consumeButtons()
          return
        }
        if (screen === 'outfit') {
          if (pressed & Pad.east) by('leaveKit').click()
          return
        }
        if (screen === 'menu') {
          if (pressed & (Pad.south | Pad.start)) {
            run(true)
            pad.consumeButtons()
          } else if (pressed & Pad.rightTrigger) run(false)
          else if (pressed & Pad.north) ui.open('guide')
          else if (pressed & Pad.select) ui.open('prefs')
          else if (move & Pad.left) by('prev').click()
          else if (move & Pad.right) by('next').click()
          return
        }
        if (screen === 'finish') {
          if (pressed & (Pad.south | Pad.start)) by('continue').click()
          else if (pressed & Pad.west) restart()
          else if (pressed & Pad.east) by('back').click()
          pad.consumeButtons()
          return
        }
        if (screen !== 'ride' || done) return
        if (pressed & Pad.start) ui.open('pause')
        else if (pressed & Pad.west) retry()
      },
    })
const wardrobeUI = wardrobe({
  book,
  canvas,
  still,
  style: view.style,
  active: () => screen === 'outfit',
  activate() {
    switchTo('outfit')
    resetClock()
  },
  leave() {
    switchTo('menu')
    resetClock()
    draw()
    schedule()
  },
  paint() {
    draw()
    schedule()
  },
})
function switchTo(next) {
  screen = next
  ui.display(next)
}
function resetClock() {
  last = 0
  credit = 0
  quality.pause()
}
function pauseClock() {
  held = true
  controls.clear(true)
  pad?.consumeButtons()
  sound.roll(0)
  resetClock()
}
function resumeClock() {
  held = false
  resetClock()
  schedule()
}
function settings() {
  quality.setMode(book.settings.quality)
  resetClock()
  draw()
}
function prepare(id) {
  const changed = id !== s.level
  vm.start(id)
  if (changed) view.reset()
  done = false
  improved = false
  recorded = 0
  elapsed = 0.63
  clipIntro = 0
  clipIndex = 0
  clipTick = 0
  e.idle(elapsed)
  controls.clear()
  ui.select()
}
function select(id) {
  prepare(id)
  switchTo('menu')
  beginning = true
  resumeClock()
  draw()
}
function run(auto = true) {
  if (screen !== 'menu') return
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  sound.set(book.settings.sound)
  controls.begin(auto)
  switchTo('ride')
  ui.reset()
  ui.update()
  resumeClock()
}
function restart() {
  prepare(s.level)
  beginning = false
  switchTo('menu')
  run(true)
}
function retry() {
  if (screen !== 'ride') return
  e.retry()
  controls.begin(controls.auto)
  beginning = false
  ui.update()
  resumeClock()
}
function teaserStep() {
  if (clipIntro < 397) {
    elapsed += 1 / hz
    e.idle(elapsed)
    clipIntro++
    return
  }
  const plan = plans[s.level - 1]
  if (clipIndex >= plan.length) {
    e.advance(0)
    if (s.duration >= 467) prepare(s.level)
    return
  }
  const [n, key] = plan[clipIndex]
  e.advance(key)
  clipTick++
  if (clipTick >= n) {
    clipTick = 0
    clipIndex++
  }
}
function step(n) {
  if (held || destroyed || n < 1) return
  if (screen === 'menu' || screen === 'outfit') {
    if (screen === 'outfit') wardrobeUI.tick(n / hz)
    elapsed += n / hz
    e.idle(elapsed)
  } else if (screen === 'preview') {
    for (let i = 0; i < n; i++) teaserStep()
  } else {
    for (let i = 0; i < n; i++) {
      if (done) e.advance(0)
      else controls.step(vm, pad?.using ? pad.read() : null)
      if (s.phase === 2 && !done) {
        done = true
        improved = book.win(vm)
        recorded = s.result
        sound.roll(0)
        controls.clear()
      }
    }
    if (screen === 'ride') {
      ui.update()
      sound.roll(!done && s.grounded ? s.pace : 0)
      if (done && s.duration >= (still() ? 5 : 335)) {
        switchTo('finish')
        ui.arrive(improved)
      }
    }
  }
}
function draw() {
  const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
  let framing = null
  if (screen === 'outfit') {
    e.wardrobeView(aspect, wardrobeUI.angle)
    framing = a.framing.v
  } else if (screen === 'preview' || screen === 'menu') {
    const amount = screen === 'menu' || clipIntro < 397 ? 0 : Math.min(1, s.lap / 102)
    if (amount < 1) {
      e.openingView(aspect, amount)
      framing = a.framing.v
    }
  } else if (screen === 'ride' && beginning && s.lap < 96 && !still()) {
    e.openingView(aspect, s.lap / 96)
    framing = a.framing.v
  }
  if (screen === 'finish' && aspect < 0.9) {
    framing = [s.cx - 0.97, s.cy + 0.871, s.cs + 4.691, s.cx, s.cy - 1.026, s.cs, 58]
  } else if (screen === 'finish' || (done && still())) {
    framing = [
      s.cx - 2.67,
      s.cy + 1.481,
      s.cs + 4.67,
      s.cx - Math.min(aspect * 0.797, 1.71),
      s.cy + 0.67,
      s.cs,
      38,
    ]
  }
  view.draw(s.time, framing)
}
function animate() {
  return (
    !destroyed &&
    !held &&
    !document.hidden &&
    (!still() || screen === 'ride' || (screen === 'outfit' && wardrobeUI.rotating))
  )
}
function tick(time) {
  frame = 0
  if (destroyed || held || document.hidden) return
  const dt = last ? Math.min(0.125, Math.max(0, (time - last) / 1000)) : 0
  last = time
  quality.begin(time, true)
  try {
    if (animate()) {
      credit += dt * hz
      const amount = Math.floor(credit)
      credit -= amount
      step(amount)
    }
    draw()
  } finally {
    quality.end()
  }
  if (animate()) schedule()
}
function schedule() {
  if (!frame && !destroyed && !__WHEEL_INSPECT__ && !held && !document.hidden)
    frame = requestAnimationFrame(tick)
}
function shutdown() {
  if (destroyed) return
  destroyed = true
  if (frame) cancelAnimationFrame(frame)
  pad?.dispose()
  sound.roll(0)
  sound.destroy()
  view.dispose()
}
function changedVisibility() {
  resetClock()
  sound.roll(0)
  if (document.hidden && screen === 'ride' && !held) ui.open('pause')
  if (!document.hidden) schedule()
}
function resize() {
  if (destroyed) return
  if (held || __WHEEL_INSPECT__) draw()
  else schedule()
}
window.addEventListener('blur', () => {
  if (!preview && screen === 'ride' && !held) ui.open('pause')
})
document.addEventListener('visibilitychange', changedVisibility)
window.addEventListener('resize', resize)
slow.addEventListener('change', () => {
  resetClock()
  schedule()
})
window.addEventListener('pagehide', event => {
  if (!event.persisted) shutdown()
  else resetClock()
})
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    resetClock()
    schedule()
  }
})
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  if (screen === 'ride' && !held) ui.open('pause')
  quality.pause()
})
canvas.addEventListener('webglcontextrestored', () => {
  if (!destroyed) {
    draw()
    schedule()
  }
})
ui.select()
e.idle(elapsed)
switchTo(screen)
if (skipIntro) {
  beginning = false
  run(true)
}
draw()
schedule()
if (__WHEEL_INSPECT__) {
  // The local harness supplies only wall-clock ticks. Steering still comes
  // through ordinary browser events. The release builder drops this block.
  const snapshot = () => ({
    ...s,
    screen,
    held,
    look: wardrobeUI.value,
    angle: wardrobeUI.angle,
    touch: controls.touch,
    steering: controls.steering,
    keys: controls.keys(),
    auto: controls.auto,
    recorded,
    awards: e.awards(),
    width: quality.width,
    height: quality.height,
    policy: quality.mode,
    rows: book.rows,
    draws: view.renderer.info.render.calls,
    triangles: view.renderer.info.render.triangles,
    error: view.renderer.getContext().getError(),
  })
  window.__moonwheelInspect = Object.freeze({
    snapshot,
    advance(n, paint = false) {
      if (!Number.isInteger(n) || n < 0 || n > 6000)
        throw RangeError('Tick count outside test window')
      step(n)
      if (paint) draw()
      return snapshot()
    },
    draw() {
      draw()
      return snapshot()
    },
  })
}
