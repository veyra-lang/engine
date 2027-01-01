import test from 'node:test'
import assert from 'node:assert/strict'
import { Stage, controls, sampleScene } from '@veyra-lang/engine'
import { readScene, sceneSources, actionSource } from '@veyra-lang/engine/scene'
const lights = { field: 'lights', test: '>=', value: 1 }
const score = { field: 'score', test: '==', value: 100 }
const jump = { field: 'jumps', test: '>=', value: 1 }
const win = { when: 'COLLECTED', source: 'first', do: 'win' }
function setup(...more) {
  const level = sampleScene('orchard')
  level.actions.push(...more)
  return level
}
function play(level, n = 88) {
  const stage = new Stage(level)
  for (let i = 0; i < n && !stage.won; i++) stage.step(controls.right)
  return stage
}
test('visual outcome sees the scripted score, awards the ordinary finish bonus once and survives replay', () => {
  const level = setup({ ...win, conditions: [score, lights] }, win)
  const stage = play(level)
  assert.equal(stage.state.tick, 45)
  assert.equal(stage.state.score, 300)
  assert.ok(stage.won)
  assert.deepEqual(
    stage.events.slice(-2).map(e => [e.kind, e.id, e.tick]),
    [
      ['COLLECTED', 'first', 45],
      ['FINISHED', 'first', 45],
    ],
  )
  const tape = stage.replay()
  const copy = Stage.fromReplay(tape)
  assert.deepEqual(copy.state, stage.state)
  copy.seek(44)
  assert.equal(copy.state.won, false)
  assert.equal(copy.state.score, 0)
  copy.stepRecorded()
  assert.deepEqual(copy.events, stage.events)
  assert.deepEqual(copy.state, stage.state)
  copy.dispose()
  stage.dispose()
})
test('thresholds and object matching guard existing operations as well as victory', () => {
  for (const [extra, expected] of [
    [{ ...win, conditions: [jump, lights] }, false],
    [{ ...win, conditions: [jump, lights], match: 'any' }, true],
    [{ ...win, source: 'second' }, false],
    [{ ...win, conditions: [{ field: 'tick', test: '<=', value: 44 }] }, false],
    [
      {
        ...win,
        conditions: [
          { field: 'tick', test: '>', value: 44 },
          { field: 'jumps', test: '<', value: 1 },
          { field: 'score', test: '!=', value: -20 },
        ],
      },
      true,
    ],
  ]) {
    const stage = play(setup(extra))
    assert.equal(stage.won, expected)
    stage.dispose()
  }
  const s = play(
    setup(
      { ...win, do: 'award', value: 17, conditions: [lights] },
      { ...win, do: 'award', value: 31, conditions: [jump] },
      { ...win, conditions: [{ ...score, value: 117 }] },
    ),
  )
  assert.equal(s.state.score, 317)
  assert.equal(s.won, true)
  s.dispose()
})
test('one finish when a rule and an ordinary goal are reached on the same tick', () => {
  const level = setup({ ...win, when: 'LANDED', source: null })
  const player = level.nodes.find(n => n.kind === 'player')
  level.nodes = level.nodes.filter(n => n.kind !== 'light')
  const portal = level.nodes.find(n => n.kind === 'portal')
  Object.assign(portal, { parent: player.parent, x: player.x, y: player.y, z: player.z })
  const stage = play(level)
  assert.equal(stage.won, true)
  assert.equal(stage.events.filter(e => e.kind === 'FINISHED').length, 1)
  assert.equal(stage.events.find(e => e.kind === 'FINISHED').id, 'exit')
  stage.dispose()
})
test('a win on the first of more than 32 simultaneous events is retained independently of the message ring', () => {
  const l = setup(win)
  const light = l.nodes.find(n => n.id === 'first')
  for (let i = 0; i < 39; i++) l.nodes.push({ ...light, id: 'extra' + i })
  const stage = play(l)
  assert.equal(stage.state.lights, 40)
  assert.equal(stage.state.score, 4200)
  assert.equal(stage.events.at(-1).kind, 'FINISHED')
  assert.equal(stage.events.at(-1).id, 'first')
  stage.dispose()
})
test('new condition data is bounded, normalized and detached, old source has no decision wrapper', () => {
  const l = setup({ ...win, conditions: [{ ...lights }] })
  const read = readScene(l)
  l.actions.at(-1).conditions[0].value = 9
  assert.equal(read.actions.at(-1).conditions[0].value, 1)
  assert.equal(read.actions.at(-1).match, 'all')
  assert.match(actionSource(read), /lights >= 1/)
  assert.ok(sceneSources(setup()).every(f => !f.source.includes('stageWin')))
  for (const fields of [
    { when: 'FINISHED' },
    { target: 'first' },
    { match: 'true' },
    { conditions: [null] },
    { conditions: [{ ...score, value: 1.12 }] },
    { conditions: [{ ...lights, value: -1 }] },
    { conditions: [{ ...score, test: '= 1 { won = true }' }] },
    { conditions: [{ ...score, field: 'score || won' }] },
    { conditions: 'score' },
    { conditions: Array(5).fill(score) },
  ])
    assert.throws(() => readScene(setup({ ...win, ...fields })))
})
