import { createInputMap, padControls } from '@veyra-lang/engine/input'
import { Pad, watchGamepad } from '@veyra-lang/engine/gamepad'
import { language } from './messages.mjs'

const defaults = [
  ['left', 'leftX-'],
  ['right', 'leftX+'],
  ['up', 'leftY-'],
  ['down', 'leftY+'],
  ['south'],
]
const t = language.text
const reserved = new Set(['KeyR', 'KeyP', 'KeyM', 'KeyK', 'Escape', 'Enter', 'Tab'])
const directions = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }
const pads = {
  south: 'A / ×',
  east: 'B / ○',
  west: 'X / □',
  north: 'Y / △',
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  leftShoulder: 'L1',
  rightShoulder: 'R1',
  leftTrigger: 'L2',
  rightTrigger: 'R2',
  leftStick: 'L3',
  rightStick: 'R3',
  'leftX-': 'L ←',
  'leftX+': 'L →',
  'leftY-': 'L ↑',
  'leftY+': 'L ↓',
  'rightX-': 'R ←',
  'rightX+': 'R →',
  'rightY-': 'R ↑',
  'rightY+': 'R ↓',
}
const shown = code =>
  directions[code] ??
  pads[code] ??
  (code === 'Space' ? t('space') : code.replace(/^Key|^Digit/, ''))
