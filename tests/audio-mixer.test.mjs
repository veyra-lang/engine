import assert from 'node:assert/strict'
import test from 'node:test'
import { createMixer, connectAudio, renderPCM, stageSounds } from '@veyra-lang/engine/audio'
import { Stage, expandInputs } from '@veyra-lang/engine'
import { example } from '../tools/ports-fixtures.mjs'
const hit = Object.freeze({
  serial: 0,
  effect: 'click',
  event: 'button',
  tick: 0,
  frame: 0,
  left: 20001,
  right: 15028,
})

test('the sound mixer shares routing, integer rounding and voice limits between offline and live cues', () => {
  const scheduled = []
  let clears = 0,
    closed = 0
  const mix = createMixer(
    { ui: ['button'], player: ['jump', 'slide'] },
    {
      play(cue) {
        scheduled.push(cue)
      },
      clear() {
        clears++
      },
      dispose() {
        closed++
      },
    },
  )
  mix.setVolume('ui', 0.5)
  mix.mute('player')
  const raw = [
    hit,
    ...Array.from({ length: 22 }, (_, i) => ({ ...hit, event: 'jump', serial: i + 1 })),
    { ...hit, event: 'speech', frame: 300 },
  ]
  for (const cue of raw) mix.play(cue)
  assert.deepEqual(scheduled, [{ ...hit, left: 10001, right: 7514 }, raw.at(-1)])
  assert.deepEqual(mix.renderPCM(raw, 2400), renderPCM(scheduled, 2400))
  assert.equal(hit.left, 20001)
  mix.mute('ui')
  assert.equal(mix.mix(hit), null)
  mix.mute('ui', false)
  const state = mix.state('ui')
  state.gain = 1
  assert.equal(mix.mix(hit).left, 10001)
  mix.clear()
  mix.dispose()
  mix.dispose()
  mix.play(hit)
  assert.deepEqual([clears, closed, scheduled.length], [1, 1, 2])
  assert.equal(mix.resume(), false)
})

test('muting a gameplay group cannot alter an Orchard run or duplicate a cue on seek', async t => {
  const tape = example('orchard')
  const game = new Stage({ ...tape.scene, sounds: stageSounds })
  const fired = []
  const mix = createMixer({ reward: ['COLLECTED'] }, { play: c => fired.push(c) })
  mix.mute('reward')
  const track = connectAudio(game, { output: mix })
  t.after(() => {
    track.dispose()
    game.dispose()
  })
  assert.ok(await track.resume())
  for (const command of expandInputs(tape.commands)) game.step(command)
  assert.deepEqual(game.state, tape.state)
  assert.ok(fired.length > 0 && !fired.some(c => c.event === 'COLLECTED'))
  const n = fired.length
  game.seek(0)
  assert.equal(fired.length, n)
  mix.mute('reward', false)
  while (game.stepRecorded()) continue
  assert.equal(fired.filter(c => c.event === 'COLLECTED').length, 3)
  assert.deepEqual(game.state, tape.state)
})

test('ambiguous routes and invalid mixer states are rejected', () => {
  assert.throws(() => createMixer({ a: ['x'], b: ['x'] }))
  assert.throws(() => createMixer({}))
  const m = createMixer({ a: ['x'] })
  assert.throws(() => m.setVolume('b', 0.2))
  assert.throws(() => m.setVolume('a', -1))
  assert.throws(() => m.mute('a', 'true'))
  assert.deepEqual(m.state('a'), { muted: false, gain: 1 })
})
