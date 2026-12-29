import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as file } from 'node:fs'
import { createCompiler } from '@veyra-lang/veyra/compiler'
import {
  createCharacter,
  readCharacter,
  readRecording,
  replayCharacter,
  sampleCharacter,
  standaloneCharacter,
  toStudio,
} from '../packages/engine/character/index.mjs'
import {
  airFormat,
  lineProgram,
  lineProject,
  inspectStep,
  summary,
  authentic,
  verifyLine,
  postBook,
  routes,
} from '../web/character/routes.mjs'

const compiler = createCompiler(file(new URL(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))))
const source = file(new URL('../web/character/air.vey', import.meta.url), 'utf8')
const module = new WebAssembly.Module(compiler.compile(source, { metadata: false }).bytes)
const settings = routes.slice(1).map(r => r.id)
function fresh(id) {
  const project = lineProject(module, id)
  return { e: lineProgram(module, id), rig: createCharacter(project) }
}
function flight(id, { type = 'keys', cadence = 8, delay = 0, run = false } = {}) {
  const { e, rig } = fresh(id)
  let command = {},
    wing = false,
    touched = 0,
    off = -1
  const s = rig.s
  for (let n = 0; n < delay; n++) {
    rig.step()
    assert.ok(inspectStep(e, s, {}))
  }
  for (let n = 0; n < 4000 && !s.victory && !s.deaths; n++) {
    if (n % cadence === 0) {
      const x = e.bearingX(s.px, s.pz, !s.grounded)
      const digit = (x - s.px) * 0.82 - s.vx * 0.12
      wing ||= !s.grounded
      const analog = Math.min(1, Math.max(-1, digit))
      let right = type === 'stick' ? analog : Math.abs(digit) > 0.29 ? Math.sign(digit) : 0
      if (type === 'bird' || type === 'straight') right = 0
      if (type === 'express') {
        // Take the straight ferry, deliberately bypassing the centre seal.
        if (s.pz < e.isleZ(1) - 1.5 && s.pz > e.ringZ(1) - 1.2)
          right = Math.min(1, Math.max(-1, (e.directX() - s.px) * 0.82 - s.vx * 0.12))
      }
      command = { right, forward: 1, jump: wing, glide: wing, run, track: type === 'bird' }
      if (type === 'demo')
        command = { right: e.demoAxis(s.px, s.pz, s.vx), forward: 1, glide: !s.grounded }
    }
    rig.step(command)
    assert.ok(inspectStep(e, s, command))
    if (s.message === 2 && s.messageId !== off) {
      touched++
      off = s.messageId
    }
  }
  return { id, e, rig, s, result: summary(e), take: rig.recording(), touched }
}
const encode = (id, take) =>
  JSON.stringify({ format: airFormat, line: id, commands: take.segments })
function storage() {
  const data = new Map()
  return { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v), data }
}

