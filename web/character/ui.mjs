import { icon, mark } from './icons.mjs'
import { routes, isRoute } from './routes.mjs'
import { passport, rallyBook } from './book.mjs'
import { circuit, dispatch, tip, jobs } from './circuit.mjs'
import { knobs, palettes, poses } from '../../packages/engine/character/index.mjs'

const parameterLabels = {
  height: ['Height', 'm'],
  radius: ['Body radius', 'm'],
  low: ['Crouch height', 'm'],
  step: ['Step height', 'm'],
  speed: ['Walk speed', 'm/s'],
  run: ['Sprint multiplier', '×'],
  jump: ['Jump impulse', 'm/s'],
  gravity: ['Gravity', 'm/s²'],
  acceleration: ['Acceleration', 'm/s²'],
  brake: ['Braking', 'm/s²'],
  cruise: ['Glide speed', 'm/s'],
  sink: ['Descent', 'm/s'],
  crosswind: ['Crosswind', 'm/s'],
  yaw: ['Orbit', '°'],
  pitch: ['Camera tilt', '°'],
  distance: ['Arm length', 'm'],
  padding: ['Clearance', 'm'],
  spring: ['Return speed', ''],
  fov: ['Field of view', '°'],
  x: ['Across', 'm'],
  y: ['Height', 'm'],
  z: ['Along', 'm'],
  width: ['Width', 'm'],
  depth: ['Depth', 'm'],
  sizeY: ['Thickness', 'm'],
  riseZ: ['Rise', 'm'],
}
const copy = {
  pilot: 'Pilot',
  motion: 'Move',
  camera: 'Camera',
  route: 'Route',
  code: 'Veyra',
  cap: 'Cap',
  coat: 'Coat',
  scarf: 'Scarf',
  skin: 'Skin',
  wing: 'Wing',
  idle: 'Idle',
  walk: 'Walk',
  run: 'Run',
  rise: 'Jump',
  fall: 'Fall',
  glide: 'Glide',
  land: 'Land',
  low: 'Crouch',
  post: 'Mountain post',
  ...Object.fromEntries(routes.slice(1).map(r => [r.id, r.title])),
  ...Object.fromEntries(circuit.map(r => [r.id, r.title])),
  yard: 'Switchyard',
  orchard: 'Orchard run',
  crossing: 'Signal crossing',
  empty: 'Empty stage',
  lesson: 'Camera study',
}
export const tabs = ['pilot', 'motion', 'camera', 'route', 'code']
export const courses = [
  'post',
  'yard',
  'orchard',
  'crossing',
  'empty',
  'camera',
  ...routes.slice(1).map(r => r.id),
]
export const esc = s =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const label = (c, key) => (copy[key] ? copy[key] : key)
export function button(id, text, shape, classes = '', active = false) {
  const name = esc(text)
  return (
    '<button data-do="' +
    id +
    '" class="' +
    classes +
    (active ? ' selected' : '') +
    '" title="' +
    name +
    '" aria-label="' +
    name +
    '"' +
    (active ? ' aria-pressed="true"' : '') +
    '>' +
    (shape ? icon(shape) : '') +
    '<span>' +
    name +
    '</span></button>'
  )
}
const one = (id, text, shape, classes = '') => button(id, text, shape, 'single ' + classes)
const option = (id, name, chosen) =>
  '<option value="' + esc(id) + '"' + (chosen ? ' selected' : '') + '>' + esc(name) + '</option>'
export function metric(c, key, value) {
  const unit = parameterLabels[key][1]
  const text = (Math.round(value * 1000) / 1000).toString()
  const suffix = unit
  return text + (suffix ? (suffix === '°' || suffix === '×' ? '' : ' ') + suffix : '')
}
function slider(c, key, value = c.project.controls[key], range = knobs[key]) {
  const title = parameterLabels[key][0]
  const [min, max, step] = range
  return (
    '<label class="dial"><span>' +
    title +
    '</span><output id="v-' +
    key +
    '">' +
    metric(c, key, value) +
    '</output><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '" data-key="' +
    key +
    '" aria-label="' +
    title +
    '"></label>'
  )
}
const dials = (c, ...keys) => keys.map(k => slider(c, k)).join('')
const flags = (c, items, base, current) =>
  '<div class="strip">' +
  items.map(n => button(base + '-' + n, label(c, n), '', '', n === current)).join('') +
  '</div>'
