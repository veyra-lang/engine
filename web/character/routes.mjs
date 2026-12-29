import { scene, node } from '../../packages/engine/scene.mjs'
import {
  characterFormat,
  readCharacter,
  sampleCharacter,
  characterOptions,
  startingRules,
  createCharacter,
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
export const isRoute = id => routes.some(r => r.id === id)
export function lineProgram(module, id) {
  const n = routes.findIndex(r => r.id === id)
  const api = new WebAssembly.Instance(module, { math: Math }).exports
  if (!api.configure(n)) throw RangeError('Choose an Air Post route.')
  return api
}
export function lineProject(module, id) {
  if (id === 'post') return sampleCharacter('post')
  const e = lineProgram(module, id),
    n = e.line.value,
    route = routes[n]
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
      x + (i === 0 ? 0.73 : 0),
      y + 0.45,
      z + 0.82,
      3.32,
      2.56,
      1.94,
      '#ffecbd',
      'mail',
    )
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
      add(
        'pad',
        'breeze' + i,
        e.ringX(i),
        y - 0.02,
        e.ringZ(i) - 0.96,
        5.08,
        3.23,
        0.9,
        '#19b8ca',
        'deck',
        { force: 7.74 },
      )
    }
    if (e.ferry(i)) {
      add(
        'pad',
        'express',
        e.directX(),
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
  const project = lineProject(module, id)
  const take = readRecording({
    format: 'veyra.character.take.1',
    segments: record.commands,
    project,
  })
  if (take.length > 14400) throw RangeError('A pace flight lasts up to two minutes.')
  const test = lineProgram(module, id),
    motor = createCharacter(project)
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
  const entries = new Map()
  const key = (id, slot) => airFormat + '.' + id + '.' + slot
  function entry(id) {
    if (!isRoute(id)) throw RangeError('Unknown line')
    if (entries.has(id)) return entries.get(id)
    const value = { fast: null, full: null, inMemory: !storage, discarded: false }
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
        const checked = verifyLine(module, id, data)
        if (slot === 'full' && !checked.clean) throw Error('Incomplete collection')
        value[slot] = checked
      } catch {
        value.discarded = true
      }
    }
    entries.set(id, value)
    return value
  }
  function finish(id, take) {
    if (!authentic(module, id, take.project)) throw Error('Edited routes are for practice.')
    const raw = JSON.stringify({ format: airFormat, line: id, commands: take.segments })
    const checked = verifyLine(module, id, raw)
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
  return { entry, finish }
}
