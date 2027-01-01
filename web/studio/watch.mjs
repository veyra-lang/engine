import { createBreakpoints } from '../../packages/engine/app/debug.mjs'

// Both project editors use this panel. It observes the public state of
// the actual step, including recorded input and the final winning tick.
export function attachWatch({ game, pause, playback, step, edit, done, hz }) {
  const by = id => document.getElementById(id)
  const dialog = document.createElement('dialog')
  dialog.id = 'watchPanel'
  dialog.setAttribute('aria-labelledby', 'watchHeading')
  dialog.innerHTML = `
    <header>
      <div><div id="watchTopic">Run inspector</div><h2 id="watchHeading">Breakpoints</h2></div>
      <button type="button" id="watchClose" aria-label="Close debugger">×</button>
    </header>
    <div class="watchBody">
      <div id="watchReason" role="status" hidden></div>
      <div class="watchEdit">
        <h3>Pause when</h3>
        <form id="watchForm">
          <label>Field<select id="watchKey"></select></label>
          <label>Condition<select id="watchOp"></select></label>
          <label id="watchValue">Value<input type="number" id="watchNumber" step="any" required></label>
          <button id="watchAdd" type="submit">Add stop</button>
        </form>
        <p id="watchNote" aria-live="polite"></p>
        <ul id="watchRules"></ul>
      </div>
      <div class="watchLine">
        <h3>Game state</h3>
        <label><input type="checkbox" id="watchFilter"> Changed only</label>
      </div>
      <div id="watchScroll" tabindex="0" aria-label="Values at this tick" role="region">
        <table>
          <thead><tr><th>Field</th><th id="watchPrev">Previous</th><th id="watchNow">Current</th></tr></thead>
          <tbody id="watchValues"></tbody>
        </table>
        <p id="watchEmpty" hidden>No values changed.</p>
      </div>
    </div>
    <footer>
      <button id="watchSave">Save JSON</button>
      <button id="watchStep">Step once</button>
      <button id="watchPlay">Resume</button>
    </footer>`
  document.body.append(dialog)
  const controls = ['timing', 'timingRun'].map((id, i) => {
    const button = document.createElement('button')
    button.id = i ? 'debugRun' : 'debug'
    button.type = 'button'
    button.className = 'debugButton'
    button.setAttribute('aria-haspopup', 'dialog')
    button.setAttribute('aria-controls', 'watchPanel')
    button.textContent = 'Debug'
    button.onclick = () => open()
    by(id).after(button)
    return button
  })
  const key = by('watchKey'),
    op = by('watchOp'),
    num = by('watchNumber')
  const filter = by('watchFilter'),
    note = by('watchNote')
  const names = {
    equal: 'Equals',
    minimum: 'Reaches or exceeds',
    maximum: 'Falls to or below',
    increase: 'Increases',
    decrease: 'Decreases',
    change: 'Changes',
    on: 'Becomes true',
    off: 'Becomes false',
  }
  const format = x => (x === undefined ? '—' : String(x))
  const describe = r =>
    r.field +
    ' ' +
    names[r.when].toLowerCase() +
    (r.value === undefined ? '' : ' ' + format(r.value))
  let target, points, before, now, hit, source
  function badge() {
    for (const el of controls) {
      const n = points?.rules.length || 0
      el.classList.toggle('armed', n > 0)
      el.title = n ? 'Active breakpoints: ' + n : 'Inspect game state or pause on a change'
      el.setAttribute('aria-label', n ? 'Debug, ' + n + ' active' : 'Debug')
    }
  }
  function reset() {
    target = game()
    points = undefined
    before = now = hit = null
    filter.checked = false
    key.replaceChildren()
    badge()
  }
  function sync() {
    if (game() !== target) reset()
  }
  function setValue() {
    const number = ['minimum', 'maximum', 'equal'].includes(op.value)
    by('watchValue').hidden = !number
    num.disabled = !number
    num.step = key.value === 'tick' ? '1' : 'any'
    num.min = key.value === 'tick' ? '0' : ''
    num.value = number ? String((now[key.value] || 0) + (op.value === 'maximum' ? -1 : 1)) : ''
    if (key.value === 'tick' && +num.value < 0) num.value = '0'
    num.setCustomValidity('')
  }
  function field() {
    const v = now[key.value]
    const choices =
      typeof v === 'number'
        ? ['minimum', 'maximum', 'equal', 'change', 'increase', 'decrease']
        : ['change', 'on', 'off']
    op.replaceChildren(...choices.map(k => new Option(names[k], k)))
    if (key.value === 'tick') op.value = 'equal'
    setValue()
  }
  function renderRules() {
    const rows = points?.rules ?? []
    const list = by('watchRules')
    list.replaceChildren()
    for (const [index, rule] of rows.entries()) {
      const item = document.createElement('li')
      const del = document.createElement('button')
      del.type = 'button'
      del.textContent = 'Remove'
      del.setAttribute('aria-label', 'Remove ' + describe(rule))
      del.onclick = () => {
        points = createBreakpoints(
          now,
          rows.filter((_, i) => i !== index),
        )
        renderRules()
        by('watchAdd').focus()
      }
      const label = document.createElement('span')
      label.textContent = describe(rule)
      item.append(label, del)
      list.append(item)
    }
    by('watchAdd').disabled = rows.length >= 16
    note.classList.remove('failed')
    note.textContent = rows.length
      ? 'Stops apply at the next matching transition. Close to keep them for this session.'
      : 'Select a field below, then add a stop. You can play a recording with stops enabled.'
    badge()
  }
  function table() {
    const rows = by('watchValues')
    rows.replaceChildren()
    const stopped = new Set(hit?.stops.map(s => s.field))
    const entries = Object.keys(now)
    entries.sort((a, b) => Number(stopped.has(b)) - Number(stopped.has(a)))
    for (const name of entries) {
      const changed = !!before && now[name] !== before[name]
      if (filter.checked && !changed) continue
      const row = document.createElement('tr')
      row.className = stopped.has(name) ? 'hit' : changed ? 'changed' : ''
      const left = document.createElement('th'),
        prev = document.createElement('td'),
        next = document.createElement('td')
      left.scope = 'row'
      const pick = document.createElement('button')
      pick.type = 'button'
      pick.textContent = name
      pick.dataset.field = name
      pick.onclick = () => {
        key.value = name
        field()
        op.focus()
      }
      left.append(pick)
      prev.textContent = format(before?.[name])
      next.textContent = format(now[name])
      row.append(left, prev, next)
      rows.append(row)
    }
    by('watchEmpty').hidden = rows.childElementCount !== 0
  }
  function draw() {
    const tick = now.tick
    by('watchTopic').textContent =
      source + ' · Tick ' + tick + ' · ' + (tick / hz()).toFixed(3) + ' s'
    by('watchHeading').textContent = hit
      ? 'Breakpoint reached'
      : done()
        ? 'Final state'
        : 'Run inspector'
    by('watchReason').hidden = !hit
    by('watchReason').textContent = hit
      ? hit.stops.map(s => s.field + '   ' + format(s.from) + ' → ' + format(s.to)).join('   ·   ')
      : ''
    by('watchPrev').textContent = before ? 'Tick ' + before.tick : 'Previous'
    by('watchNow').textContent = 'Tick ' + tick
    by('watchPlay').textContent = done() ? 'Done' : edit() ? 'Play' : 'Resume'
    by('watchStep').disabled = done()
    if (!before) filter.checked = false
    filter.disabled = !before
    const keep = key.value
    key.replaceChildren(...Object.keys(now).map(k => new Option(k, k)))
    if (Object.hasOwn(now, keep)) key.value = keep
    else key.value = 'tick'
    field()
    renderRules()
    table()
  }
  function open(last = null, reached = null, recorded = playback.following) {
    sync()
    pause()
    const state = game().state
    if (
      last ||
      !now ||
      now.tick !== state.tick ||
      Object.keys(state).some(k => state[k] !== now[k])
    ) {
      before = last
      hit = reached
      source = recorded ? 'Recording' : edit() ? 'Edit' : 'Live'
    }
    now = state
    draw()
    if (!dialog.open) {
      dialog.showModal()
      by('watchClose').focus({ preventScroll: true })
    }
    by('watchScroll').scrollTop = 0
    dialog.scrollTop = 0
  }
  by('watchForm').onsubmit = event => {
    event.preventDefault()
    const test = op.value
    const next = { field: key.value, when: test }
    if (test === 'on' || test === 'off') {
      next.when = 'equal'
      next.value = test === 'on'
    } else if (!num.disabled) next.value = num.valueAsNumber
    try {
      points = createBreakpoints(now, [...(points?.rules ?? []), next])
      renderRules()
    } catch (error) {
      note.classList.add('failed')
      note.textContent = error.message
    }
  }
  key.onchange = field
  op.onchange = setValue
  filter.onchange = table
  by('watchClose').onclick = () => dialog.close()
  by('watchPlay').onclick = () => {
    dialog.close()
    if (!done()) by('play').click()
  }
  by('watchStep').onclick = () => step.click()
  by('watchSave').onclick = () => {
    const snapshot = {
      format: 'veyra.watch.1',
      source,
      rate: hz(),
      rules: points?.rules ?? [],
      before,
      now,
      hit,
    }
    const file = new Blob([JSON.stringify(snapshot, null, 2) + '\n'], { type: 'application/json' })
    const a = document.createElement('a'),
      url = URL.createObjectURL(file)
    a.href = url
    a.download = 'tick-' + now.tick + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  badge()
  return {
    sync,
    reset,
    before() {
      sync()
      return points?.rules.length || dialog.open
        ? { state: game().state, recorded: playback.following }
        : null
    },
    after(sample) {
      if (!sample) return
      let matched
      try {
        matched = points?.check(sample.state, game().state)
      } catch {
        // An applied script can change a readout. Keep the simulation
        // and input stream intact, retiring the invalid watch list.
        reset()
        open()
        note.textContent = 'The game fields changed. Add stops for the new fields.'
        return
      }
      if (matched || dialog.open) open(sample.state, matched, sample.recorded)
    },
  }
}