const storage = 'veyra.dispatch.bindings.1'
const action = i => t('go' + i)
const by = id => document.getElementById(id)
export function dispatchControls(project, { pause, toggle, busy, trigger, running }) {
  const actions = project.actions.map((a, i) => ({ id: a.id, keys: a.keys, pad: defaults[i] }))
  const live = createInputMap(actions)
  const draft = createInputMap(actions)
  const panel = document.createElement('dialog')
  panel.id = 'bindings'
  panel.setAttribute('aria-labelledby', 'remapTitle')
  panel.innerHTML = `<h2 data-message="changeKeys" id="remapTitle"></h2>
    <div id="devices" role="group">
      <button type="button" data-mode="keys" data-message="keyboard"></button>
      <button type="button" data-mode="pad" data-message="gamepad"></button>
    </div>
    <div id="shortcuts"></div>
    <p role="status" id="bindingNote"></p>
    <div class="guide-actions">
      <button type="button" id="saveControls" data-message="saveControls"></button>
      <button type="button" id="defaults" data-message="defaults"></button>
      <button type="button" id="discard" data-message="discard"></button>
    </div>`
  document.body.append(panel)
  let selected = null,
    mode = 'keys',
    waiting = false
  const note = text => (by('bindingNote').textContent = text)
  function apply(data) {
    draft.restore(data)
    // A storage value cannot displace the pause, menu or accessibility keys.
    const rows = draft.snapshot().actions
    if (
      rows.some(
        (a, i) =>
          a.keys.length !== actions[i].keys.length ||
          a.pad.length !== defaults[i].length ||
          a.touch.length ||
          a.keys.some(k => reserved.has(k)) ||
          a.pad.includes('start') ||
          a.pad.includes('select'),
      )
    )
      throw Error('Invalid controls.')
    live.restore(draft.snapshot())
  }
  try {
    const raw = localStorage.getItem(storage)
    if (raw && raw.length <= 4096) apply(JSON.parse(raw))
  } catch {
    /* Local file storage can be unavailable. Keep the session playable. */
  }
  function refresh(focus) {
    for (const button of panel.querySelectorAll('[data-mode]'))
      button.setAttribute('aria-pressed', String(mode === button.dataset.mode))
    const rows = draft.snapshot().actions
    const table = by('shortcuts')
    table.replaceChildren()
    for (const [index, row] of rows.entries()) {
      const label = document.createElement('b')
      label.textContent = action(index)
      table.append(label)
      for (let i = 0; i < 2; i++) {
        const code = row[mode][i]
        if (!code) {
          table.append(document.createElement('span'))
          continue
        }
        const el = document.createElement('button')
        el.type = 'button'
        const key = row.id + '-' + i
        el.dataset.key = key
        el.setAttribute('aria-pressed', String(key === selected?.key))
        el.textContent = key === selected?.key ? '…' : shown(code)
        el.setAttribute(
          'aria-label',
          [action(index), t(i ? 'secondKey' : 'firstKey'), shown(code)].join(' · '),
        )
        el.onclick = () => {
          if (selected?.key === key) {
            cancel()
            return
          }
          selected = { key, id: row.id, slot: i, index }
          note(t(mode === 'keys' ? 'listenKeys' : 'listenPad'))
          refresh(key)
        }
        table.append(el)
        if (key === focus) el.focus({ preventScroll: true })
      }
    }
  }
  function cancel() {
    const focus = selected?.key
    selected = null
    refresh(focus)
    note(t('bindHint'))
  }
  function open() {
    if (panel.open) return
    pause()
    draft.restore(live.snapshot())
    mode = 'keys'
    for (const node of panel.querySelectorAll('[data-message]'))
      node.textContent = t(node.dataset.message)
    by('devices').setAttribute('aria-label', t('device'))
    cancel()
    panel.showModal()
    panel.scrollTop = 0
  }
  function choose(code) {
    const { id, key, slot, index } = selected
    if (
      (mode === 'keys' && reserved.has(code)) ||
      (mode === 'pad' && ['select', 'start'].includes(code))
    ) {
      note(t('takenKey'))
      return
    }
    try {
      const old = draft.owner(mode, code)
      draft.bind(id, mode, slot, code, { swap: true })
      selected = null
      refresh(key)
      const changed = old && (old.id !== id || old.slot !== slot)
      note(
        changed
          ? t('swapKeys', {
              from: action(index),
              to: action(actions.findIndex(a => a.id === old.id)),
            })
          : t('newKey', { action: action(index), key: shown(code) }),
      )
    } catch {
      note(t('badKey'))
    }
  }
  panel.addEventListener('keydown', event => {
    if (!selected) return
    if (event.code === 'Tab') {
      cancel()
      return
    }
    if (event.metaKey || event.altKey || event.ctrlKey) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat) return
    if (event.code === 'Escape') {
      cancel()
      return
    }
    if (mode === 'keys') choose(event.code)
    else note(t('listenPad'))
  })
  panel.addEventListener('cancel', e => {
    if (selected) {
      e.preventDefault()
      cancel()
    }
  })
  for (const button of panel.querySelectorAll('[data-mode]')) {
    button.onclick = () => {
      mode = button.dataset.mode
      cancel()
    }
  }
  by('defaults').onclick = () => {
    draft.defaults()
    cancel()
    note(t('resetKeys'))
  }
  by('discard').onclick = () => panel.close()
  by('saveControls').onclick = () => {
    apply(draft.snapshot())
    try {
      localStorage.setItem(storage, JSON.stringify(live.snapshot()))
    } catch {
      by('hint').textContent = t('localKeys')
    }
    panel.close()
  }
  by('changeKeys').onclick = open
  panel.onclose = () => {
    selected = null
    reset()
    if (!by('guide').open) by('view').focus({ preventScroll: true })
  }

  function checkPad(frame) {
    if (panel.open) {
      // Capture a fresh press. Wait for the stick to rest between changes.
      const code = Object.keys(Pad).find(k => frame.pressed & Pad[k])
      const axis = padControls
        .slice(16)
        .find(k => frame[k.slice(0, -1)] * (k.endsWith('-') ? -1 : 1) > 0.67)
      if (mode === 'pad' && selected && !waiting && (code || axis)) choose(code ?? axis)
      waiting = !!frame.down || !!axis
      return
    }
    if (busy()) return
    if (frame.pressed & Pad.start) {
      toggle()
      return
    }
    if (frame.pressed & Pad.select) {
      open()
      return
    }
    if (!running()) return
    live.gamepad(frame)
    const edge = live.read(false).pressed
    if (edge) trigger(edge)
  }
  const reader = watchGamepad({
    onInput: checkPad,
    onUse: on => {
      if (!on) live.gamepad(null)
    },
    onLost: () => {
      live.gamepad(null)
      waiting = false
    },
  })
  function reset() {
    live.reset()
    waiting = false
    reader.reset()
  }
  return {
    open,
    reset,
    get editing() {
      return panel.open
    },
    key(code, down) {
      if (!live.key(code, down)) return false
      if (down && running()) {
        const edges = live.read(false).pressed
        if (edges) trigger(edges)
      }
      return true
    },
    read() {
      const { down, pressed } = live.read()
      return down | pressed
    },
    dispose() {
      reader.dispose()
      panel.remove()
    },
  }
}
