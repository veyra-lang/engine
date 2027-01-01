import { deliveryTurns } from './turns.mjs'
import { dispatchControls } from './controls.mjs'
import game from 'veyra:game'
import { Simulation, Timeline } from '@veyra-lang/engine/app'
import { encodeInput } from '@veyra-lang/engine/play'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { language } from './messages.mjs'
import { harbour } from './harbour.mjs'
import { solution, pointer } from './bot.mjs'

const by = id => document.getElementById(id)
const text = (id, value) => {
  if (by(id).textContent !== String(value)) by(id).textContent = value
}
const t = language.text
document.documentElement.lang = language.locale
document.body.innerHTML = `
<header>
  <div class="mark">
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M3 16 44 5 31 43 20 29 11 36 13 24Z" fill="#ffc05b"/><path d="m13 24 24-14-17 19" fill="#b86a2f"/></svg>
    <div><small>VEYRA ENGINE</small><h1 data-message="name"></h1></div>
  </div>
  <div class="score"><div><span data-message="parcels"></span><strong id="score">0 / 3</strong></div><div><span data-message="steps"></span><strong id="steps">0</strong></div></div>
  <div class="headerTools"><button id="showTurns" data-message="turnMode"></button><button id="help" class="icon" aria-label="Как играть" title="Как играть">?</button></div>
</header>
<main>
  <div id="view" tabindex="0" role="application" aria-label="Грузовой причал. Управляйте фургоном стрелками или нажмите на плитку."></div>
  <div id="note" role="status">Подготовка причала…</div>
  <div id="sentries"><span><b id="botA"></b> <strong id="one">Патруль</strong></span><span><b id="botB"></b> <strong id="two">Патруль</strong></span></div>
  <section id="finish" hidden><p id="result"></p><button id="rewind" data-message="rewind"></button><button id="again" data-message="again"></button></section>
</main>
<footer>
  <div id="controls">
    <button id="pause" class="icon" title="Пауза или продолжить" aria-label="Продолжить"><svg viewBox="0 0 24 24" aria-hidden="true"><path id="playIcon" fill="currentColor" d="M6 3v18l15-9z"/></svg></button>
    <button id="reset" class="icon" aria-label="В начало" title="В начало"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8a9 9 0 1 1-.5 7M4 2v6h6"/></svg></button>
    <label><span><b data-message="tape"></b> <output id="time">0,0 с</output></span><input type="range" id="seek" min="0" max="1" value="0" disabled aria-label="Перейти к моменту записи"></label>
    <button id="run">Показать маршрут</button>
  </div>
  <div id="status"><span id="hint">Укажите цель на причале или используйте стрелки</span><span id="api"></span></div>
</footer>
<dialog id="guide" aria-labelledby="title">
  <h2 id="title" data-message="title"></h2>
  <p data-message="guide0"></p>
  <p data-message="guide1"></p>
  <p data-message="guide2"></p>
  <p data-message="guide3"></p>
  <div class="guide-actions"><button id="close" data-message="ok"></button><button id="changeKeys" data-message="changeKeys"></button><button id="language" data-message="switch"></button></div>
</dialog>`

