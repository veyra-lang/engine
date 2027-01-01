import { Pad } from './gamepad/index.mjs'

const keys =
  /^(?:Key[A-Z]|Digit[0-9]|Space|Enter|ShiftLeft|ShiftRight|Arrow(?:Left|Right|Up|Down)|Backspace|Tab|Escape|BracketLeft|BracketRight|Backquote|Backslash|Comma|Period|Minus|Equal|Quote|Semicolon|Slash|Numpad(?:[0-9]|Add|Subtract|Divide|Multiply|Decimal|Enter))$/
const name = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/
const safe = s =>
  typeof s === 'string' && name.test(s) && !['__proto__', 'prototype', 'constructor'].includes(s)
const axes = ['leftX', 'leftY', 'rightX', 'rightY']
const options = ['keys', 'pad', 'touch']
const digital = Object.entries(Pad)
const directions = axes.flatMap(k => [k + '-', k + '+'])
export const padControls = Object.freeze([...Object.keys(Pad), ...directions])
function accepts(kind, code) {
  if (typeof code !== 'string') return false
  return kind === 'keys'
    ? keys.test(code)
    : kind === 'pad'
      ? padControls.includes(code)
      : kind === 'touch'
        ? safe(code)
        : false
}
function read(raw) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 30)
    throw RangeError('Use 1 to 30 input actions.')
  const seen = new Set(),
    byDevice = { keys: new Map(), pad: new Map(), touch: new Map() }
  const rows = Array.from(raw, (item, i) => {
    if (!safe(item?.id) || seen.has(item.id)) throw TypeError('Expected unique action IDs.')
    const row = { id: item.id }
    seen.add(row.id)
    for (const kind of options) {
      const list = item[kind]
      if (!Array.isArray(list) || list.length > 8)
        throw RangeError('Expected up to eight controls of each kind.')
      row[kind] = Array.from(list, (code, slot) => {
        if (!accepts(kind, code)) throw TypeError('Invalid ' + kind + ' control.')
        if (byDevice[kind].has(code)) throw RangeError('The control is already in use.')
        byDevice[kind].set(code, { index: i, bit: 1 << i, slot })
        return code
      })
    }
    return row
  })
  return { rows, byDevice }
}
const copy = rows =>
  rows.map(({ id, keys, pad, touch }) => ({
    id,
    keys: [...keys],
    pad: [...pad],
    touch: [...touch],
  }))

