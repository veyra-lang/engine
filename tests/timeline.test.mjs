import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation, Timeline } from '@veyra-lang/engine/app'
import { gameSources, readGame } from '@veyra-lang/engine/play'
import { compile } from '@veyra-lang/veyra'
const project = readGame({
  format: 'veyra.game.1',
  width: 12,
  height: 8,
  hz: 30,
  source: `
state pos = 0
state outcome = 0
buffer seenWords: int[16]
fn start() { pos = 42 }
fn advance(input: int) {
    pos += input
    seenWords[playTick & 15] = input
    if input == 35 { outcome = 1 }
    if input == -30 { seenWords[playTick + 100] = 7 }
}
`,
  values: [{ id: 'pos', read: 'pos' }],
  outcome: { read: 'outcome', win: 1, lose: 2 },
})
const program = compile(gameSources(project), { fuel: true }).bytes
const start = () => new Simulation(project, program)
test('a compiled player scrubs, replays and branches without keeping an unbounded list of snapshots', () => {
  for (const capacity of [2, 7, 8, 17, 35]) {
    const game = start()
    const tape = new Timeline(game, {
      capacity,
      interval: Math.min(4, capacity),
      maxHistory: 56000,
    })
    const states = [game.hash],
      commands = []
    for (let i = 0; i < 210; i++) {
      const w = ((i % 17) - 8) * 321
      assert.ok(tape.step(w))
      commands.push(w)
      states.push(game.hash)
      assert.ok(tape.latest - tape.earliest <= capacity)
      assert.ok(tape.bytes <= 56000 + 4 * capacity)
      if (i % 7 === 4) {
        const last = tape.latest
        tape.seek(tape.earliest)
        assert.equal(game.hash, states[tape.earliest])
        assert.deepEqual([...tape.commands()], commands.slice(tape.earliest))
        while (tape.forward()) assert.equal(game.hash, states[tape.tick])
        assert.equal(tape.tick, last)
        assert.throws(() => tape.seek(tape.earliest - 1))
      }
    }
    const first = tape.earliest
    tape.seek(first)
    tape.step(-2147483648)
    const hash = game.hash
    assert.equal(tape.latest, first + 1)
    assert.deepEqual([...tape.commands()], [-2147483648])
    assert.throws(() => tape.seek(first + 2))
    tape.seek(first)
    tape.forward()
    assert.equal(game.hash, hash)
    tape.reset()
    assert.equal(tape.latest, 0)
    assert.equal(game.hash, states[0])
    tape.dispose()
    assert.equal(tape.bytes, 0)
    assert.throws(() => tape.step(0))
    tape.dispose()
  }
})
test('a trapped replacement step does not discard the recorded future', () => {
  const game = start()
  const tape = new Timeline(game)
  for (const w of [2, 4, 8, 16, 35]) tape.step(w)
  const won = game.hash
  assert.equal(game.result, 'won')
  assert.equal(tape.step(0), false)
  tape.seek(2)
  const before = game.hash
  assert.throws(() => tape.step(-30))
  assert.equal(game.hash, before)
  assert.equal(tape.latest, 5)
  tape.seek(5)
  assert.equal(game.hash, won)
  tape.seek(1)
  game.step(5)
  assert.throws(() => tape.forward())
  tape.reset()
  assert.equal(tape.tick, 0)
  assert.throws(() => tape.step(2147483648))
  assert.throws(() => new Timeline(game, { maxHistory: 16 }))
  assert.throws(() => new Timeline(game, { capacity: 3, interval: 4 }))
  tape.step(3)
  assert.throws(() => new Timeline(game))
})

import { createTurns } from '@veyra-lang/engine/app'
test('turns reuse the same recorded inputs at boundaries, in a partial turn and at an early finish', () => {
  const game = start(),
    tape = new Timeline(game)
  const turns = createTurns(tape, { every: 6 })
  assert.equal(turns.remaining, 1)
  assert.equal(turns.turn, 0)
  assert.equal(turns.back(), 0)
  assert.equal(turns.advance(2), 1)
  assert.equal(turns.advance(-4), 6)
  assert.deepEqual([...tape.commands()], [2, -4, 0, 0, 0, 0, 0])
  const hash = game.hash
  assert.equal(turns.turn, 2)
  assert.equal(turns.back(), 1)
  assert.equal(turns.back(), 0)
  assert.equal(turns.replay(), 1)
  assert.equal(turns.replay(), 7)
  assert.equal(game.hash, hash)
  tape.seek(3)
  assert.equal(turns.back(), 1)
  tape.seek(4)
  assert.equal(turns.remaining, 3)
  assert.equal(turns.advance(35), 1)
  assert.equal(turns.advance(), 0)
  assert.equal(tape.latest, 5)
  assert.equal(turns.canReplay, false)
  assert.equal(turns.back(), 1)
  assert.equal(turns.replay(), 5)
  assert.equal(game.result, 'won')
  tape.dispose()
})
test('turns bound work per press, survive a wrapped timeline and respect partial history', () => {
  const game = start(),
    tape = new Timeline(game, { capacity: 11, interval: 2 })
  for (const args of [
    {},
    { every: 0 },
    { every: 601 },
    { every: 2, first: 3 },
    { every: 3, first: 0 },
  ])
    assert.throws(() => createTurns(tape, args))
  const turns = createTurns(tape, { every: 4, first: 4 })
  for (let n = 0; n < 22; n++) assert.equal(turns.advance(1), 4)
  const hash = game.hash
  while (turns.canBack) turns.back()
  assert.ok(tape.tick > 0)
  assert.equal(tape.tick, tape.earliest)
  while (turns.canReplay) turns.replay()
  assert.equal(game.hash, hash)
  tape.reset()
  assert.equal(turns.turn, 0)
  assert.equal(turns.remaining, 4)
  tape.dispose()
})
