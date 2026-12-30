import { unzlibSync } from 'fflate'
import { file } from './files.mjs'
import { machine, hz } from './runtime.mjs'
import { tools } from './gear.mjs'
import { moonView } from './view.mjs'
import { records, coursesByName, delivered, dayNumber, format } from './records.mjs'
import { bindInputs } from './input.mjs'
import { interfaceFor, by } from './ui.mjs'
import { foley } from './foley.mjs'
import { wardrobe } from './wardrobe.mjs'
import { sailing } from './sailing.mjs'
import { recorder, encode, decode, player, fromMasks, feed, RETRY, RELEASE } from './tape.mjs'
import { rivalFor } from './rivals.mjs'
import { shiftBook, stops, hours } from './shift.mjs'
import { errandBook } from './quests.mjs'
import { ledger, rankOf } from './ledger.mjs'
import { director, clipRecorder } from './showreel.mjs'
import { styleMeter, shiftHud, cards, menuChips, finishCard } from './modes.mjs'
import { watchGamepad, navigateGamepad, Pad } from '../../packages/engine/gamepad/index.mjs'

const params = new URLSearchParams(location.search)
const preview = params.get('cover') === '1'
const initial = Number(params.get('stage'))
const validStage = Number.isInteger(initial) && initial > 0 && initial <= coursesByName.length
const immediate = params.get('play') === '1' && !preview
const slow = matchMedia('(prefers-reduced-motion: reduce)')
const plans = __WHEEL_LINES__
const canvas = by('game')
// build.mjs compiles the program and packs it with zlib, like the mesh.
const program = new WebAssembly.Module(unzlibSync(file('program.bin')))
const vm = machine(program)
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
const styles = ledger()
const errands = errandBook(undefined, { nights: () => shiftOpen() })
const shift = shiftBook()
const tape = recorder()
const rival = preview ? null : rivalFor(program, view.world, view.kit)
const reel = director(vm)
const clip = clipRecorder(canvas, () => sound.stream())
let guest = preview ? null : challenge()
let ride = null,
  lastRide = null,
  playback = null,
  rivalKind = '',
  closing = 0,
  falls = 0,
  lastStop = { gain: 0, time: 0 }
