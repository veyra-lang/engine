import { createCompiler } from '@veyra-lang/veyra/compiler'
import { node } from '../../packages/engine/scene.mjs'
import {
  characterHz,
  createCharacter,
  characterSource,
  readCharacter,
  sampleCharacter,
  startingRules,
  standaloneCharacter,
  readRecording,
  bindCharacter,
  toStudio,
  poses,
  knobs,
  palettes,
} from '../../packages/engine/character/index.mjs'
import { mountCharacter, characterInput } from '../../packages/engine/character/view.mjs'
import {
  watchGamepad,
  navigateGamepad,
  characterControls,
  Pad,
} from '../../packages/engine/gamepad/index.mjs'
import {
  button,
  metric,
  top,
  tools,
  hud,
  keyHints,
  touch,
  dialog,
  esc,
  label,
  tabs,
  courses,
} from './ui.mjs'
import { icon } from './icons.mjs'
import {
  destinations,
  isRoute,
  lineProgram,
  lineProject,
  inspectStep,
  authentic,
  postBook,
  unpack,
} from './routes.mjs'
import { letterbox, delta } from './book.mjs'
import { landmarks } from './landmarks.mjs'
import { circuit, dispatch, guidance } from './circuit.mjs'

const $ = id => document.getElementById(id)
const query = new URLSearchParams(location.search)
const cover = query.get('cover') === '1'
const airModule = new WebAssembly.Module(Uint8Array.from(atob(__KITE_AIR__), v => v.charCodeAt(0)))
const projectFor = id => (isRoute(id) ? lineProject(airModule, id) : sampleCharacter(id))
const initial =
  query.get('lesson') === 'camera'
    ? 'camera'
    : courses.includes(query.get('scene'))
      ? query.get('scene')
      : 'post'
const examples = {
  usual: startingRules,
  boost:
    'fn onControl() {\n    impulse = 10.8\n    if wingOpen {\n        wishSpeed = 8.5\n    }\n}',
  loft: 'fn onControl() {\n    if wingOpen && pz > -18.0 {\n        wingLift = .34\n        wishSpeed = 7.3\n    }\n}',
  mail: 'fn onControl() {\n    if grounded {\n        wishSpeed *= 1.0 + .16 * real(collected)\n    }\n}',
}
const c = {
  mode: cover || query.has('demo') ? 'demo' : query.has('tab') ? 'edit' : 'play',
  route: initial,
  tab: tabs.includes(query.get('tab')) ? query.get('tab') : 'pilot',
  pose: 'idle',
  project: projectFor(initial),
  example: 'usual',
  draft: startingRules,
  selected: 'letterA',
  modal: '',
}
if (initial === 'camera') {
  c.mode = 'lesson'
  c.behind = false
  c.freeze = matchMedia('(prefers-reduced-motion: reduce)').matches
  c.tab = 'camera'
}