function coursesList(c) {
  const name = 'Choose route'
  return (
    '<label class="field">' +
    icon('route') +
    '<select id="course" aria-label="' +
    name +
    '">' +
    (c.route === 'file' ? option('file', c.project.scene.name, true) : '') +
    (dispatch(c.route) ? option(c.route, label(c, c.route), true) : '') +
    courses
      .map(id => option(id, label(c, id === 'camera' ? 'lesson' : id), c.route === id))
      .join('') +
    '</select></label>'
  )
}
export function top(c) {
  const editing = c.mode === 'edit'
  const logo =
    '<button class="logo" data-do="menu" aria-label="' +
    'Kite Post menu' +
    '">' +
    mark +
    '<strong>Kite Post</strong>' +
    icon('menu') +
    '</button>'
  if (c.mode === 'lesson')
    return (
      logo +
      '<div class="actions">' +
      one('pause', c.freeze ? 'Resume' : 'Pause', c.freeze ? 'play' : 'stop') +
      one('lesson', 'Replay', 'reset') +
      button('takeover', 'Take control', 'pilot', 'navy') +
      '</div>'
    )
  if (c.route === 'camera' && !editing)
    return (
      logo +
      '<div class="actions">' +
      button('lesson', 'Replay', 'reset') +
      button('edit', 'Edit', 'edit', 'navy') +
      '</div>'
    )
  const progress = editing
    ? '<div class="history">' + one('undo', 'Undo', 'undo') + one('redo', 'Redo', 'redo') + '</div>'
    : '<div class="progress">' +
      icon('mail') +
      '<strong id="count"></strong><small id="flightTime"></small></div>'
  const end =
    '<div class="actions">' +
    one('reset', editing ? 'Restore defaults' : 'Restart', 'reset') +
    (editing
      ? one('files', 'Save a copy', 'save')
      : one('demo', 'Play the delivery', c.mode === 'demo' ? 'stop' : 'play')) +
    button(
      editing ? 'play' : 'edit',
      editing ? 'Play' : 'Edit',
      editing ? 'play' : 'edit',
      editing ? 'accent' : 'navy',
    ) +
    '</div>'
  return logo + progress + end
}
export function keyHints(c) {
  if (c.gamepad) {
    if (c.mode === 'demo') return '<kbd>A</kbd> Take control'
    if (c.route === 'camera') return '<kbd>L</kbd> Move <kbd>R</kbd> Look'
    return '<kbd>L</kbd> Move <kbd>B</kbd> Crouch <kbd>A</kbd> Jump & glide <span><kbd>R</kbd> Look <kbd>Menu</kbd> Pause</span>'
  }
  if (c.route === 'camera') return '<kbd>WASD</kbd> Move <kbd>S</kbd> Back up'
  return '<kbd>WASD</kbd> Move <kbd>C</kbd> Crouch <kbd>Space</kbd> Jump & glide <kbd>Q</kbd> Look ahead'
}
export function hud(c) {
  if (c.mode === 'lesson') {
    return (
      '<aside class="sample lensRead"><small>' +
      'Distance to the pilot' +
      '</small><b id="lensDistance"></b><div class="ruler"><i></i></div><span id="wallLabel"></span></aside>' +
      '<div class="lensActions">' +
      button('follow', c.behind ? 'Side view' : 'Behind pilot', 'camera') +
      button('lensCode', 'View code', 'code', 'navy') +
      '</div>'
    )
  }
  if (c.route === 'camera' && c.mode === 'play')
    return (
      '<div class="mission"><small>' +
      'Chase camera' +
      '</small><b>' +
      'Walk backwards towards the wall' +
      '</b></div><div id="keys">' +
      keyHints(c) +
      '</div>'
    )
  if (c.mode === 'edit') {
    const clips =
      c.tab === 'pilot' ? flags(c, ['idle', 'run', 'rise', 'glide'], 'pose', c.pose) : ''
    const control =
      c.tab === 'route'
        ? '<div class="orb">' +
          one('out', 'Zoom out', 'minus') +
          one('frame', 'Frame route', 'target') +
          one('in', 'Zoom in', 'plus') +
          '</div>'
        : ''
    return (
      '<aside class="sample"><b id="readout"></b><small id="reading"></small></aside>' +
      clips +
      control
    )
  }
  const navigation = '<div id="compass">' + icon('arrow') + '<span></span></div>'
  return (
    '<div class="mission"><small id="objective"></small><b id="purpose"></b></div>' +
    navigation +
    (isRoute(c.route)
      ? '<div id="airActions">' +
        '<div class="flyBar">' +
        (dispatch(c.route)
          ? button('rally', 'Stamp Rally', 'stamp')
          : button('routes', 'Air routes', 'stamp') + button('rally', 'Campaign', '')) +
        '</div>' +
        '<span id="marks" hidden></span><span id="splitTime" hidden></span></div>'
      : '') +
    '<div id="keys">' +
    keyHints(c) +
    '</div>' +
    '<div id="toast"></div><div id="won"></div>' +
    (c.mode === 'demo'
      ? '<div class="replay">' + button('takeover', 'Take control', 'play', 'accent') + '</div>'
      : '')
  )
}
export function touch(c) {
  if (c.mode !== 'play') return ''
  return (
    '<div id="thumb"><i></i></div><div class="hand">' +
    [
      ['run', 'Run', 'motion'],
      ['crouch', 'Crouch', 'low'],
      ['jump', 'Jump and glide', 'wing'],
    ]
      .map(
        ([key, title, shape]) =>
          '<button type="button" aria-label="' +
          title +
          '" data-hold="' +
          key +
          '">' +
          icon(shape) +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}
function appearance(c) {
  const sets = palettes
    .map(
      (look, i) =>
        '<button data-do="palette-' +
        i +
        '" aria-label="' +
        'Colours' +
        ' ' +
        (i + 1) +
        '">' +
        ['coat', 'cap', 'scarf']
          .map(key => '<i style="background:' + look[key] + '"></i>')
          .join('') +
        '</button>',
    )
    .join('')
  const colors = ['cap', 'coat', 'scarf', 'skin', 'wing']
    .map(
      key =>
        '<label class="paint"><input type="color" data-color="' +
        key +
        '" value="' +
        c.project.look[key] +
        '"><span>' +
        label(c, key) +
        '</span></label>',
    )
    .join('')
  const style = ['Aviator', 'Pom', 'Beret']
    .map((name, i) => button('style-' + i, name, '', '', c.project.look.style === i))
    .join('')
  return (
    '<h2>' +
    'Uniform' +
    '</h2><div class="sets">' +
    sets +
    '</div><div class="swatches">' +
    colors +
    '</div><div class="strip">' +
    style +
    '</div>' +
    '<h2>' +
    'Body' +
    '</h2>' +
    dials(c, 'height', 'radius', 'low')
  )
}
function movement(c) {
  return (
    '<h2>' +
    'On foot' +
    '</h2>' +
    dials(c, 'speed', 'run', 'jump', 'gravity', 'step') +
    '<h2>' +
    'Glider' +
    '</h2>' +
    dials(c, 'cruise', 'sink', 'crosswind') +
    '<details><summary>' +
    'Ground response' +
    '</summary>' +
    dials(c, 'acceleration', 'brake') +
    '</details>'
  )
}
function camera(c) {
  return (
    '<h2>' +
    'Chase camera' +
    '</h2>' +
    dials(c, 'distance', 'pitch', 'yaw', 'fov') +
    '<h2>' +
    'Wall response' +
    '</h2>' +
    '<label class="check"><input type="checkbox" id="avoid" ' +
    (c.project.controls.avoid ? 'checked' : '') +
    '>' +
    'Turn around corners' +
    '</label>' +
    dials(c, 'padding', 'spring') +
    '<p>' +
    'The red line shows the requested view. The green line ends at the safe camera position.' +
    '</p>' +
    button('obstacle', 'Try a wall behind the pilot', 'eye', 'wide')
  )
}
function route(c) {
  const nodes = c.project.scene.nodes,
    n = nodes.find(row => row.id === c.selected)
  const objects = nodes
    .filter(n => n.kind !== 'group')
    .map(row => option(row.id, row.id + ' · ' + row.name, row.id === c.selected))
    .join('')
  let fields = ''
  if (n) {
    for (const axis of ['x', 'y', 'z']) {
      const value = n[axis]
      fields += slider(c, axis, value, [
        Math.min(axis === 'y' ? -6 : -42, Math.floor(value) - 5),
        Math.max(axis === 'y' ? 12 : 42, Math.ceil(value) + 5),
        0.05,
      ])
    }
    if (['floor', 'wall', 'door'].includes(n.kind)) {
      fields +=
        slider(c, 'width', n.width, [0.1, Math.max(22, n.width), 0.05]) +
        slider(c, 'depth', n.depth, [0.1, Math.max(22, n.depth), 0.05]) +
        slider(c, 'sizeY', n.height, [0.1, Math.max(7, n.height), 0.05])
      if (n.kind === 'floor')
        fields += slider(c, 'riseZ', c.project.extras[n.id]?.riseZ ?? 0, [-n.depth, n.depth, 0.05])
    }
  }
  return (
    '<h2>' +
    'Course' +
    '</h2>' +
    coursesList(c) +
    '<div class="row">' +
    button('file', 'Open 3D scene', 'open') +
    button('addwall', 'Wall', 'plus') +
    '</div>' +
    '<h2>' +
    'Selection' +
    '</h2><label class="field">' +
    icon('target') +
    '<select id="item" aria-label="' +
    'Object' +
    '">' +
    objects +
    '</select></label>' +
    '<p>' +
    'Drag a building or letter on the map. Drag empty sky to orbit.' +
    '</p>' +
    fields +
    (n && n.kind !== 'player' ? button('remove', 'Remove this object', 'minus', 'wide warn') : '')
  )
}
function code(c) {
  return (
    '<h2>' +
    'Pilot rules' +
    '</h2><p>' +
    'This function runs before every physics step. Adjust the jump or the vertical speed of the wing.' +
    '</p>' +
    '<div class="field">' +
    icon('code') +
    '<select id="example" aria-label="' +
    'Example' +
    '">' +
    [
      ['usual', 'Original rules'],
      ['boost', 'High jump'],
      ['loft', 'Catch an updraft'],
      ['mail', 'Faster with each letter'],
    ]
      .map(([k, v]) => option(k, v, k === c.example))
      .join('') +
    '</select></div>' +
    '<textarea id="logic" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Veyra">' +
    esc(c.draft) +
    '</textarea><output id="diagnostic"></output>' +
    button('apply', 'Run rules', 'play', 'accent wide') +
    button('source', 'Save complete .vey', 'save', 'wide') +
    '<p>' +
    'The simulation runs at 120 steps per second. Inputs and movement use metres and seconds.' +
    '</p>'
  )
}
export function tools(c) {
  if (c.mode !== 'edit') return ''
  const pages = { pilot: appearance, motion: movement, camera, route, code }
  return (
    '<nav>' +
    tabs.map(k => button('tab-' + k, label(c, k), k, '', k === c.tab)).join('') +
    '</nav><section id="fields">' +
    pages[c.tab](c) +
    '</section>'
  )
}
export function dialog(c, name) {
  if (name === 'routes') return passport(c.book, c.route, c.retryLeg)
  if (name === 'rally') return rallyBook(c)
  let title,
    content = ''
  if (name === 'stamp') {
    const leg = dispatch(c.route).legs[c.miss - 1]
    title = 'Missed seal ' + c.miss
    content =
      '<p><b>' +
      jobs[leg.action] +
      '</b> · ' +
      tip(leg.action) +
      '</p>' +
      (c.retryLeg ? button('reissue', 'Retry from flag', 'reset', 'accent') : '') +
      button('line-' + c.route, 'Start over', 'play') +
      button('rally', 'Stamp Rally', 'stamp')
  } else if (name === 'lensCode') {
    title = 'Camera control'
    content =
      '<pre class="snippet">orbit(.0, .24435, 5.2, .19, 7.5, false)\nadvance(.0, cameraInput(tick), .0, .0, 0)</pre>' +
      '<p>' +
      'The arm shortens as soon as the wall enters the line of sight. Once free, the camera eases back to 5.2 m.' +
      '</p>'
  } else if (name === 'flight') {
    title = 'Flight paused'
    content =
      (c.interrupted
        ? '<p id="padIssue" role="status">Controller disconnected. Reconnect or use the keyboard or touch.</p>'
        : '') +
      button('close', 'Continue', 'play', 'accent') +
      button('reset', 'Restart flight', 'reset') +
      button('routes', 'Air routes', 'stamp') +
      button('rally', 'Campaign · Stamp Rally', 'stamp') +
      '<dl class="pad-map"><dt>Left stick</dt><dd>Move</dd>' +
      '<dt>Right stick</dt><dd>Look around</dd>' +
      '<dt>A · bottom</dt><dd>Jump or hold to glide</dd>' +
      '<dt>B / LT</dt><dd>Crouch</dd><dt>RT</dt><dd>Run</dd>' +
      '<dt>Y · top</dt><dd>Face the bird</dd><dt>X · left</dt><dd>Restart flight</dd>' +
      '<dt>Menu</dt><dd>Pause or resume</dd></dl>'
  } else if (name === 'menu') {
    title = 'Kite Post'
    content =
      coursesList(c) +
      button('routes', 'Air routes', 'stamp') +
      button('rally', 'Campaign · Stamp Rally', 'stamp') +
      button('guide', 'How to deliver a letter', 'help') +
      button('file', 'Open a scene or take', 'open') +
      button('files', 'Save a copy', 'save') +
      button('light', 'Change daylight', 'sun')
  } else if (name === 'guide') {
    title = 'Mountain mail'
    content =
      '<p>' +
      'Pick up the three letters and reach the brass bell. The little mechanical bird guides you to the next stop. Hold Q to face it.' +
      '</p>' +
      '<p>' +
      'Move with WASD. Hold Shift to run, C to crouch. Drag to look. Hold Space on the launch pad and keep moving forward to glide across the gap. A cable car runs alongside.' +
      '</p>' +
      '<p>' +
      'On a phone, steer with your left thumb. Use the other side to look around or hold a button.' +
      '</p><p>On an air route, take off from each orange pad. Keep moving forward and hold the wing through the hoop. A blue spring lifts you again. Keep the letters in sight as you land.' +
      '</p>'
  } else {
    title = 'Save a copy'
    content =
      button('project', 'Character project · JSON', 'save') +
      button('studio', 'Scene for Studio · JSON', 'route') +
      button('source', 'Complete program · .vey', 'code') +
      button('take', 'Input recording · JSON', 'motion') +
      button('takecode', 'Recorded run · .vey', 'code') +
      '<p>' +
      'Studio receives the scene layout. Use the character project to keep slope, controls, outfit and rules.' +
      '</p>'
  }
  return (
    '<div class="shade"><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="heading"><header><h2 id="heading">' +
    title +
    '</h2>' +
    one('close', 'Close', 'close') +
    '</header><div>' +
    content +
    '</div></section></div>'
  )
}