const onShift = () => !!shift.run
const deliveries = () => book.rows.filter(delivered).length
const shiftOpen = () => deliveries() >= 3 || shift.best.nights > 0
// Reaching an hour on a Night Shift opens its sky for every course.
const openSkies = () => (shift.best.stop > 0 ? Math.min(7, shift.best.stop + 1) : 0)
function challenge() {
  const code = /^#ride=([\w-]+)$/.exec(location.hash)?.[1]
  return code ? decode(code) : null
}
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
  page: id => pages.page(id),
  act: action,
  leaveCard(card) {
    if (card === 'treat') return true
    if (card !== 'dawn') return false
    endShift()
    return true
  },
  skies() {
    const open = openSkies()
    if (!open) return ''
    const option = (value, label) =>
      '<option value="' +
      value +
      '"' +
      (book.settings.sky === value ? ' selected' : '') +
      '>' +
      label +
      '</option>'
    return (
      '<label>Sky<select data-field="sky">' +
      option(-1, 'Daylight') +
      hours
        .slice(0, open)
        .map((name, i) => option(i, name))
        .join('') +
      '</select></label>'
    )
  },
})
const pages = cards({
  shift,
  errands,
  styles,
  book,
  shiftOpen,
  delivered: deliveries,
  tonight: dayNumber,
  guest: () => guest,
  lastStop: () => lastStop,
  newSky: reached => (reached > skyBefore ? hours[Math.min(6, reached)] : ''),
})
let skyBefore = shift.best.stop
const meter = styleMeter(vm, {
  cheer(kind, worth, flow) {
    if (!still()) view.cheer(worth, flow)
    sound.tune()?.flourish(Math.min(9, flow + (kind === 10 ? 1 : 0)), Math.min(1, worth / 420))
  },
  gap: () =>
    rival?.active && screen === 'ride' && !done && s.lap > 90 ? rival.gap(s.cs, tape.ticks) : null,
})
function skyFor() {
  if (onShift()) return shift.run.stop
  return book.settings.sky >= 0 && book.settings.sky < openSkies() ? book.settings.sky : null
}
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
        if (screen === 'replay') {
          if (pressed & (Pad.south | Pad.east | Pad.start)) closeReplay()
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
  if (screen === 'ride' && !done) order(RELEASE)
  else e.cancelJump()
  sound.tune()?.hush()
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
  sound.tune()?.wake()
  resetClock()
  schedule()
}
// Commands that act outside a tick also belong to the tape.
function order(code) {
  feed(e, code)
  tape.push(code)
}
function settings() {
  quality.setMode(book.settings.quality)
  sound.setMusic(book.settings.music)
  view.setHour(skyFor())
  if (!book.settings.rival && rivalKind !== 'guest') rival?.load(null)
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
  closing = 0
  falls = 0
  playback = null
  tape.clear()
  view.setHour(preview ? null : skyFor())
  e.idle(elapsed)
  controls.clear()
  ui.select()
}
function chooseRival(id) {
  rivalKind = ''
  if (!rival) return
  let next = null
  if (!onShift()) {
    if (guest?.level === id) {
      next = guest
      rivalKind = 'guest'
    } else if (book.settings.rival && delivered(book.rows[id - 1])) {
      next = styles.tapeFor(id)
      rivalKind = next ? 'self' : 'house'
      next ??= fromMasks(id, plans[id - 1], 0)
    }
  }
  if (!rival.load(next)) rivalKind = ''
}
function select(id, options) {
  if (onShift()) leaveShift()
  if (preview || !Number.isInteger(id) || id < 1 || id > coursesByName.length) return
  prepare(id)
  switchTo('menu')
  voyage.enter(options)
  beginning = true
  sound.tune()?.end()
  chips()
  resumeClock()
  draw()
}
function chips() {
  if (!preview) menuChips({ shift, errands, open: shiftOpen(), guest })
}
function run(auto = true) {
  if (preview || screen !== 'menu' || ui.modal()) return
  if (!book.canRide(s.level) && guest?.level !== s.level) {
    select(book.frontier)
    return
  }
  launch(auto)
}
function launch(auto) {
  e.idle(elapsed)
  ride = {
    level: s.level,
    gear: s.attachment,
    rule: s.twist,
    perks: s.perks,
    baker: book.style.baker,
    cheese: book.style.cheese,
  }
  tape.clear()
  chooseRival(s.level)
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  sound.equip(wardrobeUI.value.cheese)
  sound.set(book.settings.sound)
  controls.begin(auto)
  switchTo('ride')
  ui.reset()
  meter.reset()
  ui.update()
  meter.update()
  shiftHud(shift.run, shift.here())
  sound.setMusic(book.settings.music)
  const hour = skyFor()
  sound.tune()?.begin(s.theme, s.level, hour !== null && hour < 6)
  resumeClock()
}
function restart() {
  if (onShift()) return
  if (preview || (!book.canRide(s.level) && guest?.level !== s.level)) return
  prepare(s.level)
  beginning = false
  switchTo('menu')
  run(true)
}
function retry() {
  if (screen !== 'ride') return
  if (rush && !onShift()) {
    restart()
    return
  }
  order(RETRY)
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
// A Night Shift stop uses the same motor with house rules set before the
// first tick. Falls take a heart. The course itself stays unchanged.
function nextStop() {
  const stop = shift.here()
  prepare(stop.level)
  e.houseRules(stop.rule, shift.run.perks)
  if (screen === 'finish' || screen === 'replay') switchTo('menu')
  if (screen === 'menu') voyage?.park()
  beginning = true
  launch(true)
}
function startShift(seed) {
  wardrobeUI.returnLoan()
  rush = false
  skyBefore = shift.best.stop
  shift.begin(seed, pages.heat)
  nextStop()
}
function leaveShift() {
  const run = shift.leave()
  if (!run) return
  book.deposit(run.coins)
  const cards = styles.note({ stop: run.stop + Number(run.won), dawns: Number(run.won) })
  const paid = errands.finish({ ...nothing, stop: run.stop + Number(run.won) })
  book.deposit(paid.coins + cards.reduce((n, c) => n + c.coins, 0))
  wardrobeUI.showWallet()
  shiftHud(null)
  view.setHour(skyFor())
}
function endShift() {
  ui.exit(false)
  const last = s.level
  leaveShift()
  select(book.canRide(last) ? last : book.frontier)
}
const nothing = {
  coins: 0,
  won: 0,
  count: Array(11).fill(0),
  crumbs: 0,
  flow: 0,
  flair: 0,
  clean: false,
}
function nightResult() {
  const run = shift.run
  const reached = run.stop + Number(run.won)
  return (
    'Mimo Night Shift · ' +
    new Date(dayNumber() * 86400000).toISOString().slice(0, 10) +
    '\n' +
    Array.from({ length: stops }, (_, i) =>
      i < reached ? '🌕' : i === reached ? '🌘' : '🌑',
    ).join('') +
    ' ' +
    reached +
    '/' +
    stops +
    ' · ' +
    run.score.toLocaleString('en-US') +
    ' style'
  )
}
async function copy(text, button, done) {
  const old = button.textContent
  try {
    await navigator.clipboard.writeText(text)
    button.textContent = done
  } catch {
    button.textContent = 'Copy blocked'
  }
  setTimeout(() => {
    button.textContent = old
  }, 1800)
}
// Buttons inside the cards. Returns true when the card is finished with.
function action(data, card) {
  if (data.heat !== undefined) {
    pages.setHeat(Number(data.heat))
    ui.open('shift', false)
    return true
  }
  if (data.treat !== undefined) {
    if (shift.take(data.treat)) {
      ui.exit(false)
      nextStop()
    }
    return true
  }
  switch (data.act) {
    case 'nightGo':
    case 'nightAny':
      ui.exit(false)
      startShift(data.act === 'nightGo' ? dayNumber() : Math.floor(Math.random() * 2 ** 31))
      return true
    case 'nightAgain':
      ui.exit(false)
      leaveShift()
      select(book.last)
      ui.open('shift')
      return true
    case 'nightEnd':
    case 'nightHome':
      endShift()
      return true
    case 'nightShare':
      copy(nightResult(), by('content').querySelector('[data-act=nightShare]'), 'Copied')
      return true
    case 'guestGo':
      ui.exit(false)
      select(guest.level)
      run(true)
      return true
    case 'retry':
      if (!onShift()) return false
      ui.exit(false)
      retry()
      return true
  }
  return false
}
function finishRide() {
  const count = meter.count()
  const base = {
    count,
    coins: s.pocket,
    crumbs: s.crumbs,
    flow: s.flowBest,
    flair: s.flair,
    clean: s.clean,
    won: 1,
  }
  lastRide = { ...ride, result: s.result, runs: tape.runs.map(run => [...run]) }
  if (onShift()) {
    lastStop = shift.deliver({
      flair: s.flair,
      coins: s.pocket,
      seconds: s.result / 120,
      par: s.par / 120,
    })
    const paid = errands.finish({ ...base, stop: shift.run.stop + 1 })
    const { fresh } = styles.ride({ ...base, level: s.level, won: false })
    shift.run.coins += paid.coins + fresh.reduce((n, c) => n + c.coins, 0)
    return
  }
  const row = book.rows[s.level - 1]
  const faster = !row.best || s.result < row.best
  const own = book.canRide(s.level)
  improved = book.win(vm, { rush, splits })
  const beat = !!rival?.active && s.result < rival.ride.result
  const rank = rankOf(vm, s.flair)
  if (own && (faster || !styles.rows[s.level - 1].tape)) {
    const text = encode(lastRide)
    if (text.length < 48000) styles.keep(s.level, text)
  }
  const { record, fresh } = styles.ride({
    ...base,
    level: s.level,
    won: own,
    rank,
    beat,
    guest: rivalKind === 'guest',
  })
  const paid = errands.finish({ ...base, beat, stop: 0 })
  const more = styles.note({ streak: paid.streak })
  const cardsFound = fresh.concat(more)
  book.deposit(paid.coins + cardsFound.reduce((n, c) => n + c.coins, 0))
  finishCard({
    s,
    record,
    result: rank,
    beat,
    errands: paid,
    cardsFound,
    rival: rival?.active
      ? {
          name: { guest: 'their ghost', self: 'your best', house: 'Mimo’s line' }[rivalKind],
          result: rival.ride.result,
        }
      : null,
  })
}
function startReplay() {
  if (!lastRide || screen !== 'finish') return
  playback = player(vm, lastRide)
  rival?.hide()
  done = false
  beginning = false
  reel.reset()
  by('reelName').textContent = coursesByName[lastRide.level - 1]
  by('reelNote').textContent = format(lastRide.result) + ' s'
  by('reelClip').hidden = !clip.supported
  switchTo('replay')
  sound.equip(wardrobeUI.value.cheese)
  sound.set(book.settings.sound)
  sound.tune()?.begin(s.theme, s.level)
  resumeClock()
}
function closeReplay() {
  if (screen !== 'replay') return
  finishClip()
  // Finish the same tape without painting. The award card needs its state.
  while (playback && !playback.done && s.phase !== 2) playback.step()
  for (let i = 0; i < 335; i++) e.advance(0)
  playback = null
  done = true
  sound.stop()
  sound.tune()?.end()
  switchTo('finish')
  measureFinish()
  resumeClock()
}
function finishClip(save = false) {
  by('reelClip').setAttribute('aria-pressed', 'false')
  by('reelClip').textContent = 'Save clip'
  if (clip.busy) clip.stop(save ? 'mimo-' + String(s.level).padStart(2, '0') : '')
}
function photo() {
  draw()
  canvas.toBlob(blob => {
    if (!blob) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'mimo-' + String(s.level).padStart(2, '0') + '.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 9000)
  }, 'image/png')
}
if (!preview) {
  by('nightChip').onclick = () => ui.open('shift')
  by('errandChip').onclick = () => ui.open('errands')
  by('guestChip').onclick = () => ui.open('guest')
  by('replay').onclick = startReplay
  by('reelClose').onclick = closeReplay
  by('reelPhoto').onclick = photo
  by('reelClip').onclick = () => {
    if (clip.busy) return finishClip(true)
    // Start again from the first tick so the clip holds the whole ride.
    playback = player(vm, lastRide)
    reel.reset()
    if (!clip.start()) return
    by('reelClip').setAttribute('aria-pressed', 'true')
    by('reelClip').textContent = 'Stop and save'
  }
  by('dare').onclick = event => {
    if (!lastRide) return
    const link = location.href.split(/[?#]/)[0] + '#ride=' + encode(lastRide)
    copy(link, event.currentTarget, 'Link copied')
  }
  window.addEventListener('keydown', event => {
    if (screen !== 'replay' || ui.modal()) return
    if (['Escape', 'KeyP', 'Enter', 'NumpadEnter'].includes(event.code)) {
      if (event.target.closest?.('#reelBar button') && event.code !== 'Escape') return
      event.preventDefault()
      closeReplay()
    }
  })
  window.addEventListener('hashchange', () => {
    const next = challenge()
    if (!next) return
    guest = next
    chips()
    if (screen === 'menu' && !ui.modal()) ui.open('guest')
  })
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
  } else if (screen === 'replay') {
    for (let i = 0; i < n; i++) {
      playback.step()
      if (sound.ready && s.phase !== 2) sound.observe(s, a.deck)
      if (s.phase === 2 && !done) {
        done = true
        sound.stop()
        sound.tune()?.cadence(true)
      }
    }
    if (!done) {
      sound.mix()
      follow(n)
    }
    if (done && s.duration > 420) {
      const save = clip.busy
      if (save) finishClip(true)
      closeReplay()
    }
  } else {
    for (let i = 0; i < n; i++) {
      if (done) e.advance(0)
      else {
        tape.push(controls.step(vm, pad?.using ? pad.read() : null))
        rival?.step()
      }
      if (!done && sound.ready) sound.observe(s, a.deck)
      if (!done && s.checkpoint > previousMark) {
        previousMark = s.checkpoint
        splits[s.checkpoint - 1] = s.clock + s.penalty
      }
      if (!done && rush && !s.clean) {
        ui.open('lost')
        return
      }
      if (!done && s.falls > falls) {
        falls = s.falls
        sound.tune()?.fall()
        if (onShift()) {
          if (!shift.fall()) closing = 74
          shiftHud(shift.run, shift.here())
        }
      }
      if (closing > 0 && --closing === 0) {
        sound.stop()
        sound.tune()?.end()
        ui.open('dawn')
        return
      }
      if (s.phase === 2 && !done && !closing) {
        done = true
        finishRide()
        sound.tune()?.cadence(true)
        wardrobeUI.showWallet()
        recorded = s.result
        sound.stop()
        controls.clear()
      }
    }
    if (screen === 'ride') {
      ui.update()
      meter.update()
      if (!done) {
        sound.mix()
        follow(n)
      }
      if (done && onShift()) {
        if (s.duration < (still() ? 5 : 190)) return
        ui.open(shift.run.over ? 'dawn' : 'treat')
      } else if (done && s.duration >= (still() ? 5 : 335)) {
        switchTo('finish')
        ui.arrive(improved)
        measureFinish()
      }
    }
  }
}
// The band listens to the thread first and to the speed second.
function follow(ticks) {
  const lift = Math.min(1, Math.max(0, (s.flow - 1) / 6)) * 0.72
  const roll = Math.min(1, s.pace / 8) * 0.24
  sound.tune()?.follow(s.phase === 0 ? 0.06 + lift + roll : 0.05, ticks / hz)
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
  if (screen === 'replay' && !done) framing = reel.frame()
  if (screen === 'ride' && rival?.active) rival.draw(s, s.time, quality.pressure)
  else rival?.hide()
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
    (!still() ||
      screen === 'ride' ||
      screen === 'replay' ||
      (screen === 'outfit' && wardrobeUI.rotating))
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
  rival?.dispose()
  view.dispose()
}
function changedVisibility() {
  resetClock()
  sound.stop()
  if (document.hidden) sound.tune()?.hush()
  else if (!held) sound.tune()?.wake()
  if (document.hidden && screen === 'ride' && !held && !done) ui.open('pause')
  if (!document.hidden) schedule()
}
function resize() {
  if (destroyed) return
  measureFinish()
  if (held || __WHEEL_INSPECT__) draw()
  else schedule()
}
window.addEventListener('blur', () => {
  if (!preview && screen === 'ride' && !held && !done) ui.open('pause')
})
function unlockRide() {
  if (screen !== 'ride' || held) return
  if (!sound.ready && book.settings.sound) sound.prepare()
  sound.tune()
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
if (!preview) {
  voyage.enter()
  chips()
}
if (!preview && !skipIntro && (wardrobeUI.preview || params.get('shop') === '1')) wardrobeUI.open()
if (guest && !skipIntro) {
  select(guest.level)
  ui.open('guest')
}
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
    rival: rival?.active
      ? { kind: rivalKind, result: rival.ride.result, cs: rival.s.cs, clock: rival.clock }
      : null,
    shift: shift.run ? { ...shift.run, route: shift.run.route } : null,
    errands: errands.today(),
    tape: lastRide ? encode(lastRide) : '',
    hour: view.hour,
    shot: reel.shot,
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
