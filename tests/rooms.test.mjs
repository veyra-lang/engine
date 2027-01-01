import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { prepareGame, createArena, connectMatch } from '@veyra-lang/engine/rooms'
import { verifyMatch } from '@veyra-lang/engine/rollback'
import { practiceInput } from '../web/studio/rollback/lab.mjs'
const rules = readFileSync('web/studio/rollback/lantern.vey', 'utf8')
const okCode = code => e => e.code === code
const game = prepareGame(rules, { inputMask: 3, frames: 60, prediction: 5 })
const join = (arena, a, b) => {
  arena.join(a)
  arena.join(b)
  return arena.pair().map(e => e.welcome)
}
test('Seat assignment is FIFO within a pool, with bounded rooms and no membership by client input', () => {
  const arena = createArena(game, { maxRooms: 1, maxWaiting: 4, firstRoom: 704 })
  assert.equal(arena.join(0, 'ice'), true)
  assert.equal(arena.join(0, 'stone'), false)
  assert.equal(arena.join(1, 'stone'), true)
  assert.equal(arena.join(2, 'ice'), true)
  assert.equal(arena.join(3, 'stone'), true)
  assert.equal(arena.join(4, 'stone'), false)
  const first = arena.pair()
  assert.deepEqual(
    first.map(m => m.peer),
    [0, 2],
  )
  assert.equal(first[0].welcome.room, 704)
  assert.deepEqual(arena.pair(), [])
  const command = { room: 704, tick: 1, buttons: 3 }
  assert.equal(arena.submit(3, command), 'seat')
  assert.equal(arena.submit(2, { ...command, seat: 0 }), 'format')
  assert.equal(arena.submit(2, { ...command, score: 9999 }), 'format')
  assert.equal(arena.submit(2, { ...command, tick: 6 }), 'ahead')
  assert.equal(arena.submit(2, { ...command, room: 1 }), 'room')
  for (const buttons of ['2', NaN, -1, 4, 130, 256, Infinity])
    assert.equal(arena.submit(2, { ...command, buttons }), 'range')
  assert.equal(arena.submit(2, command), 'accepted')
  assert.equal(arena.submit(2, command), 'duplicate')
  assert.equal(arena.submit(2, { ...command, buttons: 1 }), 'conflict')
  const firstTick = arena.advance()[0]
  assert.equal(firstTick.frame.word, 3 << 8)
  assert.equal(firstTick.frame.missing, 1)
  assert.equal(arena.submit(2, command), 'late')
  assert.equal(arena.leave(0), true)
  assert.equal(arena.leave(0), false)
  assert.equal(arena.leave(2), true)
  const next = arena.pair()
  assert.deepEqual(
    next.map(m => m.peer),
    [1, 3],
  )
  assert.equal(next[0].welcome.room, 705)
  assert.equal(arena.stats.abandoned, 1)
  assert.equal(arena.stats.waiting, 0)
  arena.dispose()
  assert.throws(() => arena.advance(), okCode('closed'))
})
test('A departing connection clears only its own future input and keeps its seat empty', () => {
  const arena = createArena(game)
  const [a] = join(arena, 'A', 'B')
  for (const k of ['A', 'B']) arena.submit(k, { room: a.room, tick: 2, buttons: 3 })
  arena.leave('A')
  arena.join('A')
  assert.equal(arena.pair().length, 0)
  assert.equal(arena.submit('A', { room: a.room, tick: 2, buttons: 3 }), 'seat')
  arena.advance()
  const [event] = arena.advance()
  assert.equal(event.frame.word, 3 << 8)
  assert.deepEqual(event.peers, ['B'])
  assert.equal(arena.recording(a.room).tick, 2)
  const copy = arena.snapshot(a.room)
  copy.fields['moth.angle'][0] = 12345
  assert.notEqual(arena.snapshot(a.room).fields['moth.angle'][0], 12345)
  arena.dispose()
})
for (const players of [2, 4])
  test(
    players +
      ' real player seats converge after predictions, losses, delays and duplicates for a full 1200-step game',
    () => {
      const match = prepareGame(rules, { players, prediction: 18, frames: 1200, inputMask: 3 })
      const room = createArena(match)
      for (let s = 0; s < players; s++) room.join('p' + s)
      const clients = room
        .pair()
        .map(({ peer, welcome }) => ({ peer, client: connectMatch(match, welcome), frames: [] }))
      let ending
      function receive(p) {
        const m = p.frames.shift()
        p.client.receive(m)
        assert.equal(p.client.snapshot().confirmedHash, m.hash)
        if (m.tick % 41 === 0) assert.equal(p.client.receive(m), 'duplicate')
      }
      for (let tick = 1; tick <= 1200; tick++) {
        for (const p of clients) {
          const { peer, client: c } = p
          while (c.tick < Math.min(1200, tick + 4 + c.seat)) {
            const cmd = c.predict(practiceInput(c.seat, c.tick + 1))
            if (!cmd) break
            if ((cmd.tick + 3 * c.seat) % 11 === 0) continue
            assert.equal(room.submit(peer, cmd), 'accepted')
          }
        }
        const [event] = room.advance()
        assert.ok(!event.error)
        for (const p of clients) {
          p.frames.push(event.frame)
          if (tick % (p.client.seat + 3) === 0) while (p.frames.length) receive(p)
        }
        ending = event
      }
      const verified = verifyMatch(rules, ending.recording)
      assert.deepEqual(verified.fields, ending.final.fields)
      assert.equal(verified.hash, ending.final.hash)
      assert.equal(room.stats.active, 0)
      assert.equal(room.stats.assigned, 0)
      for (const p of clients) {
        while (p.frames.length) receive(p)
        const c = p.client
        assert.equal(c.status, 'finished')
        assert.equal(c.snapshot().hash, verified.hash)
        assert.deepEqual(c.recording(), ending.recording)
        assert.ok(c.stats.corrections > 4 && c.stats.missing >= 100 && c.stats.pending === 0)
        assert.equal(c.predict(1), null)
        c.dispose()
        assert.throws(() => c.snapshot(), okCode('closed'))
      }
    },
  )
