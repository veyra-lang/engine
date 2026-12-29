import { circuit, dispatch, issue } from './circuit.mjs'
import { scene, node } from '../../packages/engine/scene.mjs'
import {
  characterFormat,
  readCharacter,
  sampleCharacter,
  characterOptions,
  startingRules,
  createCharacter,
  bindCharacter,
  palettes,
  readRecording,
} from '../../packages/engine/character/index.mjs'

export const routes = [
  {
    id: 'post',
    title: 'Mountain post',
    place: 'Post office',
    story: 'Three letters for the brass bell beyond the gorge.',
    theme: 'morning',
    tint: '#a84525',
    seal: 'pine',
    color: '#87ba67',
  },
  {
    id: 'mill',
    title: 'Windmill row',
    place: 'The miller',
    story: 'Carry the sail plans over the orchards. Aim for the little seals inside the hoops.',
    theme: 'morning',
    tint: '#9e4b17',
    seal: 'wheel',
    color: '#b8ca5c',
  },
  {
    id: 'lantern',
    title: 'Lantern sound',
    place: 'The keeper',
    story: 'Take the tide tables to the lighthouse. Ride the blue spring over the long second gap.',
    theme: 'dusk',
    tint: '#9c3241',
    seal: 'halo',
    color: '#db9850',
  },
  {
    id: 'aurora',
    title: 'Star station',
    place: 'The astronomer',
    story: 'Deliver a star chart. Lean left against the crosswind and ride three air springs.',
    theme: 'midnight',
    tint: '#31508a',
    seal: 'star',
    color: '#599797',
  },
]
export const destinations = routes.concat(circuit)
export const isRoute = id => !!dispatch(id) || routes.some(r => r.id === id)
export function lineProgram(module, id, reuse) {
  const mail = dispatch(id)
  const n = mail?.station ?? routes.findIndex(r => r.id === id)
  const api = reuse ?? new WebAssembly.Instance(module, { math: Math }).exports
  if (!api.configure(n)) throw RangeError('Choose an Air Post route.')
  if (mail) issue(api, mail)
  return api
}
export function lineProject(module, id, configured) {
  if (id === 'post') return sampleCharacter('post')
  const e = configured ?? lineProgram(module, id),
    n = e.line.value,
    route = dispatch(id) ?? routes[n]
  const extras = {},
    nodes = []
  function add(kind, id, x, y, z, width, height, depth, color, skin = 'plain', more = {}) {
    nodes.push(node(kind, { id, x, y, z, width, height, depth, color, ...more }))
    if (skin !== 'plain') extras[id] = { skin }
  }
  add('player', 'pilot', 0, 0, 4)
  for (let i = 0; i < 4; i++) {
    const x = e.isleX(i),
      y = e.isleY(i),
      z = e.isleZ(i)
    const side = i % 2 ? -1 : 1
    const roofs = ['#c64c30', '#de843f', '#9d3646', '#5b66ba']
    add('floor', 'island' + i, x, y, z, 12, 4.2, 11.8, route.color, 'meadow')
    add('wall', 'home' + i, x - side * 4.38, y, z + 0.67, 2.38, 2.37, 3.54, roofs[n], 'lodge')
    add(
      'wall',
      'landmark' + i,
      x + side * 4.5,
      y,
      z - 0.08,
      1.31,
      n === 3 ? 3.16 : 4.08,
      1.31,
      '#964f34',
      'beam',
    )
    for (const j of [0, 1, 2]) {
      const dir = j === 0 ? -side : side
      const h = 2.98 + 0.84 * ((n + i + j) % 3)
      add(
        'tree',
        'tree' + i + 'x' + j,
        x + dir * (j === 1 ? 4.7 : 4.08),
        y,
        z + [-3.4, 3.65, -3.36][j],
        h * 0.45,
        h,
        h * 0.45,
        ['#24675b', '#529557', '#1c6570'][(n + j) % 3],
      )
    }
    if (i === 3) {
      add('portal', 'address', x, y, z - 2.37, 3.16, 3.45, 1.56, '#da522f', 'bell')
      continue
    }
    add(
      'light',
      'letter' + 'ABC'[i],
      route.number ? e.dispatchX(i) : x + (i === 0 ? 0.73 : 0),
      y + 0.45,
      z + 0.82,
      e.job(i) === 8 ? 1.64 : 3.32,
      2.56,
      1.94,
      '#ffecbd',
      'mail',
    )
    if (e.low(i)) {
      add('wall', 'roof' + i, x, y + 1.014, z - 1.224, 5.63, 0.656, 0.879, '#ce4535', 'arch')
      for (const dir of [-1, 1])
        add(
          'wall',
          (dir < 0 ? 'port' : 'starboard') + i,
          x + dir * 2.7,
          y,
          z - 1.224,
          0.28,
          1.84,
          0.91,
          '#266570',
          'beam',
        )
    }
    add('flag', 'save' + i, x, y, z - 0.99, 3.1, 1.89, 1.28, '#12ab93', 'dawn')
    add('pad', 'launch' + i, x, y, e.departureZ(i), 3.7, 0.18, 1.7, '#ed5c2a', 'deck', {
      force: 8.6,
    })
    add(
      'decor',
      'hoop' + i,
      e.ringX(i),
      e.ringY(i),
      e.ringZ(i),
      4.84,
      4.84,
      0.18,
      '#ffcf6a',
      'ring',
    )
    if (e.spring(i)) {
      const dive = e.job(i) === 5
      add(
        'pad',
        'breeze' + i,
        e.ringX(i),
        y - (dive ? 2.16 : 0.02),
        e.ringZ(i) - (dive ? 0.835 : 0.96),
        5.08,
        dive ? 4.4 : 3.23,
        0.9,
        '#19b8ca',
        'deck',
        { force: dive ? 8.31 : 7.74 },
      )
    }
    if (e.ferry(i)) {
      add(
        'pad',
        route.number ? 'express' + i : 'express',
        route.number ? e.ringX(i) - 3.74 : e.directX(),
        y - 0.03,
        e.ringZ(i) - 0.96,
        3.38,
        3.23,
        0.9,
        '#22b8be',
        'deck',
        { force: 7.74 },
      )
    }
  }
  const o = characterOptions({ distance: 6.14, pitch: 15, fov: 59, crosswind: e.crosswind() })
  const level = scene({
    mode: '3d',
    name: route.title,
    theme: route.theme,
    fall: -8.5,
    nodes,
    speed: o.speed,
    jump: o.jump,
    gravity: o.gravity,
  })
  return readCharacter({
    format: characterFormat,
    scene: level,
    extras,
    controls: o,
    look: palettes[n],
    program: startingRules,
  })
}

