import { controls as K } from './runtime.mjs'
import { Pad } from '../../packages/engine/gamepad/index.mjs'
import { analog, feed } from './tape.mjs'
const map = new Map([
  ['KeyW', K.forward],
  ['ArrowUp', K.forward],
  ['KeyS', K.brake],
  ['ArrowDown', K.brake],
  ['KeyK', K.brake],
  ['KeyA', K.left],
  ['ArrowLeft', K.left],
  ['KeyD', K.right],
  ['ArrowRight', K.right],
  ['KeyQ', K.leanLeft],
  ['KeyE', K.leanRight],
  ['KeyJ', K.leanLeft],
  ['KeyL', K.leanRight],
  ['Space', K.jump],
  ['KeyI', K.jump],
  ['KeyR', K.retry],
])
const clip = x => Math.max(-1, Math.min(1, x))
const horizontal = mask => Number(!!(mask & K.right)) - Number(!!(mask & K.left))
// Returns the command it gave to the motor, ready for a tape.
export function driveWheel(engine, mask, angle = 0, pad = null) {
  let code = mask
  if ((pad || angle !== 0) && !(mask & K.retry)) {
    const buttons = pad ? pad.down | pad.pressed : 0
    const lean =
      Number(!!(mask & K.leanRight)) -
      Number(!!(mask & K.leanLeft)) +
      Number(!!(buttons & Pad.rightShoulder)) -
      Number(!!(buttons & Pad.leftShoulder))
    code = analog(
      mask & K.forward ? 1 : (pad?.rightTrigger ?? 0),
      clip(angle + horizontal(mask) + (pad?.leftX ?? 0)),
      clip(lean + (pad?.rightX ?? 0)),
      mask & K.brake || buttons & Pad.east ? 1 : (pad?.leftTrigger ?? 0),
      !!(mask & K.jump || buttons & Pad.south),
    )
  }
  feed(engine, code)
  return code
}
export function bindInputs({
  stage,
  steer,
  mode,
  run,
  pause,
  restart,
  clearDialog,
  modal,
  enabled,
}) {
  let cruise = false,
    angle = 0,
    steerId = null,
    pulse = 0,
    touch = matchMedia('(pointer:coarse)').matches
  // A contact owns only its own buttons. A second thumb or a keyboard
  // shortcut can hold the same action without getting cancelled on release.
  const pressed = new Map()
  const contacts = new Map()
  const pads = [...stage.querySelectorAll('[data-key]')]
  const dial = stage.querySelector('.dial')
  const brake = stage.querySelector('.brake')
  const jump = stage.querySelector('.jump')
  const knob = steer.querySelector('i')
  function device(on) {
    touch = on
    document.body.classList.toggle('touch', on)
  }
  device(touch)
  function showSteer(mask) {
    const x = clip(angle + horizontal(mask))
    knob.style.left = 50 + x * 30 + '%'
    steer.classList.toggle('leftward', x < -0.29)
    steer.classList.toggle('rightward', x > 0.29)
    steer.setAttribute('aria-valuenow', x.toFixed(2))
    steer.setAttribute(
      'aria-valuetext',
      x === 0 ? 'Straight' : (x < 0 ? 'Left ' : 'Right ') + Math.round(Math.abs(x) * 100) + '%',
    )
  }
  function turn(x = 0) {
    angle = clip(x)
    showSteer(keys())
  }
  function keys() {
    let out = cruise ? K.forward : 0
    for (const k of pressed.values()) out |= k
    return out
  }
  function showPads() {
    const down = keys()
    for (const button of pads) {
      const on = !!(down & Number(button.dataset.key))
      button.classList.toggle('active', on)
      button.setAttribute('aria-pressed', String(on))
    }
    showSteer(down)
  }
  function press(id, key) {
    const before = pressed.get(id) ?? 0
    if (before === key) return
    if (key) pressed.set(id, key)
    else pressed.delete(id)
    pulse |= key & ~before & (K.jump | K.retry)
    showPads()
  }
  function lift(id, cancel = false) {
    contacts.delete(id)
    if (cancel) pulse &= ~(pressed.get(id) ?? 0)
    if (pressed.delete(id)) showPads()
    if (id === steerId) {
      steerId = null
      turn(0)
    }
  }
  function clear(keepCruise = false) {
    if (!keepCruise) cruise = false
    pressed.clear()
    contacts.clear()
    steerId = null
    pulse = 0
    turn()
    showPads()
  }
  function begin(auto) {
    clear()
    cruise = auto
  }
  function step(vm, pad) {
    if (pad && pad.rightTrigger > 0.1) cruise = false
    const mask = keys() | pulse
    pulse = 0
    return driveWheel(vm.e, mask, angle, pad)
  }
  function setPointer(event) {
    if (event.pointerType === 'touch' || event.pointerType === 'pen') {
      if (!touch) device(true)
      if (mode() === 'ride' && !modal() && event.target.closest?.('[data-key],#steer'))
        cruise = true
    }
  }
  function direct(event) {
    const rect = steer.getBoundingClientRect()
    const value = (event.clientX - rect.left - rect.width * 0.5) / (rect.width * 0.383)
    turn(Math.abs(value) < 0.063 ? 0 : value)
  }
  function down(event, origin) {
    if (mode() !== 'ride' || modal() || event.button !== 0) return
    const id = event.pointerId
    if (origin === 'steer' && steerId !== null) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(id)
    contacts.set(id, {
      origin,
      lower: origin === K.brake || origin === K.jump,
      lean: origin === K.leanLeft || origin === K.leanRight ? origin : 0,
    })
    if (origin === 'steer') {
      steerId = id
      direct(event)
    } else press(id, origin)
  }
  function move(event) {
    const id = event.pointerId
    const contact = contacts.get(id)
    if (!contact || mode() !== 'ride' || modal()) return
    const { origin } = contact
    if (!touch) {
      if (id === steerId) direct(event)
      return
    }
    const driving = origin === 'steer' || origin === K.brake
    const upper = (driving ? steer : dial).getBoundingClientRect()
    const lower = (driving ? brake : jump).getBoundingClientRect()
    // Leave the gap neutral so a thumb resting on an edge cannot alternate
    // between actions. Crossing back to the top re-arms a deliberate jump.
    if (event.clientY >= lower.top + 2) contact.lower = true
    else if (event.clientY <= upper.bottom - 2) contact.lower = false
    if (driving) {
      const wantsSteer = origin === 'steer' || !contact.lower
      if (wantsSteer && (steerId === null || steerId === id)) {
        steerId = id
        direct(event)
      } else if (!wantsSteer && steerId === id) {
        steerId = null
        turn()
      }
      press(id, origin === K.brake || contact.lower ? K.brake : 0)
    } else {
      if (!contact.lower) {
        const offset = event.clientX - (upper.left + upper.width * 0.5)
        if (offset < -4) contact.lean = K.leanLeft
        else if (offset > 4) contact.lean = K.leanRight
      } else if (origin === K.jump) contact.lean = 0
      const leaps = origin === K.jump || contact.lower
      press(id, contact.lean | (leaps ? K.jump : 0))
    }
  }
  if (enabled) {
    window.addEventListener('keydown', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
      if (mode() === 'outfit') return
      const code = event.code
      if (modal()) {
        if (code === 'Escape' || code === 'KeyP') {
          event.preventDefault()
          clearDialog()
        }
        return
      }
      if (mode() === 'finish') {
        if (code === 'KeyR') {
          event.preventDefault()
          restart()
        }
        return
      }
      if (code === 'Escape' || code === 'KeyP') {
        event.preventDefault()
        if (!event.repeat) pause()
        return
      }
      // Space and Enter activate a focused control, including Pause. With
      // focus on the scene they retain the ordinary game bindings.
      const activate = code === 'Space' || code === 'Enter' || code === 'NumpadEnter'
      const button = activate ? event.target.closest?.('button') : null
      if (button && !button.dataset.key) return
      const key = button ? Number(button.dataset.key) : map.get(code)
      if (!key) return
      if (event.repeat || pressed.has(code)) {
        event.preventDefault()
        return
      }
      if (mode() === 'menu') {
        if (key !== K.forward && key !== K.jump) return
        run(key !== K.forward)
      }
      if (mode() !== 'ride') return
      event.preventDefault()
      if (key === K.retry && event.shiftKey) {
        restart()
        return
      }
      if (key === K.forward) cruise = false
      press(code, key)
    })
    window.addEventListener('keyup', event => lift(event.code))
    window.addEventListener('pointerdown', setPointer, true)
    window.addEventListener('pointerup', e => lift(e.pointerId), true)
    window.addEventListener('pointercancel', e => lift(e.pointerId, true), true)
    window.addEventListener('lostpointercapture', e => lift(e.pointerId), true)
    stage.addEventListener('contextmenu', e => {
      if (mode() === 'ride') e.preventDefault()
    })
    for (const button of pads) {
      button.addEventListener('pointerdown', e => down(e, Number(button.dataset.key)))
      button.addEventListener('pointermove', move)
      button.addEventListener('click', e => {
        if (!e.detail && mode() === 'ride' && !modal()) pulse |= Number(button.dataset.key)
      })
    }
    steer.addEventListener('pointerdown', e => down(e, 'steer'))
    steer.addEventListener('pointermove', move)
  }
  return {
    get touch() {
      return touch
    },
    get auto() {
      return cruise
    },
    get steering() {
      return angle
    },
    keys,
    step,
    begin,
    clear,
  }
}
