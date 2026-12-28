import { sunRoom } from './sun-room.mjs'
import { effects, sections } from './catalog.mjs'
import { icon, bindOrbit } from './controls.mjs'
import { lightingAddress, shareLighting } from './address.mjs'
import {
  lightingSource,
  compileLighting,
  resolveLighting,
} from '../../packages/engine/lighting/index.mjs'

const $ = id => document.getElementById(id)
const text = (id, line) => {
  $(id).textContent = line
}
const pressed = (button, active) => button.setAttribute('aria-pressed', String(active))
const label = (button, title) => {
  button.title = title
  button.setAttribute('aria-label', title)
}
const within = (n, min, max) => Math.max(min, Math.min(max, n))
const MiB = bytes => format(bytes / 1048576) + ' MiB'
const ms = value => (Number.isFinite(value) ? format(value) + ' ms' : 'Unavailable')
const percent = value => Math.round(value * 100) + '%'
const median = values => {
  if (!values.length) return null
  return [...values].sort((a, b) => a - b)[Math.floor(values.length * 0.5)]
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const state = lightingAddress(location.search, {
  mobile: matchMedia('(max-width: 720px)').matches,
  reduced: reducedMotion.matches,
})
const format = n => n.toFixed(1)
const canvas = $('canvas'),
  source = $('source'),
  dialog = $('modal'),
  stage = $('stage')
let room,
  program,
  amounts = resolveLighting(state.preset),
  previous = { ...amounts },
  activeText = ''
let dirty = false,
  queued = false,
  edited = false,
  lost = false,
  confirmAction = null,
  visible = true,
  last = 0,
  stamp = 0,
  metrics = null,
  codeDirty = false
let group = '',
  pending = null,
  frameId = 0
let samples = [],
  cpu = [],
  gpu = [],
  lastQuery = -1
function message(line, isError = false) {
  text('outcome', line)
  $('outcome').classList.toggle('error', isError)
}
function warn(line = '') {
  text('warning', line)
  $('warning').hidden = !line
}
function showFailure(error) {
  state.play = false
  $('status').hidden = false
  text(
    'status',
    'Rendering stopped. ' +
      error.message +
      ' Try a browser with WebGL 2 and hardware acceleration enabled.',
  )
  document.body.dataset.ready = 'error'
  warn('The guide and Veyra source are still available.')
  updatePlay()
}
function progress(input) {
  input.style.setProperty('--progress', percent(Number(input.value) / Number(input.max)))
}
function clearSamples() {
  samples = []
  cpu = []
  gpu = []
  last = 0
  stamp = 0
}
function remember(array, value) {
  if (Number.isFinite(value)) {
    array.push(value)
    if (array.length > 90) array.shift()
  }
}
function saveUrl() {
  state.amount = Math.round(amounts[state.id] * 100)
  try {
    history.replaceState(null, '', shareLighting(state) + location.hash)
  } catch {
    /* Local file opened without a writable history. */
  }
}
function updatePlay() {
  const button = $('play')
  button.replaceChildren(icon(state.play ? 'pause' : 'play'))
  label(button, state.play ? 'Pause animation' : 'Play animation')
}
function timeDisplay() {
  $('time').value = String(Math.round(state.seconds * 100))
  progress($('time'))
  text('seconds', state.seconds.toFixed(2) + ' s')
}
function drawStats() {
  if (!metrics) return
  const gap = median(samples)
  text('cadence', gap ? 'Frame ' + ms(gap) : 'CPU ' + ms(metrics.cpuMs))
  text('gpu', gpu.length ? 'GPU ' + ms(median(gpu)) : 'GPU —')
  text('budget', MiB(metrics.memory.estimatedBytes) + ' est.')
  text('resolution', metrics.width + ' × ' + metrics.height)
}
function request() {
  if (queued || lost || !room || document.hidden || !visible || dialog.open) return
  queued = true
  frameId = requestAnimationFrame(loop)
}
function change() {
  dirty = true
  request()
}
function loop(ts) {
  queued = false
  if (!room || lost || document.hidden || !visible || dialog.open) return
  if (!dirty && !state.play) return
  const gap = state.play && last ? ts - last : 0
  if (state.play && last) {
    if (gap > 0 && gap < 250) remember(samples, gap)
    state.seconds = (state.seconds + Math.min(0.075, Math.max(0, gap / 1000))) % 24
  }
  last = state.play ? ts : 0
  dirty = false
  try {
    metrics = room.api.render(state.seconds)
    if (gap > 0 && gap < 250) room.api.observe(gap)
    if (!state.play) room.api.pause()
    remember(cpu, metrics.cpuMs)
    if (lastQuery !== metrics.gpuQueries) {
      remember(gpu, metrics.gpuMs)
      lastQuery = metrics.gpuQueries
    }
    if (document.body.dataset.ready !== 'yes') {
      if (!metrics.hdr)
        warn(
          'This browser has no renderable HDR target. The sky uses a flat colour and bright values are clipped.',
        )
      $('status').hidden = true
      document.body.dataset.ready = 'yes'
    }
    canvas.dataset.frames = String(metrics.frames)
    if (!state.play || ts - stamp > 180) {
      stamp = ts
      drawStats()
      timeDisplay()
    }
  } catch (error) {
    if (lost || room.renderer.getContext().isContextLost()) return
    if (program !== null && activeText !== lightingSource({ preset: state.preset })) {
      state.play = false
      updatePlay()
      const stable = lightingSource({ preset: state.preset })
      activate(stable, false)
      message(
        'Program stopped. ' +
          error.message +
          ' The preset is running, and your draft is in the editor.',
        true,
      )
      codeDirty = true
      warn('The current program failed at this instant. See the editor for details.')
      change()
      return
    }
    showFailure(error)
    return
  }
  if (state.play) request()
}
function play(active) {
  if (active && state.compare) setCompare(false)
  state.play = active
  last = 0
  if (active) clearSamples()
  updatePlay()
  change()
  if (!active) saveUrl()
}
function updateCompare() {
  $('comparison').hidden = !state.compare || state.difference
  $('difference').hidden = !state.compare
  pressed($('difference'), state.difference)
  pressed($('compare'), state.compare)
  text('baseline', 'Without effect')
  text('treated', effects[state.id].short ?? effects[state.id].name)
  $('split').value = state.split
  $('comparison').style.setProperty('--split', state.split + '%')
  room?.api.compare(state.compare ? state.id : null, state.split / 100, state.difference)
}
function setCompare(on) {
  if (on) {
    state.play = false
    updatePlay()
  }
  if (on && codeDirty && amounts[state.id] === 0) return
  state.compare = on
  if (!on) state.difference = false
  if (on && amounts[state.id] === 0) editChannel(state.id, previous[state.id] || 0.6)
  updateCompare()
  clearSamples()
  saveUrl()
  change()
}
function difference() {
  if (!state.compare) setCompare(true)
  state.difference = !state.difference
  updateCompare()
  saveUrl()
}
function slider() {
  const id = state.id,
    card = effects[id]
  text('effect-name', card.name)
  $('chosen').value = id
  text('description', card.where)
  text('method', card.method)
  text('scope', card.scope)
  text('cost', card.cost)
  text('reference', card.reading)
  $('reference').href = card.link
  text('amount-label', card.amount)
  $('amount').value = Math.round(amounts[id] * 100)
  progress($('amount'))
  text('percent', percent(amounts[id]))
  for (const row of $('options').children) {
    const selected = row.dataset.id === id
    row.classList.toggle('active', selected)
    pressed(row.firstChild, selected)
    row.lastChild.setAttribute('aria-checked', String(amounts[row.dataset.id] > 0))
  }
}
function showCategory() {
  const [name, ...ids] = sections.find(list => list.includes(state.id))
  if (name === group) return
  group = name
  for (const tab of document.querySelectorAll('.tabs button'))
    pressed(tab, tab.textContent === name)
  $('options').replaceChildren()
  for (const id of ids) {
    const row = document.createElement('div')
    row.className = 'row'
    row.dataset.id = id
    const select = document.createElement('button')
    select.className = 'selector'
    select.textContent = effects[id].short ?? effects[id].name
    select.onclick = () => choose(id)
    const toggle = document.createElement('button')
    toggle.setAttribute('role', 'switch')
    toggle.className = 'switch'
    toggle.setAttribute('aria-label', effects[id].name)
    toggle.append(document.createElement('span'))
    toggle.onclick = () => {
      choose(id)
      if (state.compare && amounts[id]) setCompare(false)
      editChannel(id, amounts[id] > 0 ? 0 : previous[id] || 0.5)
    }
    row.append(select, toggle)
    $('options').append(row)
  }
}
function choose(id) {
  state.id = id
  showCategory()
  slider()
  if (state.compare && amounts[id] === 0) editChannel(id, previous[id] || 0.6)
  if (state.compare) {
    updateCompare()
    clearSamples()
    change()
  }
  saveUrl()
}
function activate(code, resetSource = true) {
  try {
    const next = compileLighting(code)
    const start = next.sample(state.seconds)
    room?.api.apply({ preset: state.preset, quality: state.quality, program: next })
    program = next
    activeText = code
    if (resetSource) source.value = code
    codeDirty = false
    amounts = { ...start.values }
    for (const [id, value] of Object.entries(amounts)) if (value > 0) previous[id] = value
    message('Compiled locally · ' + next.bytes + ' bytes of WebAssembly')
    if (metrics?.hdr !== false) warn()
    slider()
    change()
    return true
  } catch (error) {
    message(
      (error.line ? 'Line ' + error.line + '. ' : '') +
        error.message +
        ' The previous program is still active.',
      true,
    )
    return false
  }
}
function editChannel(id, value) {
  if (codeDirty) {
    slider()
    warn('Run your edited program or reset the preset before moving a slider.')
    return
  }
  const re = new RegExp('^(\\s*state\\s+' + id + '\\s*=\\s*)[^/\\n]+', 'm')
  const replacing = activeText.replace(re, (_, declaration) => declaration + value.toFixed(2))
  if (!activate(replacing)) {
    slider()
    return
  }
  if (Math.abs(amounts[id] - value) > 0.005) {
    warn(
      'The frame function also sets ' + effects[id].name + '. Edit that line to change this value.',
    )
  }
  clearSamples()
  saveUrl()
}
function replaceCode(action) {
  if (!edited && !codeDirty) {
    action()
    return
  }
  confirmAction = action
  showDialog('confirm-loss', 'Keep your code?')
  $('keep').focus()
}
function setPreset(name, reset = false) {
  edited = false
  state.preset = name
  previous = resolveLighting(name)
  for (const button of document.querySelectorAll('[data-preset]'))
    pressed(button, button.dataset.preset === name)
  if (reset) {
    state.seconds = 0.5
    room?.center()
    timeDisplay()
  }
  const initial = !room && state.amount !== null ? { [state.id]: state.amount / 100 } : {}
  activate(lightingSource({ preset: name, values: initial }))
  updateCompare()
  clearSamples()
  if (room) saveUrl()
}
function showMetrics() {
  if (!metrics) {
    text('sample-count', 'Draw a frame first.')
    return
  }
  const mem = metrics.memory
  const sum = Object.values(metrics.passes).reduce((a, b) => a + b, 0)
  text(
    'sample-count',
    (state.compare ? 'Paired views. ' : 'One view. ') +
      samples.length +
      ' recent frame intervals. ' +
      (samples.length
        ? 'Frame time and command submission show the median.'
        : 'Play the scene for a live sample.'),
  )
  const rows = [
    ['Image', metrics.width + ' × ' + metrics.height],
    ['Display profile', metrics.qualityMode],
    ['Pressure', metrics.pressure + ' / 5'],
    ['Multisampling', metrics.msaa ? metrics.msaa + '×' : 'Off'],
    ['Frame interval', ms(median(samples))],
    ['CPU submission', ms(median(cpu) ?? metrics.cpuMs)],
    ['GPU execution', ms(median(gpu))],
    ['Draw calls', metrics.calls.toLocaleString('en-US')],
    ['Triangles submitted', metrics.triangles.toLocaleString('en-US')],
    ['Passes', sum],
    ['Particles submitted', metrics.points.toLocaleString('en-US')],
    ['Geometry', MiB(mem.geometryBytes)],
    ['Veyra workspace', MiB(mem.sceneWorkspaceBytes + mem.materialWorkspaceBytes)],
    ['Source materials', MiB(mem.sourceTextureBytes)],
    ['HDR sky and environment', MiB(mem.skyBytes + mem.environmentBytes)],
    ['Shadow target', MiB(mem.shadowBytes)],
    ['Other targets', MiB(mem.targetsBytes)],
    ['Estimated total', MiB(mem.estimatedBytes)],
  ]
  $('numbers').replaceChildren()
  for (const [label, value] of rows) {
    const term = document.createElement('dt'),
      data = document.createElement('dd')
    term.textContent = label
    data.textContent = value
    $('numbers').append(term, data)
  }
  text(
    'device',
    (metrics.hdr ? 'Half-float colour. ' : '8-bit colour. ') +
      (metrics.gpuTiming
        ? gpu.length
          ? gpu.length + ' completed GPU samples.'
          : 'GPU query pending.'
        : 'This browser does not expose a GPU timer.') +
      ' These readings describe the current device and preview size.',
  )
}
function showDialog(id, title) {
  for (const key of ['metrics', 'library', 'help', 'licences', 'confirm-loss'])
    $(key).hidden = key !== id
  if (id === 'metrics') showMetrics()
  text('modal-heading', title)
  dialog.showModal()
  dialog.scrollTop = 0
  last = 0
}
function resize() {
  if (!room || lost) return
  room.size(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight), devicePixelRatio)
  clearSamples()
  change()
}
function selectLine() {
  const start = source.value.indexOf('state ' + state.id + ' =')
  if (start < 0) return
  const end = source.value.indexOf('\n', start)
  source.setSelectionRange(start, end < 0 ? source.value.length : end)
  source.scrollTop = Math.max(0, (source.value.slice(0, start).split('\n').length - 5) * 22)
}
function codeTools() {
  for (const [name, ...ids] of sections) {
    const group = document.createElement('optgroup')
    group.label = name
    for (const id of ids) {
      const option = document.createElement('option')
      option.value = id
      option.textContent = effects[id].name
      group.append(option)
    }
    $('chosen').append(group)
  }
  $('chosen').onchange = () => {
    choose($('chosen').value)
    selectLine()
  }
  $('open-code').onclick = selectLine
}
function install() {
  codeTools()
  for (const [name, ...ids] of sections) {
    const tab = document.createElement('button')
    tab.textContent = name
    tab.onclick = () => choose(ids[0])
    document.querySelector('.tabs').append(tab)
    const bucket = document.createElement('section'),
      heading = document.createElement('h3')
    heading.textContent = name
    bucket.append(heading)
    for (const id of ids) {
      const button = document.createElement('button')
      button.textContent = effects[id].name
      button.onclick = () => {
        dialog.close()
        choose(id)
        $('amount').focus({ preventScroll: true })
      }
      bucket.append(button)
    }
    $('library').append(bucket)
  }
  $('center').append(icon('center'))
  $('expand').append(icon('expand'))
  $('compare').prepend(icon('compare'))
  $('about').onclick = () => showDialog('help', 'How to use')
  $('browse').onclick = () => showDialog('library', 'All 16 effects')
  $('open-stats').onclick = () => showDialog('metrics', 'Frame and memory')
  $('licence').onclick = () => showDialog('licences', 'Licences')
  $('close').onclick = () => dialog.close()
  dialog.onclose = () => {
    confirmAction = null
    last = 0
    change()
  }
  $('share').onclick = async () => {
    saveUrl()
    try {
      const share = new URL(location.href)
      share.hash = ''
      await navigator.clipboard.writeText(share.href)
      text('share', 'Copied')
      setTimeout(() => text('share', 'Copy link'), 1600)
    } catch {
      warn(
        'Copy the address from the browser. The link stores the effect, preset, time and split. Save custom code separately.',
      )
    }
  }
  $('share').title = 'Copy the effect, preset, time and split. Save custom edits separately.'
  $('difference').onclick = difference
  $('keep').onclick = () => dialog.close()
  $('backup').onclick = () => $('save').click()
  $('discard').onclick = () => {
    const chosen = confirmAction
    confirmAction = null
    dialog.close()
    chosen?.()
  }
  $('play').onclick = () => play(!state.play)
  $('compare').onclick = () => setCompare(!state.compare)
  $('split').oninput = () => {
    state.split = Number($('split').value)
    updateCompare()
  }
  $('split').onchange = saveUrl
  $('time').oninput = () => {
    state.seconds = Number($('time').value) / 100
    state.play = false
    last = 0
    timeDisplay()
    updatePlay()
    change()
  }
  $('time').onchange = saveUrl
  $('amount').oninput = () => {
    const value = Number($('amount').value) / 100
    text('percent', percent(value))
    progress($('amount'))
    if (pending !== null) cancelAnimationFrame(pending)
    const id = state.id
    pending = requestAnimationFrame(() => {
      pending = null
      editChannel(id, value)
    })
  }
  $('reset').onclick = () => replaceCode(() => setPreset(state.preset, true))
  $('quality').value = state.quality
  $('quality').onchange = () => {
    state.quality = $('quality').value
    room?.api.apply({ quality: state.quality })
    resize()
    saveUrl()
  }
  for (const button of document.querySelectorAll('[data-preset]'))
    button.onclick = () => replaceCode(() => setPreset(button.dataset.preset))
  $('center').onclick = () => {
    room?.center()
    change()
  }
  async function expand() {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
      return
    }
    const node = $('player')
    if (!node.classList.contains('expanded') && node.requestFullscreen) {
      try {
        await node.requestFullscreen()
        return
      } catch {
        /* Embedded web views may reject fullscreen. */
      }
    }
    node.classList.toggle('expanded')
    updateExpanded()
  }
  function updateExpanded() {
    const big = document.fullscreenElement || $('player').classList.contains('expanded')
    $('expand').replaceChildren(icon(big ? 'compress' : 'expand'))
    label($('expand'), big ? 'Restore preview' : 'Expand preview')
    resize()
  }
  $('expand').onclick = expand
  document.addEventListener('fullscreenchange', updateExpanded)
  bindOrbit(canvas, (...args) => {
    room?.orbit(...args)
    change()
  })
  window.addEventListener('keydown', e => {
    if (
      dialog.open ||
      e.repeat ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.matches('textarea,select')
    )
      return
    if (e.key === 'Escape') {
      if ($('player').classList.contains('expanded')) expand()
      else if (state.compare) setCompare(false)
      return
    }
    if (e.target.matches('input,button,a')) return
    if (e.code === 'Space') {
      e.preventDefault()
      play(!state.play)
    }
    if (e.code === 'KeyC') setCompare(!state.compare)
    if (e.code === 'KeyD') difference()
    if (e.code === 'KeyR') $('center').click()
  })
  source.oninput = () => {
    edited = true
    codeDirty = source.value !== activeText
    message(
      codeDirty ? 'Draft · Run changes to update the scene.' : 'The displayed program is active.',
    )
  }
  $('insert').onclick = () => {
    const pattern = /pub\s+fn\s+frame\s*\([^)]*\)\s*\{/
    if (!pattern.test(source.value)) {
      message('Add a frame function first.', true)
      return
    }
    const line = 'bloom = 0.45 + 0.4 * sin(seconds * 2.0)'
    if (!source.value.includes(line))
      source.value = source.value.replace(pattern, part => part + '\n    ' + line)
    source.oninput()
    source.focus()
    source.scrollTop = source.scrollHeight
  }
  $('apply').onclick = () => {
    if (activate(source.value)) {
      clearSamples()
      $('player').scrollIntoView({ block: 'center' })
    }
  }
  $('save').onclick = () => {
    const url = URL.createObjectURL(new Blob([source.value], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'sun-room.vey'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  text(
    'connect',
    `import { createLighting, compileLighting }
  from '@veyra-lang/engine/lighting'

const program = compileLighting(source)
const light = createLighting(renderer, scene, camera, { program })
light.resize(960, 600)
light.render(0.5)`,
  )
  document.addEventListener('visibilitychange', () => {
    last = 0
    if (!document.hidden) change()
    else room?.api.pause()
  })
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) play(false)
  })
  showCategory()
  setPreset(state.preset)
  updatePlay()
  timeDisplay()
}
function mount() {
  try {
    room = sunRoom(canvas, { preset: state.preset, quality: state.quality, program })
    updateCompare()
    const observer = new ResizeObserver(resize)
    observer.observe(stage)
    new IntersectionObserver(entries => {
      visible = entries.at(-1).isIntersecting
      last = 0
      if (visible) change()
      else room?.api.pause()
    }).observe(stage)
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault()
      lost = true
      state.play = false
      updatePlay()
      text('status', 'Graphics context lost. Waiting for the browser to restore it…')
      $('status').hidden = false
      document.body.dataset.ready = 'lost'
      if (queued) cancelAnimationFrame(frameId)
      queued = false
    })
    canvas.addEventListener('webglcontextrestored', () => {
      try {
        lost = false
        clearSamples()
        last = 0
        updateCompare()
        resize()
      } catch (error) {
        showFailure(error)
      }
    })
    resize()
  } catch (error) {
    showFailure(error)
  }
}
install()
requestAnimationFrame(mount)