export function inspectStep(e, s, c) {
  if (e.rally.value) e.expressRun(!!c.run)
  const movement = Boolean(c.forward || c.right || c.x || c.z || c.jump || c.glide)
  return !!e.observe(
    s.tick,
    s.px,
    s.py,
    s.pz,
    s.wingOpen,
    s.grounded,
    s.collected,
    !!s.victory,
    s.deaths,
    s.checkpoint,
    movement,
  )
}
export function summary(e) {
  return {
    ticks: e.finish.value,
    marks: e.postmarks.value,
    mask: e.stampMask(),
    clean: !!e.clean(),
    falls: e.lastReturn.value,
    air: e.airTicks.value,
    longest: e.bestFlight.value,
    splits: Array.from({ length: 4 }, (_, i) => e.splitAt(i)),
  }
}

// A saved time is never trusted. Keep the route revision and input words,
// then reproduce the delivery with the original pilot before displaying it.
export const airFormat = 'kite.post.2'
const pageLimit = 384 * 1024
const sampleEvery = 6
function signature(project) {
  return JSON.stringify([
    project.controls,
    project.scene.nodes,
    project.scene.fall,
    project.extras,
    project.program,
  ])
}
export function authentic(module, id, project) {
  return isRoute(id) && signature(lineProject(module, id)) === signature(project)
}
export function unpack(row) {
  const [, right, forward, turn, pitch, mask] = row
  return {
    right,
    forward,
    turn,
    pitch,
    jump: !!(mask & 1),
    run: !!(mask & 2),
    crouch: !!(mask & 4),
    glide: !!(mask & 8),
    track: !!(mask & 16),
    world: !!(mask & 32),
  }
}
export function verifyLine(module, id, raw) {
  return inspectRecording(module, id, raw, {})
}
// A book can contain a hundred recordings. Recycle a separate verifier
// across the synchronous checks. Each bind clears the course, lays out
// the original nodes and resets the complete pilot. No active rig or
// imported program ever enters this pair of Wasm instances.
function inspectRecording(module, id, raw, workspace) {
  if (!isRoute(id) || typeof raw !== 'string' || raw.length > pageLimit)
    throw Error('Use a saved route.')
  const record = JSON.parse(raw)
  if (
    record?.format !== airFormat ||
    record.line !== id ||
    Object.keys(record).length !== 3 ||
    !Array.isArray(record.commands) ||
    !record.commands.length ||
    record.commands.length > 7200
  )
    throw Error('A flight needs a line and real controls.')
  const test = lineProgram(module, id, workspace.line)
  workspace.line = test
  const project = lineProject(module, id, test)
  const take = readRecording({
    format: 'veyra.character.take.1',
    segments: record.commands,
    project,
  })
  if (take.length > 14400) throw RangeError('A pace flight lasts up to two minutes.')
  const motor = workspace.pilot ? bindCharacter(workspace.pilot, project) : createCharacter(project)
  workspace.pilot ??= { module: motor.module, exports: motor.api }
  const path = new Float32Array((Math.ceil(take.length / sampleEvery) + 2) * 4)
  const s = motor.s
  let cursor = 0
  function keep() {
    path[cursor++] = s.px
    path[cursor++] = s.py
    path[cursor++] = s.pz
    path[cursor++] = s.heading
  }
  for (const row of take.segments) {
    const cmd = unpack(row)
    for (let n = 0; n < row[0]; n++) {
      if (s.victory) throw Error('A take must end on delivery.')
      motor.step(cmd)
      if (!inspectStep(test, s, cmd)) throw Error('Unexpected motion.')
      if (test.started.value >= 0 && (test.elapsed.value - 1) % sampleEvery === 0) keep()
    }
  }
  if (!s.victory || !test.finish.value || s.tick !== s.victory)
    throw Error('No delivery in this take.')
  if (
    test.wrongLeg.value ||
    (test.rally.value && [0, 1, 2].some(i => test.mandatory(i) && !test.marked(i)))
  )
    throw Error('Missing a required postmark.')
  keep()
  const receipt = { ...summary(test), take }
  return {
    ...receipt,
    position(tick, out) {
      if (tick < 1 || tick > receipt.ticks) return false
      const frame = (tick - 1) / sampleEvery,
        i = Math.floor(frame) * 4
      if (i + 7 >= cursor) return false
      const t = Math.max(0, Math.min(1, frame - i / 4))
      out.x = path[i] + (path[i + 4] - path[i]) * t
      out.y = path[i + 1] + (path[i + 5] - path[i + 1]) * t
      out.z = path[i + 2] + (path[i + 6] - path[i + 2]) * t
      out.heading = path[i + 3]
      return true
    },
  }
}