test('Signed fourth byte, room identity, recording and fail-closed divergence', () => {
  const prepared = prepareGame(rules, { players: 4, frames: 8, prediction: 3 })
  const arena = createArena(prepared)
  for (let i = 0; i < 4; i++) arena.join(i)
  const rows = arena.pair()
  const msg = rows[3].welcome
  assert.throws(() => connectMatch(prepared, { ...msg, game: 100 }), okCode('game'))
  const replica = connectMatch(prepared, msg)
  for (let k = 1; k <= 3; k++) arena.submit(3, replica.predict(255))
  assert.equal(replica.status, 'waiting')
  assert.equal(replica.recording().tick, 0)
  assert.equal(replica.predict(1), null)
  const frame = arena.advance()[0].frame
  assert.equal(frame.word, -16777216)
  assert.throws(() => replica.receive({ ...frame, room: 88 }), okCode('room'))
  assert.throws(() => replica.receive({ ...frame, tick: 2 }), okCode('lead'))
  assert.throws(() => replica.receive({ ...frame, missing: 15 }), okCode('packet'))
  assert.equal(replica.receive(frame), 'accepted')
  assert.throws(() => replica.receive({ ...frame, word: 0 }), okCode('conflict'))
  assert.equal(replica.confirmed, 1)
  const second = arena.advance()[0].frame
  assert.throws(() => replica.receive({ ...second, hash: 0 }), okCode('desync'))
  assert.equal(replica.status, 'fault')
  assert.throws(() => replica.predict(3), okCode('desync'))
})
test('A failed program in one room leaves the other one playable', () => {
  const bad = prepareGame(
    'state ran = 0\nfn start(n: int) { ran = n }\nfn advance(a: int, b: int, c: int, d: int){ ran = 100 / (1 - a) }',
    { frames: 2 },
  )
  const arena = createArena(bad)
  join(arena, 1, 2)
  join(arena, 3, 4)
  arena.submit(1, { room: 1, tick: 1, buttons: 1 })
  const first = arena.advance()
  assert.equal(first[0].error.code, 'simulation')
  assert.equal(first[1].frame.tick, 1)
  assert.ok(arena.advance()[0].final)
  assert.equal(arena.stats.faults, 1)
  assert.equal(arena.stats.finished, 1)
})