// Bindings are presentation state. The action order is fixed, so a remap
// never changes the bits already stored in a recording. Event latches
// survive a full press and release between consecutive fixed ticks.
export function createInputMap(actions, { threshold = 0.55, release = 0.35 } = {}) {
  if (!Array.isArray(actions)) throw TypeError('Expected an array of actions.')
  if (!actions.length || actions.length > 30) throw RangeError('Use 1 to 30 input actions.')
  if (
    !Number.isFinite(threshold) ||
    !Number.isFinite(release) ||
    release < 0 ||
    threshold <= release ||
    threshold > 1
  )
    throw RangeError('Input release must be smaller than the activation threshold.')
  const initial = read(
    actions.map(a => ({
      id: a?.id,
      keys: a?.keys ?? [],
      pad: a?.pad ?? [],
      touch: a?.touches ?? [],
    })),
  )
  let map = initial,
    down = 0,
    pressed = 0,
    released = 0
  const held = new Set(),
    buttons = new Set(),
    pointers = new Map()
  const inputBlocked = new Set(),
    padBlocked = new Set()
  const contacts = new Map(),
    touchBlocked = new Set()
  const flags = { keys: 0, pad: 0, touch: 0 }
  const update = () => {
    const next = flags.keys | flags.pad | flags.touch
    pressed |= next & ~down
    released |= down & ~next
    down = next
  }
  function collect(kind, codes) {
    let mask = 0
    const lookup = map.byDevice[kind]
    for (const code of codes) mask |= lookup.get(code)?.bit ?? 0
    flags[kind] = mask
    update()
  }
  function row(id) {
    const i = map.rows.findIndex(a => a.id === id)
    if (i < 0) throw RangeError('Unknown input action.')
    return i
  }
  function owner(kind, code) {
    if (!accepts(kind, code)) throw TypeError('Invalid input control.')
    const current = map.byDevice[kind].get(code)
    return current ? { id: map.rows[current.index].id, slot: current.slot } : null
  }
  function reset(wait = false) {
    if (!wait) {
      inputBlocked.clear()
      padBlocked.clear()
      touchBlocked.clear()
    } else {
      for (const pointer of pointers.keys()) touchBlocked.add(pointer)
      for (const code of held) inputBlocked.add(code)
      for (const code of buttons) padBlocked.add(code)
    }
    held.clear()
    buttons.clear()
    pointers.clear()
    contacts.clear()
    flags.keys = flags.pad = flags.touch = down = pressed = released = 0
  }
  function commit(next) {
    if (
      next.rows.length !== initial.rows.length ||
      next.rows.some((a, i) => a.id !== initial.rows[i].id)
    )
      throw RangeError('Bindings must match the original action order.')
    reset(true)
    map = next
  }
  function bind(id, kind, slot, code, { swap = false } = {}) {
    if (!options.includes(kind) || typeof swap !== 'boolean')
      throw TypeError('Invalid binding options.')
    const rows = copy(map.rows),
      i = row(id),
      list = rows[i][kind]
    if (!Number.isInteger(slot) || slot < 0 || slot > list.length || slot >= 8)
      throw RangeError('Invalid control slot.')
    if (code === null) {
      if (slot === list.length) throw RangeError('Empty control slot.')
      list.splice(slot, 1)
    } else {
      const current = owner(kind, code)
      if (list[slot] === code) return
      if (current) {
        if (!swap || slot === list.length) throw RangeError('The control is already in use.')
        rows[row(current.id)][kind][current.slot] = list[slot]
      }
      list[slot] = code
    }
    commit(read(rows))
  }
  function key(code, isDown) {
    if (typeof isDown !== 'boolean') throw TypeError('Expected a boolean key state.')
    if (!accepts('keys', code)) return false
    if (!isDown) inputBlocked.delete(code)
    if (!map.byDevice.keys.has(code)) return false
    if (inputBlocked.has(code) || held.has(code) === isDown) return true
    if (isDown) held.add(code)
    else held.delete(code)
    collect('keys', held)
    return true
  }
  function touch(pointer, code) {
    if (!Number.isSafeInteger(pointer)) throw TypeError('Expected a numeric pointer ID.')
    if (touchBlocked.has(pointer)) {
      if (code === null) touchBlocked.delete(pointer)
      return
    }
    if (code !== null && !map.byDevice.touch.has(code)) throw RangeError('Unknown touch control.')
    const old = pointers.get(pointer)
    if (old === code) return
    if (code !== null && old === undefined && pointers.size + touchBlocked.size >= 32)
      throw RangeError('Too many simultaneous pointers.')
    if (old !== undefined) {
      const count = contacts.get(old) - 1
      if (count > 0) contacts.set(old, count)
      else contacts.delete(old)
    }
    if (code === null) pointers.delete(pointer)
    else {
      pointers.set(pointer, code)
      contacts.set(code, (contacts.get(code) ?? 0) + 1)
    }
    collect('touch', contacts.keys())
  }
  function gamepad(frame) {
    if (frame == null) {
      buttons.clear()
      padBlocked.clear()
      flags.pad = 0
      update()
      return
    }
    const mask = frame.down,
      edges = frame.pressed ?? 0
    if (
      !Number.isInteger(mask) ||
      mask < 0 ||
      mask > 65535 ||
      !Number.isInteger(edges) ||
      edges < 0 ||
      edges > 65535
    )
      throw RangeError('Expected a standard gamepad button mask.')
    for (const axis of axes)
      if (frame[axis] !== undefined && (!Number.isFinite(frame[axis]) || Math.abs(frame[axis]) > 1))
        throw RangeError('Expected normalized gamepad axes.')
    let tap = 0
    function apply(code, on, pulse = false) {
      const blocked = padBlocked.has(code)
      if (!on) {
        padBlocked.delete(code)
        if (pulse && !blocked && !buttons.has(code)) tap |= map.byDevice.pad.get(code)?.bit ?? 0
        buttons.delete(code)
      } else if (!blocked) buttons.add(code)
    }
    for (const [code, bit] of digital) apply(code, !!(mask & bit), !!(edges & bit))
    for (let i = 0; i < directions.length; i++) {
      const code = directions[i],
        value = (frame[axes[i >> 1]] ?? 0) * (i & 1 ? 1 : -1)
      apply(code, buttons.has(code) || padBlocked.has(code) ? value > release : value >= threshold)
    }
    const before = down
    collect('pad', buttons)
    pressed |= tap & ~before
    released |= tap & ~down
  }
  return {
    owner,
    bind,
    key,
    touch,
    gamepad,
    reset,
    has(kind, code) {
      return accepts(kind, code) && map.byDevice[kind].has(code)
    },
    snapshot() {
      return { format: 'veyra.inputs.1', actions: copy(map.rows) }
    },
    restore(data) {
      if (data?.format !== 'veyra.inputs.1') throw TypeError('Unrecognized input map.')
      commit(read(data.actions))
    },
    defaults() {
      commit(initial)
    },
    read(consume = true) {
      const state = { down, pressed, released }
      if (consume) pressed = released = 0
      return state
    },
  }
}