export function postBook(module, storage) {
  const workspace = {}
  const entries = new Map()
  const key = (id, slot) => airFormat + '.' + id + '.' + slot
  function entry(id) {
    if (!isRoute(id)) throw RangeError('Unknown line')
    if (entries.has(id)) return entries.get(id)
    const value = { fast: null, full: null, inMemory: !storage, discarded: false }
    let rawFast = null
    for (const slot of ['fast', 'full']) {
      let data
      try {
        data = storage?.getItem(key(id, slot))
      } catch {
        value.inMemory = true
        continue
      }
      if (!data) continue
      try {
        const checked =
          rawFast === data ? value.fast : inspectRecording(module, id, data, workspace)
        if (slot === 'full' && !checked.clean) throw Error('Incomplete collection')
        value[slot] = checked
        if (slot === 'fast') rawFast = data
      } catch {
        value.discarded = true
      }
    }
    if (dispatch(id) && !value.fast && value.full) value.fast = value.full
    entries.set(id, value)
    return value
  }
  function frontier() {
    for (const card of circuit) if (!entry(card.id).fast) return card.number
    return circuit.length
  }
  function finish(id, take) {
    const card = dispatch(id)
    if (card && card.number > frontier()) throw Error('Deliver the earlier bags first.')
    if (!authentic(module, id, take.project)) throw Error('Edited routes are for practice.')
    const raw = JSON.stringify({ format: airFormat, line: id, commands: take.segments })
    const checked = inspectRecording(module, id, raw, workspace)
    const row = entry(id)
    const previous = row.fast
    const best = !previous || checked.ticks < previous.ticks
    const perfect = checked.clean && (!row.full || checked.ticks < row.full.ticks)
    function save(slot) {
      row[slot] = checked
      try {
        storage?.setItem(key(id, slot), raw)
      } catch {
        row.inMemory = true
      }
    }
    if (best) save('fast')
    if (perfect) save('full')
    return { best, perfect, previous, row, checked }
  }
  return { entry, finish, frontier }
}