let notifyTimer
function notify(message) {
  if (cover) return
  clearTimeout(notifyTimer)
  $('feedback').textContent = message
  notifyTimer = setTimeout(() => {
    $('feedback').textContent = ''
  }, 3250)
}
const angle = deg => (deg * Math.PI) / 180
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
function formatTick(tick) {
  const seconds = Math.floor(tick / characterHz)
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
const round = x => Math.round(x * 20) / 20
function download(name, data, type = 'application/json') {
  const file = URL.createObjectURL(
    new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], { type }),
  )
  const a = document.createElement('a')
  a.href = file
  a.download = 'Kite-Post-' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(file), 2500)
}
function main() {
  const canvas = $('flight'),
    input = characterInput(canvas)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let local = null
  try {
    local = window.localStorage
  } catch {}
  c.book = postBook(airModule, local)
  if (!cover && c.mode !== 'edit' && c.mode !== 'lesson' && query.get('campaign') === '1') {
    const opening = circuit[c.book.frontier() - 1]
    c.route = opening.id
    c.project = projectFor(c.route)
  }
  let expedition = null,
    art = null,
    pace = null,
    ranked = false,
    receipt = null
  function resetLine(motor) {
    art?.dispose()
    art = null
    expedition = null
    receipt = null
    if (
      c.mode === 'lesson' ||
      c.mode === 'edit' ||
      !isRoute(c.route) ||
      !authentic(airModule, c.route, motor.project)
    )
      return
    if (cover && c.route === 'post') return
    expedition = lineProgram(airModule, c.route)
    const card = dispatch(c.route)
    ranked = c.mode === 'play' && !cover && (!card || card.number <= c.book.frontier())
    if (c.route !== 'post' || pace) art = landmarks(game.view.scene, c.route)
  }
  function onStep(motor, command) {
    if (!expedition) return
    if (!inspectStep(expedition, motor.s, command)) {
      ranked = false
      return
    }
    if (expedition.wrongLeg.value && ranked) {
      c.miss = expedition.wrongLeg.value
      modal('stamp')
      return
    }
    if (ranked && expedition.finish.value && !motor.truncated) {
      ranked = false
      try {
        const take = motor.recording()
        receipt = c.book.finish(c.route, take)
        lastTake = take
      } catch {
        notify('Route completed. Up to two minutes fit in a pace flight.')
      }
    }
  }
  let pad = null,
    compiler = null,
    activeCode = startingRules,
    compiled = null,
    game = null,
    lastTake = null,
    replay = null,
    priorMessage = -1,
    dialogFocus = null
  let preview = [],
    lastShift = 0,
    orbitOffset = -0.43,
    orbitTilt = 0.118,
    drag = null,
    ghost = null,
    candidate = null
  const undo = [],
    redo = []
  function newRig(project = c.project) {
    return compiled && project.program === activeCode
      ? bindCharacter(compiled, project)
      : createCharacter(project)
  }
  function say(error) {
    const text = error instanceof Error ? error.message : String(error)
    notify(text)
    if ($('diagnostic')) $('diagnostic').textContent = text
  }
  function inactive() {
    const node = $('dialog')
    return node.childElementCount > 0
  }
  function modal(name = '') {
    c.retryLeg =
      c.mode === 'play' &&
      expedition?.anchorTick.value > 0 &&
      !expedition.finish.value &&
      !game.controller.truncated
    if (name && !c.modal) dialogFocus = document.activeElement
    c.modal = name
    input.reset()
    pad?.consumeButtons()
    for (const id of ['stage', 'bar', 'tools']) $(id).inert = !!name
    $('dialog').innerHTML = name ? dialog(c, name) : ''
    if (name)
      $('dialog')
        .querySelector(name === 'flight' || name === 'stamp' ? '.sheet > div button' : 'button')
        ?.focus({ preventScroll: true })
    else if (dialogFocus) {
      ;(c.mode === 'play' ? canvas : dialogFocus).focus({ preventScroll: true })
      dialogFocus = null
    }
  }
  function updateButtons() {
    const set = (name, disabled) => {
      const b = document.querySelector('[data-do="' + name + '"]')
      if (b) b.disabled = disabled
    }
    set('undo', !undo.length)
    set('redo', !redo.length)
    set('demo', c.mode !== 'demo' && !isRoute(c.route) && !lastTake)
  }
  function remember() {
    if (!game || c.mode === 'edit' || (c.mode === 'demo' && cover)) return
    const motor = game.controller
    if (motor.s.tick > 0 && !motor.truncated) lastTake = motor.recording()
  }
  function paint() {
    document.body.dataset.mode = cover ? 'cover' : c.mode
    document.body.dataset.tab = c.tab
    if (!cover) {
      $('bar').innerHTML = top(c)
      $('tools').innerHTML = tools(c)
      $('hud').innerHTML = hud(c)
      $('touch').innerHTML = touch(c)
      updateButtons()
    }
    input.enabled = c.mode === 'play'
    priorMessage = -1
    if (c.mode === 'play' && !cover) canvas.focus({ preventScroll: true })
  }
  function choose() {
    if (c.project.scene.nodes.some(n => n.id === c.selected)) return
    const objects = c.project.scene.nodes
    c.selected = (
      objects.find(n => n.kind === 'light') ??
      objects.find(n => n.kind === 'floor') ??
      objects[0]
    ).id
  }
  function showCandidate() {
    candidate = null
    if (c.mode !== 'edit') return
    if (c.tab === 'motion') {
      preview = game.controller.preview(i => ({ forward: 1, jump: i === 0, glide: i > 0 }), 218, 7)
    } else preview = []
    if (c.tab === 'pilot') {
      const rig = game.controller
      for (let n = 0; n < 40; n++) rig.showPose(c.pose)
    }
  }
  function install(rig, reframe = false) {
    resetLine(rig)
    game.replace(rig)
    input.reset()
    choose()
    if (reframe) game.view.frame()
    showCandidate()
  }
  function transition(mode, tab = c.tab, tape = null) {
    if (c.mode !== 'edit' && mode === 'edit') remember()
    const previous = c.mode
    modal()
    c.mode = mode
    c.tab = tab
    drag = ghost = null
    replay = tape ? { tape, index: 0, left: tape.segments[0]?.[0] ?? 0 } : null
    if (mode === 'demo' && !tape && !isRoute(c.route)) c.mode = 'play'
    if (mode !== 'play') pace = null
    const rig = newRig(tape?.project ?? c.project)
    if (mode === 'lesson' && c.freeze) {
      for (let i = 0; i < 260; i++) rig.step({ forward: rig.api.cameraInput(i) })
    }
    paint()
    install(rig, c.mode === 'edit' && tab === 'route')
    if (previous === 'edit' && c.mode === 'play') notify('New flight')
    if (!cover || !reduced.matches) game.resume()
  }
  function changed(source = c.project) {
    if (!Object.keys(source).length) return
    const size = JSON.stringify(source).length
    // Keep an explicit memory budget when imported Studio files carry art.
    undo.push(source)
    redo.length = 0
    while (undo.length > Math.min(36, Math.max(1, Math.floor(10e6 / Math.max(1, size)))))
      undo.shift()
    updateButtons()
  }
  function commit(project, { history = true, paintTools = true, reframe = false } = {}) {
    const value = readCharacter(project)
    const motor = newRig(value)
    if (history) changed(c.project)
    c.project = value
    choose()
    install(motor, reframe)
    if (paintTools) {
      const scroll = $('fields')?.scrollTop ?? 0
      $('tools').innerHTML = tools(c)
      if ($('fields')) $('fields').scrollTop = scroll
    }
    updateButtons()
  }
  function edit(update, options = {}) {
    const p = readCharacter(c.project)
    update(p)
    commit(p, options)
  }
  function history(earlier) {
    const from = earlier ? undo : redo,
      to = earlier ? redo : undo
    if (!from.length) return
    const project = from.at(-1),
      before = c.project
    commit(project, { history: false })
    from.pop()
    to.push(before)
    c.draft = project.program
    if ($('logic')) $('logic').value = c.draft
    updateButtons()
  }
  function course(name, action = '') {
    const card = dispatch(name)
    if (!courses.includes(name) && !card) return
    if (card && card.number > c.book.frontier()) return
    const project = projectFor(name)
    const record = action === 'watch' || action === 'race' ? c.book.entry(name).fast : null
    if ((action === 'watch' || action === 'race') && !record) return
    pace = action === 'race' ? record : null
    if (c.mode === 'edit') project.look = { ...c.project.look }
    newRig(project)
    c.project = project
    c.route = name
    c.selected = name === 'post' ? 'letterA' : ''
    c.draft = project.program
    c.example = 'usual'
    compiled = null
    activeCode = startingRules
    undo.length = redo.length = 0
    lastTake = null
    if (action === 'watch') runDemo(record.take)
    else if (action) transition('play')
    else if (name === 'camera') {
      c.behind = false
      c.freeze = reduced.matches
      transition('lesson', 'camera')
    } else transition(c.mode === 'edit' ? 'edit' : 'play', c.tab)
  }
  function saveFile(which) {
    if (c.mode !== 'edit') remember()
    const take = lastTake
    if (which === 'project') {
      const projected = readCharacter(c.project)
      if (c.tab === 'code') projected.program = c.draft
      download('project.json', projected)
    } else if (which === 'studio') download('studio.scene.json', toStudio(c.project))
    else if (which === 'take' || which === 'takecode') {
      if (!take) {
        notify('Play a route first.')
        return
      }
      if (which === 'takecode') download('take.vey', standaloneCharacter(take), 'text/plain')
      else download('take.json', take)
    } else if (which === 'source')
      download('pilot.vey', standaloneCharacter(c.project), 'text/plain')
    modal()
  }
  async function file(file) {
    if (!file || file.size > 7 * 1024 * 1024) throw RangeError('Use a JSON project up to 7 MiB.')
    const raw = JSON.parse(await file.text())
    const tape = raw?.format === 'veyra.character.take.1' ? readRecording(raw) : null
    const project = readCharacter(tape?.project ?? raw)
    createCharacter(project)
    compiled = null
    activeCode = startingRules
    // Restore route dressing for an unmodified expedition take. An
    // imported program is never compiled or admitted as a personal time.
    c.route =
      (tape &&
        destinations
          .slice(1)
          .find(r => r.title === project.scene.name && authentic(airModule, r.id, project))?.id) ||
      'file'
    c.selected = ''
    c.project = project
    c.draft = project.program
    c.example = 'usual'
    undo.length = redo.length = 0
    lastTake = tape
    if (project.program !== startingRules) {
      transition('edit', 'code')
      notify('Review the controls, then press Run rules.')
    } else if (tape) transition('demo', 'route', tape)
    else transition('edit', 'route')
  }
  function applyRules() {
    const diagnostic = $('diagnostic')
    try {
      compiler ??= createCompiler(Uint8Array.from(atob(__KITE_COMPILER__), c => c.charCodeAt(0)))
      const text = $('logic').value.trimEnd() + '\n'
      const result = compiler.compile(characterSource(text), {
        metadata: true,
        simd: false,
        fuel: 1200000,
        maxBytes: 524288,
      })
      const module = new WebAssembly.Module(result.bytes)
      const project = readCharacter({ ...c.project, program: text })
      const probe = bindCharacter(module, project)
      for (let k = 0; k < 110; k++) {
        const s = probe.step({ jump: k === 0, forward: 1, glide: k > 0 })
        if (
          ![s.px, s.py, s.pz, s.lensTravel, s.heading].every(Number.isFinite) ||
          s.nodeCount !== probe.nodes.length
        )
          throw Error('Keep the course intact.')
      }
      compiled = module
      activeCode = text
      c.draft = text
      commit(project, { paintTools: false })
      transition('play')
    } catch (error) {
      const n = characterSource('').split('\n').length - 1
      const at = Number.isFinite(error.line) ? Math.max(1, error.line - n) : 0
      diagnostic.textContent = (at ? 'Line ' + at + ' · ' : '') + error.message
      diagnostic.scrollIntoView({ block: 'nearest' })
    }
  }
  function runDemo(tape) {
    if (tape && tape.project.program !== startingRules && tape.project.program !== activeCode) {
      notify('Run the recorded rules first.')
      return
    }
    transition('demo', c.tab, tape)
  }
  function act(action) {
    const [key, id] = action.split('-')
    if (key === 'close') {
      if (c.modal === 'stamp') act(c.retryLeg ? 'reissue' : 'line-' + c.route)
      else modal()
      return
    }
    if (key === 'bag' && circuit[id - 1]) {
      c.packet = +id
      modal('rally')
      $('dialog')
        .querySelector('[data-do="bag-' + c.packet + '"]')
        ?.focus({ preventScroll: true })
      return
    }
    if (key === 'rally' || key === 'district') {
      const card = dispatch(c.route) ?? circuit[c.book.frontier() - 1]
      c.district = key === 'district' && /^[0-4]$/.test(id) ? +id : card.region
      c.packet = c.district === card.region ? card.number : c.district * 10 + 1
      modal('rally')
      if (key === 'district')
        $('dialog')
          .querySelector('[data-do="district-' + c.district + '"]')
          ?.focus({ preventScroll: true })
      return
    }
    if ((key === 'branch' || key === 'reissue') && c.retryLeg && expedition) {
      const resumed =
        key === 'reissue' && ranked && expedition.rally.value && expedition.wrongLeg.value
      const take = game.controller.recording()
      let limit = expedition.anchorTick.value
      transition('play')
      ranked = !!resumed
      for (const row of take.segments) {
        if (!limit) break
        const command = unpack(row)
        for (let i = 0; i < row[0] && limit > 0; i++, limit--) {
          game.controller.step(command)
          onStep(game.controller, command)
        }
      }
      return
    }
    if (['line', 'race', 'watch'].includes(key) && isRoute(id)) {
      course(id, key)
      return
    }
    if (['menu', 'files', 'guide', 'lensCode', 'routes'].includes(key)) {
      modal(key)
      return
    }
    if (key === 'lesson') {
      c.freeze = false
      transition('lesson', 'camera')
      return
    }
    if (key === 'pause') {
      c.freeze = !c.freeze
      paint()
      return
    }
    if (key === 'follow') {
      c.behind = !c.behind
      paint()
      return
    }
    if (key === 'light') {
      const themes = ['morning', 'dusk', 'midnight']
      const theme = themes[(themes.indexOf(c.project.scene.theme) + 1) % 3]
      c.project.scene.theme = theme
      game.view.mood(theme)
      modal()
      return
    }
    if (key === 'file') {
      $('open').click()
      return
    }
    if (['project', 'source', 'studio', 'take', 'takecode'].includes(key)) {
      saveFile(key)
      return
    }
    if (key === 'apply') {
      applyRules()
      return
    }
    if (key === 'demo') {
      if (c.mode === 'demo') transition('play')
      else runDemo(isRoute(c.route) ? null : lastTake)
      return
    }
    if (key === 'takeover') {
      c.mode = 'play'
      replay = null
      ranked = false
      paint()
      return
    }
    if (key === 'play') {
      transition('play')
      return
    }
    if (key === 'edit') {
      transition('edit')
      return
    }
    if (key === 'undo' || key === 'redo') {
      history(key === 'undo')
      return
    }
    if (key === 'reset') {
      if (c.mode === 'edit') {
        const fresh = projectFor(c.route === 'file' ? 'post' : c.route)
        edit(p => {
          p.controls = { ...fresh.controls }
          p.look = { ...fresh.look }
          p.program = startingRules
        })
        c.draft = startingRules
        c.example = 'usual'
        if ($('logic')) $('logic').value = c.draft
      } else transition('play')
      return
    }
    if (key === 'tab' && tabs.includes(id)) {
      if (id === c.tab) return
      transition('edit', id)
      return
    }
    if (key === 'pose' && poses.includes(id)) {
      c.pose = id
      paint()
      showCandidate()
      return
    }
    if (key === 'style' || key === 'palette') {
      edit(p => {
        if (key === 'style') p.look.style = Number(id)
        else p.look = { ...palettes[Number(id)] }
      })
      return
    }
    if (key === 'frame') {
      game.view.frame()
      return
    }
    if (key === 'in' || key === 'out') {
      const o = game.view.orbit
      o.distance = clamp(o.distance * (key === 'in' ? 0.8 : 1.25), 3, 220)
      return
    }
    if (key === 'obstacle' || key === 'addwall') {
      const motor = game.controller,
        s = motor.s
      const next = 'wall' + String(c.project.scene.nodes.length + 1)
      let name = next
      for (let j = 0; c.project.scene.nodes.some(n => n.id === name); j++) name = next + '_' + j
      const sign = key === 'obstacle' ? 1 : -1
      edit(p => {
        p.scene.nodes.push(
          node('wall', {
            id: name,
            x: round(s.px + sign * 2.35 * Math.sin(s.orbitYaw)),
            y: round(s.py),
            z: round(s.pz + sign * 2.35 * Math.cos(s.orbitYaw)),
            width: 2.4,
            depth: 0.43,
            height: 2.4,
            color: '#be653f',
          }),
        )
        p.extras[name] = { skin: 'beam' }
        c.selected = name
      })
      return
    }
    if (key === 'remove') {
      edit(p => {
        const item = p.scene.nodes.find(n => n.id === c.selected)
        if (!item || item.kind === 'player') throw Error('Keep one player.')
        if (p.scene.nodes.some(n => n.parent === item.id)) throw Error('Move child objects first.')
        p.scene.nodes = p.scene.nodes.filter(n => n.id !== item.id)
        p.scene.actions = p.scene.actions.filter(r => r.source !== item.id && r.target !== item.id)
        delete p.extras[item.id]
      })
      return
    }
  }

  function inspect(position) {
    if (c.mode !== 'edit' || inactive()) return
    const v = game.view
    const { clientX: x, clientY: y } = position
    canvas.setPointerCapture(position.pointerId)
    const b = { id: position.pointerId, x, y, lastX: x, lastY: y, type: 'orbit' }
    if (c.tab === 'route' && position.button === 0 && !position.altKey) {
      const i = v.pick(x, y)
      const rig = game.controller,
        n = rig.nodes[i]
      if (n) {
        c.selected = n.id
        $('tools').innerHTML = tools(c)
        const plane = rig.a.item.y[i],
          origin = v.planePoint(x, y, plane)
        if (origin) drag = { ...b, type: 'move', i, n, origin, plane, dx: 0, dz: 0 }
        return
      }
    }
    drag = b
  }
  function move(event) {
    if (!drag || drag.id !== event.pointerId) return
    const x = event.clientX,
      y = event.clientY,
      v = game.view
    const dx = x - drag.lastX,
      dy = y - drag.lastY
    drag.lastX = x
    drag.lastY = y
    if (drag.type === 'move') {
      const p = v.planePoint(x, y, drag.plane)
      if (!p) return
      drag.dx = round(p.x - drag.origin.x)
      drag.dz = round(p.z - drag.origin.z)
      const { n } = drag
      ghost = { x: drag.dx, z: drag.dz }
      const xout = $('v-x'),
        zout = $('v-z')
      if (xout) xout.textContent = metric(c, 'x', n.x + drag.dx)
      if (zout) zout.textContent = metric(c, 'z', n.z + drag.dz)
    } else if (c.tab === 'pilot') {
      orbitOffset -= dx * 0.008
      orbitTilt = clamp(orbitTilt + dy * 0.004, -0.18, 0.74)
    } else if (c.tab === 'route') {
      v.orbit.yaw -= dx * 0.006
      v.orbit.pitch = clamp(v.orbit.pitch + dy * 0.004, 0.16, 1.52)
    } else {
      orbitOffset -= dx * 0.008
      orbitTilt = clamp(orbitTilt + dy * 0.004, -0.06, 0.96)
    }
  }
  function release(event) {
    if (!drag || event.pointerId !== drag.id) return
    const step = drag
    drag = ghost = null
    if (event.type === 'pointercancel' || step.type !== 'move' || (!step.dx && !step.dz)) return
    try {
      edit(p => {
        const item = p.scene.nodes.find(n => n.id === step.n.id)
        item.x = round(item.x + step.dx)
        item.z = round(item.z + step.dz)
      })
    } catch (error) {
      say(error)
      paint()
    }
  }
  const hold = { jump: 'Space', crouch: 'KeyC', run: 'ShiftLeft' }
  const fingers = new Map()
  document.addEventListener('pointerdown', event => {
    const button = event.target.closest('[data-hold]')
    if (button && c.mode === 'play') {
      event.preventDefault()
      button.setPointerCapture(event.pointerId)
      const key = hold[button.dataset.hold]
      fingers.set(event.pointerId, { key, button })
      input.set(key, true)
      button.classList.add('down')
    }
  })
  function lift(event) {
    const touch = fingers.get(event.pointerId)
    if (!touch) return
    input.set(touch.key, false)
    touch.button.classList.remove('down')
    fingers.delete(event.pointerId)
  }
  document.addEventListener('pointerup', lift)
  document.addEventListener('pointercancel', lift)
  canvas.addEventListener('pointerdown', inspect)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener(
    'wheel',
    event => {
      if (c.mode !== 'edit' || c.tab !== 'route') return
      event.preventDefault()
      const o = game.view.orbit
      o.distance = clamp(o.distance * Math.exp(clamp(event.deltaY, -140, 140) * 0.0016), 3, 220)
    },
    { passive: false },
  )
  document.addEventListener('click', event => {
    const el = event.target.closest('button[data-do]')
    if (el) {
      try {
        act(el.dataset.do)
      } catch (error) {
        say(error)
      }
    }
    if (event.target.classList.contains('shade')) act('close')
  })
  document.addEventListener('input', event => {
    const el = event.target,
      key = el.dataset.key
    if (el.id === 'logic') {
      c.draft = el.value
      return
    }
    if (key) {
      $('v-' + key).textContent = metric(c, key, Number(el.value))
      if (c.tab === 'camera') {
        const o = { ...c.project.controls, [key]: Number(el.value) }
        const rig = game.controller
        rig.api.orbit(angle(o.yaw), angle(o.pitch), o.distance, o.padding, o.spring, o.avoid)
        rig.step()
      }
    }
    if (el.dataset.color) candidate = { ...c.project.look, [el.dataset.color]: el.value }
  })
  document.addEventListener('change', event => {
    const el = event.target,
      key = el.dataset.key
    try {
      if (el.id === 'course') {
        course(el.value)
        return
      }
      if (el.id === 'item') {
        c.selected = el.value
        $('tools').innerHTML = tools(c)
        return
      }
      if (el.id === 'open') {
        const data = el.files[0]
        el.value = ''
        if (data) file(data).catch(say)
        return
      }
      if (el.id === 'example' && Object.hasOwn(examples, el.value)) {
        c.example = el.value
        c.draft = examples[c.example]
        $('logic').value = c.draft
        $('diagnostic').textContent = ''
        return
      }
      if (el.id === 'avoid') {
        edit(p => {
          p.controls.avoid = el.checked
        })
        return
      }
      if (el.dataset.color) {
        edit(p => {
          p.look[el.dataset.color] = el.value
        })
        return
      }
      if (key) {
        const value = Number(el.value)
        if (c.tab === 'route') {
          edit(p => {
            const item = p.scene.nodes.find(n => n.id === c.selected)
            if (key === 'riseZ') {
              p.extras[item.id] ??= { skin: 'ramp' }
              p.extras[item.id].riseZ = value
            } else if (['width', 'depth', 'sizeY', 'x', 'y', 'z'].includes(key)) {
              item[key === 'sizeY' ? 'height' : key] = value
              if (key === 'depth' && p.extras[item.id])
                p.extras[item.id].riseZ = clamp(p.extras[item.id].riseZ ?? 0, -value, value)
            }
          })
        } else if (Object.hasOwn(knobs, key)) {
          edit(
            p => {
              p.controls[key] = value
            },
            { paintTools: ['low', 'height', 'radius'].includes(key) },
          )
        }
      }
    } catch (error) {
      say(error)
      paint()
    }
  })
  document.addEventListener('keydown', event => {
    if (event.code === 'Escape') {
      if (c.modal) {
        act('close')
        return
      }
      if (c.mode !== 'play') transition('play')
      else modal('menu')
      return
    }
    if (inactive() || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return
    if (c.mode === 'edit' && (event.ctrlKey || event.metaKey) && event.code === 'KeyZ') {
      event.preventDefault()
      history(!event.shiftKey)
    } else if (event.code === 'KeyR' && c.mode === 'play' && !event.ctrlKey && !event.metaKey)
      act('reset')
  })
  function read(rig) {
    if (c.modal) return null
    if (c.mode === 'lesson') return c.freeze ? null : { forward: rig.api.cameraInput(rig.s.tick) }
    if (c.mode === 'edit') {
      if (c.tab === 'pilot' && (!reduced.matches || c.pose !== 'idle')) rig.showPose(c.pose)
      return null
    }
    if (replay) {
      if (!replay.left) return null
      const command = unpack(replay.tape.segments[replay.index])
      if (--replay.left === 0) {
        replay.index++
        replay.left = replay.tape.segments[replay.index]?.[0] ?? 0
      }
      return command
    }
    const s = rig.s
    if (s.victory) return null
    if (c.mode === 'demo') {
      if (expedition?.rally.value) {
        const e = expedition,
          cue = e.controlCue(s.px, s.pz, !s.grounded)
        const glide = !s.grounded && cue !== 1 && cue !== 3
        return {
          right: e.rallyAxis(s.px, s.pz, s.vx, !s.grounded),
          forward: 1,
          glide,
          jump: glide,
          run: cue === 2,
          crouch: cue === 3,
        }
      }
      if (expedition?.line.value)
        return { right: expedition.demoAxis(s.px, s.pz, s.vx), forward: 1, glide: !s.grounded }
      return { forward: 1, crouch: s.pz < 2.1 && s.pz > -0.7, glide: true }
    }
    const buttons = input.read()
    return pad?.using ? characterControls(pad.read(), buttons) : buttons
  }
  function status(rig) {
    const { s } = rig
    const stamp = $('count')
    if (!stamp) return
    const count = s.collected + ' / ' + s.goalCount
    if (stamp.textContent !== count) stamp.textContent = count
    const time = formatTick(expedition ? expedition.elapsed.value : s.tick)
    if ($('flightTime').textContent !== time) $('flightTime').textContent = time
    const objective = $('objective'),
      text = $('purpose')
    let heading =
      c.mode === 'demo' ? 'Replay' : c.route === 'file' ? c.project.scene.name : label(c, c.route)
    let action = 'Collect the letters'
    const touch = matchMedia('(pointer:coarse)').matches
    if (s.victory) action = 'Mail delivered'
    else if (replay && !replay.left) action = 'End of recording'
    else if (s.squeezed) action = 'Stay low'
    else if (c.route === 'post' && s.pz < 4.2 && s.pz > 1.1)
      action = c.gamepad
        ? 'Hold B under the gate'
        : touch
          ? 'Hold the down arrow'
          : 'Hold C under the gate'
    else if (s.wingOpen) action = 'Keep gliding'
    else if (c.route === 'post' && s.pz < -8.18 && s.pz > -21)
      action = c.gamepad
        ? 'Hold A to glide'
        : touch
          ? 'Hold the wing button'
          : 'Hold Space to glide'
    else if (rig.nodes[s.destination]?.kind === 'switch') action = 'Find the switch'
    else if (s.collected === s.goalCount)
      action = rig.nodes[s.destination]?.skin === 'bell' ? 'Reach the bell' : 'Reach the exit'
    else if (s.collected > 0) action = 'Follow the bird'
    const e = expedition
    const marker = e?.line.value ? e.target(s.px, s.pz, !s.grounded) : 0
    if (e?.line.value && !s.victory) {
      if (s.py < -4.9) action = 'Back to the flag'
      else if (marker === 6) action = 'Turn back for the letter'
      else if (marker === 2) action = 'Run to the orange pad'
      else if (marker === 3 || marker === 5) {
        if (!s.wingOpen)
          action = c.gamepad ? 'Hold A to glide' : touch ? 'Hold the wing' : 'Hold Space to glide'
        else
          action =
            marker === 5
              ? 'Take the left spring'
              : e.spring(e.section())
                ? 'Ride the blue spring'
                : 'Aim for the seal'
      } else if (marker === 4) action = 'Fly to the brass bell'
      else action = s.grounded ? 'Collect the letter' : 'Glide to the letter'
      if (e.rally.value) {
        if (c.mode !== 'demo') heading = 'Rally ' + e.rally.value + ' / 50 · ' + label(c, c.route)
        if (marker !== 6 && s.py >= -4.9)
          action = guidance(e, s, marker, c.gamepad, touch) || action
      }
    }
    if ($('marks')) {
      const el = $('marks'),
        split = $('splitTime')
      el.hidden = !e || !!s.victory || (!e.line.value && !e.postmarks.value && !pace)
      if (!el.hidden) {
        const value = (pace ? 'Race · ' : '') + e.postmarks.value + ' / ' + e.total() + ' seals'
        if (el.textContent !== value) el.textContent = value
      }
      split.hidden = !pace || !e || !e.showsSplit() || !!s.victory
      if (!split.hidden) {
        const n = e.split.value - 1
        const value = delta(e.splitAt(n) - pace.splits[n])
        split.classList.toggle('behind', e.splitAt(n) > pace.splits[n])
        if (split.textContent !== value) split.textContent = value
      }
    }
    if (expedition && !ranked && c.mode === 'play' && !s.victory) heading = 'Practice · ' + heading
    if (objective.textContent !== heading) objective.textContent = heading
    if (text.textContent !== action) text.textContent = action
    const compass = $('compass')
    compass.hidden = s.destination < 0 || !!s.victory
    if (!compass.hidden) {
      const dx = (marker ? e.bearingX(s.px, s.pz, !s.grounded) : s.beaconX) - s.px,
        dz = (marker ? e.bearingZ(s.px, s.pz, !s.grounded) : s.beaconZ) - s.pz
      const d = Math.round(Math.hypot(dx, dz))
      compass.firstElementChild.style.transform =
        'rotate(' + (Math.atan2(dx, -dz) + s.lensAngle) + 'rad)'
      const distance = d + ' m'
      if (compass.lastElementChild.textContent !== distance)
        compass.lastElementChild.textContent = distance
    }
    if (s.messageTime > 0 && s.messageId !== priorMessage) {
      priorMessage = s.messageId
      const messages = [
        '',
        'Letter collected',
        'Take off',
        'Checkpoint',
        'Back at the last flag',
        'Gate open',
      ]
      const toast = $('toast')
      toast.textContent = messages[s.message] ?? ''
      toast.classList.remove('show')
      void toast.offsetWidth
      toast.classList.add('show')
    }
    if (s.victory && !$('won').childElementCount) {
      $('won').innerHTML = expedition
        ? letterbox(c, e, receipt)
        : '<div class="victory">' +
          icon('mail') +
          '<strong>' +
          'Delivered!' +
          '</strong><span>' +
          s.collected +
          ' letters in ' +
          (s.tick / 120).toFixed(2) +
          ' s' +
          '</span><div class="row">' +
          button('reset', 'Again', 'reset') +
          button('edit', 'Edit', 'edit', 'navy') +
          '</div></div>'
    }
    if ($('thumb')) {
      const [x, y] = input.stick
      $('thumb').firstElementChild.style.transform = 'translate(' + x * 65 + '%,' + y * 65 + '%)'
    }
  }
  function frame(rig, v, seconds) {
    const { s } = rig
    const time = reduced.matches ? 1.77 : seconds
    if (art && expedition) art.update(expedition, rig, time, pace, reduced.matches)
    if (c.mode === 'lesson') {
      const reading = $('lensDistance'),
        label = $('wallLabel')
      const gap = s.lensTravel
      if (reading && label) {
        const d = gap.toFixed(2)
        reading.textContent = d + ' m'
        document.querySelector('.ruler i').style.width = (100 * gap) / s.boomLength + '%'
        label.textContent =
          s.lensHit >= 0
            ? 'Wall behind the pilot'
            : gap < s.boomLength - 0.04
              ? 'Returning'
              : 'Clear view'
      }
      return { time, mode: c.behind ? 'play' : 'inspection', showLens: !c.behind }
    }
    if (c.mode === 'edit') {
      const d = $('readout'),
        r = $('reading')
      let a = label(c, rig.pose),
        b = c.project.controls.height.toFixed(2) + ' m'
      let options = {
        mode: 'portrait',
        time,
        yaw: s.heading + orbitOffset,
        pitch: orbitTilt - 0.118,
        look: candidate,
      }
      if (c.tab === 'route') {
        const i = rig.nodes.findIndex(n => n.id === c.selected)
        const n = rig.nodes[i]
        options = { mode: 'overview', time, selected: i, guide: true, ghost }
        a = n?.id ?? '–'
        b = 'Drag to move'
      } else if (c.tab === 'camera') {
        options = {
          mode: 'chase',
          time,
          showLens: true,
          yaw: s.orbitYaw + 1.23 + orbitOffset + 0.43,
          pitch: 0.42 + orbitTilt,
          distance: Math.max(7, s.boomLength * 1.83),
        }
        a = s.lensHit < 0 ? 'Clear view' : (rig.nodes[s.lensHit]?.id ?? '')
        b = s.lensTravel.toFixed(2) + ' / ' + s.boomLength.toFixed(2) + ' m'
      } else if (c.tab === 'motion' || c.tab === 'code') {
        options = {
          mode: 'chase',
          time,
          prediction: preview,
          yaw: 0.91 + orbitOffset + 0.43,
          pitch: 0.18 + orbitTilt,
          distance: 5.74,
        }
        a = c.tab === 'motion' ? 'Jump preview' : 'Veyra'
        b = c.tab === 'motion' ? '1.8 s ahead' : characterHz + ' Hz'
      }
      if (d && d.textContent !== a) d.textContent = a
      if (r && r.textContent !== b) r.textContent = b
      return options
    }
    if (!cover) status(rig)
    if (cover) {
      if (s.victory || s.tick > 1500) {
        if (seconds - lastShift > 9) {
          lastShift = seconds
          queueMicrotask(() => transition('demo'))
        }
      }
      if (s.wingOpen) return { time, mode: 'chase', yaw: 1.04, pitch: 0.178, distance: 5.8 }
    }
    return { time, mode: 'play' }
  }
  const quality = ['auto', 'sharp', 'fast', 'capture'].includes(query.get('quality'))
    ? query.get('quality')
    : 'auto'
  game = mountCharacter(canvas, {
    controller: newRig(),
    quality,
    readInput: read,
    onStep,
    frame,
    onError(error) {
      console.error(error)
      const previous = compiled
      compiled = null
      activeCode = startingRules
      say(error)
      if (previous) transition('edit', 'code')
    },
  })
  resetLine(game.controller)
  if (!cover)
    pad = watchGamepad({
      onUse(active) {
        c.gamepad = active
        document.body.classList.toggle('gamepad', active)
        if (active) $('padIssue')?.remove()
        if ($('keys')) $('keys').innerHTML = keyHints(c)
      },
      onLost(reason) {
        if (c.mode === 'play' && !c.modal && !game.controller.s.victory) {
          c.interrupted = reason === 'disconnected' || reason === 'unavailable'
          modal('flight')
          c.interrupted = false
        }
      },
      onInput(frame) {
        if (c.mode === 'edit' || (!frame.pressed && !frame.move)) return
        const { pressed } = frame
        if (c.modal) {
          if (pressed & (Pad.east | Pad.start)) act('close')
          else if (['flight', 'routes', 'rally', 'stamp'].includes(c.modal)) {
            if (c.modal === 'flight' && pressed & Pad.west) act('reset')
            else navigateGamepad($('dialog').querySelector('.sheet > div'), frame)
          }
          return
        }
        if (c.mode !== 'play') {
          if (pressed & Pad.south) {
            act(game.controller.s.victory ? 'reset' : 'takeover')
            pad.consumeButtons()
          } else if (c.mode === 'lesson' && pressed & Pad.start) act('pause')
          return
        }
        if (game.controller.s.victory && pressed & Pad.south && dispatch(c.route) && receipt) {
          const next = circuit[dispatch(c.route).number]
          act(next ? 'line-' + next.id : 'rally')
        } else if (pressed & Pad.west || (game.controller.s.victory && pressed & Pad.south))
          act('reset')
        else if (pressed & Pad.start) modal('flight')
      },
    })
  choose()
  paint()
  if (!cover && c.mode === 'play' && query.get('book') === '1') modal('routes')
  if (c.mode === 'edit' || c.mode === 'lesson') transition(c.mode, c.tab)
  if (cover && reduced.matches) {
    for (let i = 0; i < 680; i++) game.controller.step(read(game.controller))
    game.pause()
    game.redraw()
  }
  reduced.addEventListener?.('change', () => {
    if (cover) {
      if (reduced.matches) game.pause()
      else game.resume()
    }
  })
  addEventListener('pagehide', e => {
    if (!e.persisted) {
      pad?.dispose()
      input.dispose()
      art?.dispose()
      game.dispose()
    }
  })
  if (__KITE_INSPECT__)
    window.kite = {
      game,
      c,
      act,
      input,
      transition,
      get lastTake() {
        return lastTake
      },
      get air() {
        return expedition
      },
      get receipt() {
        return receipt
      },
    }
}
try {
  main()
} catch (error) {
  console.error(error)
  $('feedback').textContent = 'Enable WebGL 2 to fly.'
}