async function start() {
  const capture = globalThis.veyraCapture
  const view = by('view')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const sim = new Simulation(
    game.project,
    Uint8Array.from(atob(game.wasm), c => c.charCodeAt(0)),
    { fuel: game.fuel },
  )
  const tape = new Timeline(sim, { capacity: 36000, interval: 15, maxHistory: 8 << 20 })
  let board,
    device,
    turns,
    noDevice = false
  async function prepare() {
    if (device) return true
    try {
      device = await openRenderer(view, {
        backend: capture ? 'webgl2' : 'auto',
        antialias: true,
        shadows: true,
      })
    } catch (error) {
      if (capture) throw error
      noDevice = true
      return false
    }
    board = harbour(sim)
    return true
  }
  if (capture || location.hash !== '#turns') await prepare()
  const range = by('seek')
  let bindings
  // Portrait looks east. Store world actions in the recording regardless
  // of device, camera and current keyboard or controller settings.
  const direction = bits =>
    board.portrait ? (bits & ~15) | ((bits & 3) << 2) | ((bits & 4) >> 1) | ((bits & 8) >> 3) : bits
  let playing = false,
    ordered = 0,
    elapsed = 0,
    frame = 0,
    last = 0,
    live = true,
    dirty = true,
    preroll = true,
    watching = false
  const command = cell => encodeInput(game.project, { pointer: pointer(cell) })
  const describe = (code, id) => {
    const name = ['', t('chase'), t('search'), t('patrol')][code]
    text(id, name)
    by(id).dataset.task = String(code)
  }
  const readouts = () => {
    const state = sim.state
    const won = sim.result === 'won',
      ended = sim.result !== 'running'
    const history = tape.tick < tape.latest
    text('score', state.count + ' / 3')
    text('steps', state.moves)
    const position = tile => (tile % 13) + 1 + ', ' + (Math.floor(tile / 13) + 1)
    view.setAttribute(
      'aria-label',
      t('state', { place: position(state.place), goal: position(state.route) }),
    )
    view.dataset.tile = String(state.place)
    view.dataset.goal = String(state.route)
    view.dataset.mode = sim.result
    describe(state.guardA, 'one')
    describe(state.guardB, 'two')
    by('finish').hidden = !ended
    if (ended) text('result', won ? t('win') : t('lost'))
    by('rewind').hidden = won
    range.min = tape.earliest
    range.max = Math.max(tape.latest, 1)
    range.value = tape.tick
    range.disabled = tape.latest <= tape.earliest
    const time = language.number(tape.tick / game.project.hz, 1) + ' ' + t('seconds')
    text('time', time)
    range.setAttribute('aria-valuetext', time)
    const status = history
      ? playing
        ? t('replayLive')
        : t('replayPause')
      : !playing && !preroll
        ? t('paused')
        : state.count < 3
          ? t('aim')
          : t('finalGoal')
    by('note').hidden = ended
    text('note', status)
    text(
      'hint',
      ended
        ? won
          ? t('done', { time })
          : t('retry')
        : history
          ? t('branch')
          : preroll
            ? t('hint')
            : t('scrub'),
    )
    const label = playing ? t('pause') : ended ? t('replay') : t('resume')
    by('pause').title = label
    by('pause').setAttribute('aria-label', label)
    by('playIcon').setAttribute('d', playing ? 'M5 4h5v16H5zm9 0h5v16h-5z' : 'M6 3v18l15-9z')
    text('run', watching && history ? t('takeOver') : t('demo'))
  }
  const draw = (alpha = 0) => {
    if (!device || turns?.active) return
    board.pose(tape.tick + alpha)
    const r = device.render(board.scene, board.camera)
    text(
      'api',
      (device.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2') +
        ' · ' +
        (r.calls + r.shadowCalls) +
        t('calls'),
    )
    dirty = false
  }
  const resize = () => {
    if (!device || turns?.active) return
    const w = Math.max(1, view.clientWidth),
      h = Math.max(1, view.clientHeight)
    const scale = capture ? 1 : Math.min(2, devicePixelRatio, Math.sqrt(1750000 / (w * h)))
    device.setSize(Math.round(w * scale), Math.round(h * scale))
    board.resize(w, h)
    view.dataset.orientation = board.portrait ? 'portrait' : 'landscape'
    dirty = true
    if (capture) draw()
  }
  function translate() {
    document.documentElement.lang = language.locale
    document.title = t('name')
    by('showTurns').setAttribute('aria-label', t('turnMode') + ' · ' + t('accessible'))
    for (const node of document.querySelectorAll('[data-message]'))
      node.textContent = t(node.dataset.message)
    text('botA', t('drone', { n: 1 }))
    text('botB', t('drone', { n: 2 }))
    for (const key of ['reset', 'seek', 'help']) {
      by(key).title = t(key)
      by(key).setAttribute('aria-label', t(key))
    }
  }
  by('language').onclick = () => {
    language.use(language.locale === 'ru' ? 'en' : 'ru')
    translate()
    readouts()
    dirty = true
  }
  resize()
  translate()
  readouts()
  draw()
  if (capture) {
    document.body.dataset.ready = 'true'
    if (!capture.ui) document.body.dataset.capture = 'bare'
    resize()
    globalThis.veyraGame = {
      seek(ticks, inputs) {
        const target = Math.floor(ticks + 1e-9)
        if (sim.tick > target) tape.reset()
        while (sim.tick < target && tape.step(inputs[sim.tick] ?? 0));
        readouts()
        draw(ticks - target)
        return { tick: sim.tick, outcome: sim.result, hash: sim.hash }
      },
    }
    return
  }
  const size = new ResizeObserver(resize)
  size.observe(view)
  const pause = () => {
    playing = false
    ordered = 0
    bindings?.reset()
    elapsed = 0
    last = 0
    dirty = true
    readouts()
  }
  const play = () => {
    if (sim.result !== 'running') tape.seek(tape.earliest)
    preroll = false
    playing = true
    last = 0
    dirty = true
    view.focus({ preventScroll: true })
    readouts()
  }
  const jump = target => {
    pause()
    tape.seek(target)
    preroll = false
    readouts()
  }
  const reset = () => {
    tape.reset()
    watching = false
    preroll = true
    board?.hover(-1)
    pause()
  }
  const toggle = () => (playing ? pause() : play())
  const send = word => {
    if (sim.result !== 'running') return
    ordered = word
    watching = false
    if (!playing) play()
  }
  const tick = () => {
    const actions = direction(bindings.read())
    const word = ordered || actions
    ordered = 0
    if (!word && tape.tick < tape.latest) tape.forward()
    else tape.step(word)
    dirty = true
    if (sim.result !== 'running') {
      watching = false
      pause()
    } else readouts()
  }
  by('pause').onclick = toggle
  by('reset').onclick = by('again').onclick = reset
  by('rewind').onclick = () => jump(Math.max(tape.earliest, tape.tick - 60))
  range.oninput = () => jump(+range.value)
  by('run').onclick = () => {
    if (watching && tape.tick < tape.latest) {
      pause()
      watching = false
      readouts()
      return
    }
    reset()
    const demo = new Map(solution.map(([t, cell]) => [t, command(cell)]))
    while (tape.tick < 600 && tape.step(demo.get(tape.tick + 1) ?? 0));
    if (sim.result !== 'won') throw Error('Route does not finish')
    tape.seek(0)
    watching = true
    play()
  }
  const guide = by('guide')
  // The optional menu host is installed by the visual editor's export.
  // Keep its controls and catalog out of the standalone game's script.
  let pace = 1
  const menu =
    device &&
    globalThis.veyraMenu?.({
      play,
      pause,
      watch() {
        if (watching) reset()
        by('run').click()
      },
      speed(value) {
        pace = value / 100
      },
      help() {
        guide.showModal()
      },
      view,
    })
  bindings = dispatchControls(game.project, {
    pause,
    toggle,
    busy: () => turns?.active || guide.open || menu?.active || document.hidden,
    running: () => sim.result === 'running',
    trigger: bits => send(direction(bits)),
  })
  by('help').onclick = () => {
    pause()
    guide.showModal()
  }
  by('close').onclick = () => guide.close()
  const tile = e => {
    const bounds = view.getBoundingClientRect()
    return board.tile(
      (e.clientX - bounds.left) / bounds.width,
      (e.clientY - bounds.top) / bounds.height,
    )
  }
  view.onpointermove = e => {
    if (e.pointerType === 'mouse') {
      board.hover(tile(e))
      dirty = true
    }
  }
  view.onpointerleave = () => {
    board?.hover(-1)
    dirty = true
  }
  view.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    const goal = tile(e)
    if (goal >= 0) {
      e.preventDefault()
      board?.hover(-1)
      send(command(goal))
    }
  }
  window.addEventListener('keydown', e => {
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.defaultPrevented ||
      guide.open ||
      bindings.editing ||
      turns?.active ||
      menu?.active ||
      e.target === range
    )
      return
    if (e.code === 'KeyK' && !e.repeat) {
      e.preventDefault()
      bindings.open()
      return
    }
    if (menu && e.code === 'KeyM' && !e.repeat) {
      menu.open()
      return
    }
    if (e.code === 'KeyP' && !e.repeat) {
      e.preventDefault()
      toggle()
      return
    }
    if (e.code === 'KeyR' && !e.repeat) {
      reset()
      return
    }
    if (e.repeat || (e.target.tagName === 'BUTTON' && e.code === 'Space')) return
    if (bindings.key(e.code, true)) e.preventDefault()
  })
  window.addEventListener('keyup', e => bindings.key(e.code, false))
  window.addEventListener('blur', () => {
    if (playing) pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) pause()
  })
  const loop = now => {
    if (!live || turns?.active) return
    if (playing) {
      elapsed += Math.min(0.18, last ? (now - last) / 1000 : 0) * game.project.hz * pace
      last = now
      while (elapsed >= 1 && playing) {
        elapsed -= 1
        tick()
      }
    }
    if (dirty || (playing && !reduced)) draw(reduced ? 0 : elapsed)
    frame = requestAnimationFrame(loop)
  }
  turns = deliveryTurns({
    sim,
    tape,
    command,
    changeLanguage: () => by('language').click(),
    exit: async () => {
      if (!(await prepare()) || !live) return false
      delete document.body.dataset.turns
      pause()
      bindings.reset()
      requestAnimationFrame(() => {
        if (!live || turns.active) return
        resize()
        draw()
        view.focus({ preventScroll: true })
        frame = requestAnimationFrame(loop)
      })
      return true
    },
  })
  const openTurns = () => {
    pause()
    watching = false
    preroll = false
    cancelAnimationFrame(frame)
    document.body.dataset.turns = 'yes'
    turns.open(noDevice)
  }
  by('showTurns').onclick = openTurns
  if (!device) openTurns()
  else frame = requestAnimationFrame(loop)
  document.body.dataset.ready = 'true'
  window.addEventListener('pagehide', e => {
    if (e.persisted) return
    live = false
    cancelAnimationFrame(frame)
    bindings.dispose()
    menu?.dispose()
    size.disconnect()
    tape.dispose()
    board?.dispose()
    device?.dispose()
  })
}
start().catch(err => {
  console.error(err)
  text('note', 'Для игры нужен WebGL 2 или WebGPU. ' + err.message)
})