test('Air Post compiles the stamp and clock checks in scalar and optimised modes', () => {
  for (const optimize of [false, true]) {
    const bytes = compiler.compile(source, {
      metadata: true,
      tests: true,
      simd: optimize,
      optimize,
    }).bytes
    const compiled = new WebAssembly.Module(bytes)
    const { tests } = JSON.parse(
      new TextDecoder().decode(WebAssembly.Module.customSections(compiled, 'veyra')[0]),
    )
    assert.ok(tests.length >= 2)
    for (const name of tests)
      new WebAssembly.Instance(compiled, { math: Math }).exports[name.name]()
  }
  assert.throws(() => lineProgram(module, 'unknown'))
  assert.deepEqual(lineProject(module, 'post'), sampleCharacter('post'))
})
test('Three full lines support a thumbstick, keyboard, sprint and the unranked demonstration', () => {
  for (const id of settings) {
    for (const type of ['keys', 'stick', 'demo']) {
      for (const run of type === 'keys' ? [false, true] : [false]) {
        const f = flight(id, { type, run, cadence: type === 'demo' ? 1 : 8 })
        const label = id + ' ' + type + ' ' + run
        assert.ok(f.s.victory, label)
        assert.equal(f.result.clean, true, label)
        assert.equal(f.result.mask, 7, label)
        assert.equal(f.result.falls, 0, label)
        assert.equal(f.s.collected, 3, label)
        assert.ok(f.result.longest > 200, label)
        assert.ok(f.result.air > 420, label)
        assert.equal(f.touched, id === 'mill' ? 3 : id === 'lantern' ? 4 : 6, label)
        assert.ok(
          f.result.splits.every((v, i, a) => v > (i ? a[i - 1] : 0)),
          label,
        )
        const replay = replayCharacter(f.take)
        assert.deepEqual(replay.point(), f.rig.point())
        assert.equal(replay.s.victory, f.s.victory)
        assert.equal(replay.s.deaths, 0)
        const checked = verifyLine(module, id, encode(id, f.take))
        assert.equal(checked.ticks, f.s.tick)
        assert.equal(checked.marks, 3)
        const sample = {}
        assert.ok(!checked.position(0, sample) && !checked.position(checked.ticks + 1, sample))
        assert.ok(checked.position(121, sample))
        const expected = replayCharacter(f.take, { until: 121 }).s
        assert.deepEqual([sample.x, sample.y, sample.z], [expected.px, expected.py, expected.pz])
      }
    }
  }
})
test('A direct ferry and the gold hoop lead to the same bell, while the bird misses precision seals', () => {
  const direct = flight('lantern', { type: 'express' }),
    gold = flight('lantern')
  assert.ok(direct.s.victory && gold.s.victory)
  assert.equal(direct.touched, 4)
  assert.equal(direct.e.marked(1), 0)
  assert.equal(gold.e.marked(1), 1)
  for (const id of settings) {
    const f = flight(id, { type: 'bird' })
    assert.ok(f.s.victory)
    assert.equal(f.result.clean, false)
    assert.ok(f.result.marks < 3)
  }
  const lost = flight('aurora', { type: 'straight' })
  assert.equal(lost.s.deaths, 1)
  assert.ok(lost.s.checkpoint >= 0)
  assert.equal(lost.result.marks, 0)
  assert.equal(lost.e.anchorTick.value > 0, true)
  assert.equal(lost.s.pz, lost.rig.a.item.z[lost.s.checkpoint])
})
test('Idle time is free, while a best and a clean flight survive a fresh book independently', () => {
  const a = flight('mill', { delay: 190 }),
    slow = flight('mill'),
    fast = flight('mill', { type: 'bird', run: true })
  assert.equal(a.result.ticks, slow.result.ticks)
  assert.equal(a.s.tick, slow.s.tick + 190)
  const disk = storage(),
    book = postBook(module, disk)
  const first = book.finish('mill', a.take)
  assert.ok(first.best && first.perfect)
  const second = book.finish('mill', fast.take)
  assert.ok(second.best && !second.perfect)
  assert.equal(second.previous.ticks, slow.result.ticks)
  const row = postBook(module, disk).entry('mill')
  assert.equal(row.fast.ticks, fast.result.ticks)
  assert.equal(row.full.ticks, slow.result.ticks)
  assert.equal(row.full.clean, true)
  assert.equal(row.fast.clean, false)
  assert.equal(book.finish('mill', slow.take).best, false)
  const bad = {
    getItem() {
      throw Error('denied')
    },
    setItem() {
      throw Error('quota')
    },
  }
  const temporary = postBook(module, bad)
  assert.equal(temporary.entry('mill').inMemory, true)
  assert.equal(temporary.finish('mill', a.take).checked.ticks, a.result.ticks)
  assert.equal(temporary.entry('mill').fast.ticks, a.result.ticks)
})
test('Malformed storage, made-up times, changed courses and unfinished controls cannot claim personal records', () => {
  const f = flight('mill')
  const record = JSON.parse(encode('mill', f.take))
  const verify = v => verifyLine(module, 'mill', JSON.stringify(v))
  for (const change of [
    { format: 'future' },
    { line: 'aurora' },
    { time: 1 },
    { commands: [] },
    { commands: f.take.segments.slice(0, -1) },
    { commands: [...f.take.segments, [1, 0, 0, 0, 0, 0]] },
    { commands: [[1, 0, 0, 0, 0, 64]] },
    { commands: [[14401, 0, 0, 0, 0, 0]] },
    { commands: [[-1, 0, 0, 0, 0, 0]] },
    { commands: [[12, 0, 0, 7, 0, 1]] },
    { commands: [[12, 0, 0, 0, 0, 1.025]] },
  ])
    assert.throws(() => verify({ ...record, ...change }))
  for (const text of ['', 'null', '[', ' '.repeat(400000)])
    assert.throws(() => verifyLine(module, 'mill', text))
  const disk = storage(),
    book = postBook(module, disk)
  const fake = structuredClone(f.take)
  fake.project.scene.nodes[0].x += 0.3
  assert.throws(() => book.finish('mill', fake))
  fake.project = structuredClone(f.take.project)
  fake.project.controls.cruise = 15
  assert.throws(() => book.finish('mill', fake))
  fake.project = structuredClone(f.take.project)
  fake.project.program = 'fn onControl() { wishSpeed = 40.0 }'
  assert.throws(() => book.finish('mill', fake))
  assert.equal(disk.data.size, 0)
  disk.setItem(airFormat + '.mill.fast', '{"ticks":1}')
  assert.equal(book.entry('mill').discarded, true)
  assert.equal(book.entry('mill').fast, null)
  assert.ok(book.finish('mill', f.take).best)
})
test('All added lines use transferable Studio floors, working airborne pads and standalone Veyra takes', () => {
  for (const id of settings) {
    const { take, rig } = flight(id)
    const emit = standaloneCharacter(take)
    const bytes = compiler.compile(emit, { metadata: true, maxBytes: 524288 }).bytes
    const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), { math: Math }).exports
    assert.equal(e.performTake(), rig.s.tick)
    assert.equal(e.victory.value, rig.s.victory)
    assert.equal(e.collected.value, 3)
    const scene = toStudio(take.project)
    assert.equal(scene.mode, '3d')
    const imported = readCharacter(scene)
    assert.equal(imported.scene.nodes.length, take.project.scene.nodes.length)
    assert.equal(imported.scene.nodes.filter(n => n.kind === 'light').length, 3)
    assert.ok(imported.scene.nodes.filter(n => n.kind === 'pad').length >= 3)
    assert.ok(authentic(module, id, readRecording(take).project))
  }
})
