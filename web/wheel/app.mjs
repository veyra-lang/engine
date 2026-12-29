import { machine, hz } from './runtime.mjs'
import { tools } from './gear.mjs'
import { moonView } from './view.mjs'
import { records, coursesByName } from './records.mjs'
import { bindInputs } from './input.mjs'
import { interfaceFor, by } from './ui.mjs'
import { foley } from './foley.mjs'
import { wardrobe } from './wardrobe.mjs'
import { sailing } from './sailing.mjs'
import { watchGamepad, navigateGamepad, Pad } from '../../packages/engine/gamepad/index.mjs'

const params = new URLSearchParams(location.search)
const preview = params.get('cover') === '1'
const initial = Number(params.get('stage'))
const validStage = Number.isInteger(initial) && initial > 0 && initial <= coursesByName.length
const immediate = params.get('play') === '1' && !preview
const slow = matchMedia('(prefers-reduced-motion: reduce)')
const plans = __WHEEL_LINES__
const canvas = by('game')
const vm = machine(Uint8Array.from(atob(__WHEEL_WASM__), s => s.charCodeAt(0)))
const { e, a, s } = vm
const book = records(undefined, { cost: tier => e.itemCost(tier) })
const sound = foley()
const menuId = validStage ? initial : preview ? 1 : book.last
const skipIntro = immediate && book.canRide(menuId)
let rush = params.get('challenge') === 'clean'
let splits = []
let previousMark = 0
vm.start(menuId)
if (!preview) e.equip(book.settings.gear)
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
  shop() {
    if (screen === 'finish') select(s.level)
    wardrobeUI.open()
  },
  rush: () => rush,
  equip(id) {
    if (screen !== 'menu' || !Number.isInteger(id) || !tools[id] || !e.equip(id)) return
    book.settings.gear = id
    book.save()
    ui.select()
    voyage?.refresh()
    draw()
  },
  toggleRush() {
    rush = !rush
    ui.select()
    voyage?.refresh()
  },
  split: () => splits.at(-1),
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
        voyage?.refresh()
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
          const receipt = by('checkout')
          if (pressed & Pad.east) wardrobeUI.close(false)
          else if (!receipt.open && pressed & Pad.west) by('heart').click()
          else if (!receipt.open && pressed & Pad.leftShoulder) by('previousShelf').click()
          else if (!receipt.open && pressed & Pad.rightShoulder) by('nextShelf').click()
          else navigateGamepad(receipt.open ? receipt : by('closet'), input)
          if (pressed & (Pad.east | Pad.south | Pad.west | Pad.start)) pad.consumeButtons()
          return
        }
        if (screen === 'menu') {
          if (pressed & (Pad.south | Pad.start)) {
            run(true)
            pad.consumeButtons()
          } else if (pressed & Pad.rightTrigger) run(false)
          else if (pressed & Pad.west) wardrobeUI.open()
          else if (pressed & Pad.east) select(book.frontier)
          else if (pressed & Pad.leftShoulder) ui.open('list')
          else if (pressed & Pad.rightShoulder) {
            rush = !rush
            ui.select()
            voyage.refresh()
          } else if (pressed & Pad.north) ui.open('guide')
          else if (pressed & Pad.select) ui.open('prefs')
          else if (move & Pad.up) ui.open('equipment')
          else if (move & Pad.down) voyage.changeSea(1)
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
  listen(id) {
    sound.set(book.settings.sound)
    sound.audition(id)
  },
  testRide: () => run(true),
  active: () => screen === 'outfit',
  activate() {
    switchTo('outfit')
    resetClock()
  },
  leave() {
    switchTo('menu')
    ui.select()
    voyage?.enter()
    resetClock()
    draw()
    schedule()
  },
  paint() {
    draw()
    schedule()
  },
})
const voyage = preview
  ? null
  : sailing({
      canvas,
      view,
      vm,
      book,
      host: {
        select,
        run,
        still,
        pad: () => pad?.using,
        active: () => screen === 'menu' && !ui.modal(),
        journal: () => ui.open('list'),
      },
    })
