import test from 'node:test'
import assert from 'node:assert/strict'
import { createBreakpoints } from '@veyra-lang/engine/debug'
import { Stage, expandInputs, sampleScene } from '@veyra-lang/engine'
import { Game } from '@veyra-lang/engine/play'
import { courses } from '../web/studio/courses.mjs'
import { templates } from '../web/studio/games/project.mjs'

test('Breakpoints trigger on edges, never on a held threshold or a rewind', () => {
  const start = { tick: 4, count: 0, power: 1, spent: false }
  const conditions = [
    { field: 'count', when: 'minimum', value: 2 },
    { field: 'count', when: 'increase' },
    { field: 'power', when: 'maximum', value: 0.25 },
    { field: 'power', when: 'decrease' },
    { field: 'spent', when: 'equal', value: true },
    { field: 'spent', when: 'change' },
    { field: 'tick', when: 'equal', value: 5 },
  ]
  const bp = createBreakpoints(start, conditions)
  conditions[0].value = 999
  assert.equal(bp.rules[0].value, 2)
  assert.ok(Object.isFrozen(bp.rules[0]))
  const end = { tick: 5, count: 3, power: 0.25, spent: true }
  assert.deepEqual(
    bp.check(start, end).stops.map(s => s.index),
    [0, 1, 2, 3, 4, 5, 6],
  )
  assert.equal(bp.check(end, { ...end, tick: 6 }), null)
  assert.equal(bp.check(start, { ...end, tick: 7 }), null)
  assert.equal(bp.check(end, start), null)
  assert.equal(bp.check(start, end).stops[2].to, 0.25)
  assert.equal(createBreakpoints(start, []).check(start, end), null)
})
test('Invalid fields and unsafe comparison types are rejected without interpreting text', () => {
  const state = { tick: 0, ready: false }
  const valid = { field: 'tick', when: 'equal', value: 1 }
  for (const rule of [
    null,
    { ...valid, value: -2 },
    { ...valid, value: 1.5 },
    { ...valid, value: Infinity },
    { ...valid, value: '1' },
    { ...valid, field: 'ready' },
    { field: 'ready', when: 'increase' },
    { field: 'tick', when: 'unknown' },
    { field: 'toString', when: 'change' },
    { field: '__proto__', when: 'change' },
    { field: 'tick', when: 'change', value: 2 },
  ])
    assert.throws(() => createBreakpoints(state, [rule]))
  assert.throws(() => createBreakpoints(state, [valid, valid]))
  assert.throws(() => createBreakpoints(state, Array(17).fill(valid)))
  assert.throws(() =>
    createBreakpoints(state, [{ field: 'ready', when: 'change' }]).check(state, { tick: 1 }),
  )
  assert.throws(() =>
    createBreakpoints(state, [{ field: 'ready', when: 'change' }]).check(state, {
      tick: 1,
      ready: 3,
    }),
  )
})
test('A stopped recording can be inspected and replayed without consuming a command or losing the future', () => {
  for (const stage of [false, true]) {
    const game = stage ? new Stage(sampleScene('orchard')) : new Game(templates.sparks.create())
    const cmds = stage ? expandInputs(courses.orchard) : templates.sparks.run()
    const rule = createBreakpoints(game.state, [
      { field: stage ? 'score' : 'lit', when: 'minimum', value: stage ? 50 : 2 },
      { field: 'won', when: 'equal', value: true },
    ])
    const stops = []
    for (const cmd of cmds) {
      const before = game.state
      game.step(cmd)
      const hit = rule.check(before, game.state)
      if (hit) stops.push(hit.tick)
    }
    const end = game.state,
      latest = game.loop.latest,
      recording = game.replay()
    assert.deepEqual(stops, stage ? [45, 366] : [37, 145])
    assert.ok(end.won)
    game.seek(stops[0] - 1)
    const from = game.state
    game.stepRecorded()
    assert.equal(rule.check(from, game.state).tick, stops[0])
    assert.equal(game.loop.latest, latest)
    game.seek(latest)
    assert.deepEqual(game.state, end)
    assert.deepEqual(game.replay(), recording)
    game.dispose()
  }
})
