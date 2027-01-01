import { createTurns } from '@veyra-lang/engine/app'
import { language } from './messages.mjs'

const by = id => document.getElementById(id)
const t = language.text
const point = cell => String.fromCharCode(65 + (cell % 13)) + (1 + Math.floor(cell / 13))
const text = (id, value) => {
  if (by(id).textContent !== value) by(id).textContent = value
}
const tip = (node, value) => {
  node.setAttribute('aria-label', value)
  node.title = value
}
const disable = (el, off) => el.setAttribute('aria-disabled', String(off))

// This is a second presentation of the same state. No path finding,
// movement, danger checks or reward rules are duplicated in the page.
export function deliveryTurns({ tape, sim, command, exit, changeLanguage }) {
  const moves = createTurns(tape, { every: 6 })
  const page = document.createElement('main')
  page.id = 'turnBoard'
  page.hidden = true
  page.innerHTML = `
  <div class="chartHead">
    <div><div class="chartBrand" data-message="name"></div><h1 tabindex="-1" id="turnTitle" data-message="turnTitle"></h1></div>
    <div class="chartTools"><button id="turnLanguage" data-message="switch"></button><button id="toScene" data-message="toMap"></button></div>
  </div>
  <p id="turnIntro" data-message="turnSub"></p>
  <p id="noDevice" data-message="noGpu" hidden></p>
  <div id="turnStatus" role="status" aria-atomic="true"></div>
  <div class="chartLayout">
    <div class="chartView">
      <table role="grid" id="dockPlan" aria-describedby="moveGuide"></table>
      <div id="legendRow"></div>
      <p id="moveGuide" data-message="phoneTurn"></p>
    </div>
    <div class="turnPanel">
      <h2 data-message="destinations"></h2>
      <div class="turnTargets"></div>
      <div class="turnInfo" id="droneInfo"></div>
      <div class="turnKeys" role="group">
        <button id="keepGoing" data-message="takeStep"></button>
        <button id="waitMove" data-message="stopStep"></button>
        <button id="backMove" data-message="prevStep"></button>
        <button id="nextMove" data-message="nextStep"></button>
      </div>
      <p id="afterAction"></p>
      <button id="clearRoute" data-message="again"></button>
    </div>
  </div>`
  document.body.append(page)
  const table = by('dockPlan')
  const cells = [],
    goals = []
  let cursor = 104,
    confirm = false
  function select(cell, focus = false) {
    if (cursor !== cell) cells[cursor].tabIndex = -1
    cursor = cell
    cells[cursor].tabIndex = 0
    if (focus) cells[cursor].focus()
  }
  const headers = table.insertRow()
  for (let x = -1; x < 13; x++) {
    const label = document.createElement('th')
    label.scope = 'col'
    label.textContent = x < 0 ? '' : String.fromCharCode(65 + x)
    headers.append(label)
  }
  for (let y = 0; y < 9; y++) {
    const row = table.insertRow(),
      n = document.createElement('th')
    n.scope = 'row'
    n.textContent = String(y + 1)
    row.append(n)
    for (let x = 0; x < 13; x++) {
      const cell = x + y * 13
      const slot = row.insertCell()
      const button = document.createElement('button')
      button.type = 'button'
      button.tabIndex = -1
      button.dataset.cell = String(cell)
      button.onfocus = () => select(cell)
      button.onclick = () => {
        select(cell)
        if (button.getAttribute('aria-disabled') !== 'true') advance(command(cell))
      }
      button.onkeydown = e => {
        if (e.ctrlKey || e.altKey || e.metaKey) return
        const next = {
          ArrowLeft: x ? cell - 1 : cell,
          ArrowRight: x < 12 ? cell + 1 : cell,
          ArrowUp: y ? cell - 13 : cell,
          ArrowDown: y < 8 ? cell + 13 : cell,
          Home: sim.state.place,
          End: 12,
        }
        if (Object.hasOwn(next, e.key)) {
          e.preventDefault()
          select(next[e.key], true)
        }
      }
      cells.push(button)
      slot.append(button)
    }
  }
  for (let i = 0; i < 4; i++) {
    const b = document.createElement('button')
    b.type = 'button'
    b.dataset.dest = String(i)
    b.innerHTML = '<span></span> <b></b>'
    b.onclick = () => {
      if (b.getAttribute('aria-disabled') !== 'true') advance(command(+b.dataset.cell))
    }
    page.querySelector('.turnTargets').append(b)
    goals.push(b)
  }
  const header = t => document.createElement(t)
  function update() {
    const { count, moves: steps, place, route, guardA, guardB } = sim.state
    const arrays = sim.vm.arrays
    const targets = [...arrays['ec_parcel.cell'].subarray(3, 6), 12]
    const picked = arrays['ec_parcel.picked'].subarray(3, 6)
    const drones = arrays['ec_rover.cell'].subarray(1, 3)
    const ended = sim.result !== 'running'
    const goalName = i => (i === 3 ? t('dockCell') : t('parcelCell', { n: i + 1 }))
    const mode =
      sim.result === 'won'
        ? t('win')
        : sim.result === 'lost'
          ? t('lost')
          : t('turnNo', { n: moves.turn })
    page.dataset.turn = String(moves.turn)
    page.dataset.tick = String(tape.tick)
    page.dataset.result = sim.result
    page.dataset.moves = String(steps)
    page.dataset.hash = sim.hash
    const message = t('turnFull', { n: moves.turn, cell: point(place), goal: point(route), count })
    const status = by('turnStatus')
    const states = [
      mode,
      t('where') + ' ' + point(place),
      t('target') + ' ' + point(route),
      t('parcels') + ' ' + count + ' / 3',
    ]
    const info = [guardA, guardB].map((code, i) =>
      t('droneText', {
        n: i + 1,
        cell: point(drones[i]),
        mode: ['', t('chase'), t('search'), t('patrol')][code],
      }),
    )
    const summary = header('span')
    summary.className = 'srOnly'
    summary.textContent = [ended ? mode : '', message, ...info].join(' ')
    status.replaceChildren(
      summary,
      ...states.map(label => {
        const b = header('span')
        b.setAttribute('aria-hidden', 'true')
        b.textContent = label
        return b
      }),
    )
    text('droneInfo', info.join(' '))
    for (const [i, b] of goals.entries()) {
      const done = !!picked[i]
      b.firstChild.textContent = goalName(i)
      b.lastChild.textContent = done ? '✓' : point(targets[i])
      b.dataset.cell = String(targets[i])
      if (done) tip(b, goalName(i) + ' · ' + t('cargoDone'))
      else {
        b.removeAttribute('aria-label')
        b.title = goalName(i) + ' · ' + point(targets[i])
      }
      b.setAttribute('aria-pressed', String(!done && targets[i] === route))
      disable(b, done || ended)
    }
    for (const [i, b] of cells.entries()) {
      const solid = arrays.nvCost[i] === 0
      const bot = drones.indexOf(i),
        mark = targets.indexOf(i),
        goal = mark >= 0 && !picked[mark]
      const labels = [point(i)]
      if (i === place) labels.push(t('where'))
      for (const [index, drone] of drones.entries())
        if (i === drone) labels.push(t('drone', { n: index + 1 }))
      if (goal) labels.push(goalName(mark))
      if (i === route) labels.push(t('target'))
      if (labels.length === 1) labels.push(t(solid ? 'wallCell' : 'emptyCell'))
      const kind =
        i === place
          ? 'van'
          : bot >= 0
            ? 'drone'
            : goal
              ? mark === 3
                ? 'dock'
                : 'parcel'
              : solid
                ? 'block'
                : 'free'
      const icon = {
        van: '◆',
        drone: '×',
        dock: '⚑',
        parcel: String(mark + 1),
        block: '',
        free: '',
      }[kind]
      if (b.textContent !== icon) b.textContent = icon
      if (b.className !== kind) b.className = kind
      tip(b, labels.join(' · '))
      disable(b, solid || ended)
      b.dataset.goal = String(route === i)
    }
    disable(by('keepGoing'), ended || route === place)
    disable(by('waitMove'), ended)
    disable(by('backMove'), !moves.canBack)
    disable(by('nextMove'), !moves.canReplay)
    text(
      'afterAction',
      ended
        ? mode
        : moves.canReplay
          ? t('branchText')
          : place === route
            ? t('waitInfo')
            : t('moreSteps'),
    )
    text('clearRoute', t(confirm ? 'stopConfirm' : 'again'))
  }
  function advance(word) {
    if (sim.result !== 'running') return
    confirm = false
    moves.advance(word)
    update()
  }
  by('keepGoing').onclick = () => {
    if (sim.state.place !== sim.state.route) advance(0)
  }
  by('waitMove').onclick = () => advance(16)
  by('backMove').onclick = () => {
    confirm = false
    moves.back()
    update()
  }
  by('nextMove').onclick = () => {
    confirm = false
    moves.replay()
    update()
  }
  by('clearRoute').onclick = () => {
    if (!confirm) {
      confirm = true
      text('clearRoute', t('stopConfirm'))
      return
    }
    tape.reset()
    confirm = false
    select(sim.state.place)
    update()
  }
  function translate() {
    for (const n of page.querySelectorAll('[data-message]')) n.textContent = t(n.dataset.message)
    table.setAttribute('aria-label', t('mapTitle'))
    page.querySelector('.turnKeys').setAttribute('aria-label', t('tools'))
    by('waitMove').title = t('orderHint')
    const tags = [
      ['van', '◆', t('where')],
      ['drone', '×', t('nearby')],
      ['dock', '⚑', t('dockCell')],
      ['block', '', t('wallCell')],
    ]
    by('legendRow').replaceChildren(
      ...tags.map(([kind, icon, label]) => {
        const li = header('span'),
          mark = header('b')
        mark.className = kind
        mark.textContent = icon
        mark.setAttribute('aria-hidden', 'true')
        li.append(mark, label)
        return li
      }),
    )
  }
  by('turnLanguage').onclick = () => {
    changeLanguage()
    translate()
    update()
  }
  by('toScene').onclick = async () => {
    const b = by('toScene')
    b.disabled = true
    try {
      if (await exit()) page.hidden = true
      else by('noDevice').hidden = false
    } finally {
      b.disabled = false
    }
  }
  return {
    get active() {
      return !page.hidden
    },
    open(noDevice = false) {
      confirm = false
      translate()
      page.hidden = false
      by('noDevice').hidden = !noDevice
      select(sim.state.place)
      update()
      by('turnTitle').focus({ preventScroll: true })
      page.scrollTop = 0
    },
  }
}