function switchTo(next) {
  if (screen === 'menu' && next !== 'menu') voyage?.park()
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
  e.cancelJump()
  controls.clear(true)
  pad?.consumeButtons()
  sound.stop()
  resetClock()
}
function resumeClock() {
  // Closing a dialog restores the previously focused button. Direct the
  // next Space to the ride, leaving Pause one Tab away.
  if (held && screen === 'ride') canvas.focus({ preventScroll: true })
  if (held && screen === 'menu') voyage?.refresh()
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
  wardrobeUI.returnLoan()
  vm.start(id)
  if (!preview) e.equip(book.settings.gear)
  splits = []
  previousMark = 0
  if (!preview) book.travel(id)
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
function select(id, options) {
  if (preview || !Number.isInteger(id) || id < 1 || id > coursesByName.length) return
  prepare(id)
  switchTo('menu')
  voyage.enter(options)
  beginning = true
  resumeClock()
  draw()
}
function run(auto = true) {
  if (preview || screen !== 'menu' || ui.modal()) return
  if (!book.canRide(s.level)) {
    select(book.frontier)
    return
  }
  e.idle(elapsed)
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  sound.equip(wardrobeUI.value.cheese)
  sound.set(book.settings.sound)
  controls.begin(auto)
  switchTo('ride')
  ui.reset()
  ui.update()
  resumeClock()
}
function restart() {
  if (preview || !book.canRide(s.level)) return
  prepare(s.level)
  beginning = false
  switchTo('menu')
  run(true)
}
function retry() {
  if (screen !== 'ride') return
  if (rush) {
    restart()
    return
  }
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
    else voyage.move(n / hz)
    elapsed += n / hz
    e.idle(elapsed)
  } else if (screen === 'preview') {
    for (let i = 0; i < n; i++) teaserStep()
  } else {
    for (let i = 0; i < n; i++) {
      if (done) e.advance(0)
      else controls.step(vm, pad?.using ? pad.read() : null)
      if (!done && sound.ready) sound.observe(s, a.deck)
      if (!done && s.checkpoint > previousMark) {
        previousMark = s.checkpoint
        splits[s.checkpoint - 1] = s.clock + s.penalty
      }
      if (!done && rush && !s.clean) {
        ui.open('lost')
        return
      }
      if (s.phase === 2 && !done) {
        done = true
        improved = book.win(vm, { rush, splits })
        wardrobeUI.showWallet()
        recorded = s.result
        sound.stop()
        controls.clear()
      }
    }
    if (screen === 'ride') {
      ui.update()
      if (!done) sound.mix()
      if (done && s.duration >= (still() ? 5 : 335)) {
        switchTo('finish')
        ui.arrive(improved)
        measureFinish()
      }
    }
  }
}
// The celebratory view uses the free part of the window, including on
// very short landscape displays. Off-axis projection keeps Mimo upright.
const finishCrop = new Float32Array(9)
const receiptPanel = document.querySelector('#arrival .award')
let free = 0.72
function measureFinish() {
  if (screen !== 'finish') return
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const box = receiptPanel.getBoundingClientRect()
  const portrait = w / h <= 0.9
  const x = portrait ? w : box.left
  const y = portrait ? box.top : h
  finishCrop[7] = Math.max(0.05, (x * 0.5) / w)
  finishCrop[8] = (y * 0.5) / h
  free = Math.min((y / h) * 0.9, (x / h) * 1.23)
}
if (typeof ResizeObserver === 'function')
  new ResizeObserver(() => {
    if (screen === 'finish') {
      measureFinish()
      draw()
    }
  }).observe(receiptPanel)
function draw() {
  if (screen === 'menu') return voyage.draw()
  const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
  let framing = null
  if (screen === 'outfit') {
    framing = wardrobeUI.frame(vm, aspect)
  } else if (screen === 'preview') {
    const amount = clipIntro < 397 ? 0 : Math.min(1, s.lap / 102)
    if (amount < 1) {
      e.openingView(aspect, amount)
      framing = a.framing.v
    }
  } else if (screen === 'ride' && beginning && s.lap < 96 && !still()) {
    e.openingView(aspect, s.lap / 96)
    framing = a.framing.v
  }
  if (screen === 'finish') {
    e.fitWardrobe(0.531, free)
    finishCrop.set(a.framing.v)
    framing = finishCrop
  } else if (done && still()) {
    e.fitWardrobe(0.531, 0.77)
    framing = a.framing.v
  }
  view.draw(s.time, framing, {
    reducedMotion: still(),
    gadget: tools[s.attachment].key,
    active: s.phase === 0 && s.gearActive,
    charge: s.charge,
  })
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
  sound.stop()
  document.removeEventListener('keydown', unlockRide)
  document.removeEventListener('pointerdown', unlockRide)
  sound.destroy()
  voyage?.dispose()
  view.dispose()
}
function changedVisibility() {
  resetClock()
  sound.stop()
  if (document.hidden && screen === 'ride' && !held) ui.open('pause')
  if (!document.hidden) schedule()
}
function resize() {
  if (destroyed) return
  measureFinish()
  if (held || __WHEEL_INSPECT__) draw()
  else schedule()
}
window.addEventListener('blur', () => {
  if (!preview && screen === 'ride' && !held) ui.open('pause')
})
function unlockRide() {
  if (screen === 'ride' && !held && !sound.ready && book.settings.sound) sound.prepare()
}
document.addEventListener('keydown', unlockRide)
document.addEventListener('pointerdown', unlockRide)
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
if (!preview) voyage.enter()
if (!preview && !skipIntro && (wardrobeUI.preview || params.get('shop') === '1')) wardrobeUI.open()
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
    sound: {
      enabled: book.settings.sound,
      ready: sound.ready,
      voices: sound.voices,
      surface: sound.surface,
      cheese: sound.id,
    },
    loan: wardrobeUI.loan,
    angle: wardrobeUI.angle,
    touch: controls.touch,
    steering: controls.steering,
    keys: controls.keys(),
    auto: controls.auto,
    recorded,
    voyage: voyage?.state(),
    frontier: book.frontier,
    unlocked: book.canRide(s.level),
    awards: e.awards(),
    width: quality.width,
    height: quality.height,
    policy: quality.mode,
    rows: book.rows,
    wallet: { ...book.wallet },
    lastReceipt: book.receipt,
    owned: book.total,
    rush,
    splits: splits.slice(),
    resources: { ...view.renderer.info.memory },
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
