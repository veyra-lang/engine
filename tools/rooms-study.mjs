// Fixed work per sample: a server frame (all peers, all rooms) at 60 Hz.
// Includes service input validation, packing, simulation and state checks,
// excluding browser presentation and transport. All exported tapes are
// verified after the timer. Do not infer Internet capacity from this test.
import { performance } from 'node:perf_hooks'
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { strict as assert } from 'node:assert'
import { prepareGame, createArena } from '@veyra-lang/engine/rooms'
import { verifyMatch } from '@veyra-lang/engine/rollback'
import { practiceInput } from '../web/studio/rollback/lab.mjs'

const source = readFileSync('web/studio/rollback/lantern.vey', 'utf8')
const players = 4,
  frames = 1200,
  hz = 60
const start = performance.now()
const game = prepareGame(source, { players, hz, frames, inputMask: 3, prediction: 36 })
const compile = performance.now() - start
function measure(n, proof = true) {
  const server = createArena(game, { maxRooms: n, maxWaiting: n * players })
  const before = performance.now()
  for (let i = 0; i < n * players; i++) assert.ok(server.join(i))
  const assigned = server.pair()
  const setup = performance.now() - before
  assert.equal(assigned.length, n * players)
  const inputs = assigned.map(({ peer, welcome: w }) => ({
    peer,
    seat: w.seat,
    data: { room: w.room, tick: 0, buttons: 0 },
  }))
  const times = []
  let events
  for (let tick = 1; tick <= frames; tick++) {
    const then = performance.now()
    for (const e of inputs) {
      e.data.tick = tick
      e.data.buttons = practiceInput(e.seat, tick + (e.data.room - 1) * 13)
      server.submit(e.peer, e.data)
    }
    events = server.advance()
    times.push(performance.now() - then)
    assert.equal(events.length, n)
    if (events.some(e => e.error)) throw Error('A room failed')
  }
  const { accepted, missing, finished } = server.stats
  assert.equal(accepted, n * players * frames)
  assert.equal(missing, 0)
  assert.equal(finished, n)
  server.dispose()
  if (!proof) return
  const checks = events.map(event => {
    const replay = verifyMatch(source, event.recording)
    assert.equal(replay.hash, event.final.hash)
    assert.equal(replay.tick, frames)
    assert.deepEqual(replay.fields, event.final.fields)
    return replay.hash
  })
  const sorted = times.toSorted((a, b) => a - b)
  return {
    rooms: n,
    players: n * players,
    setup,
    accepted,
    checks,
    median: sorted[599],
    p95: sorted[1139],
    p99: sorted[1187],
    max: sorted.at(-1),
    over: times.filter(t => t > 1000 / hz).length,
    times: times.map(t => Number(t.toFixed(6))),
  }
}
measure(8, false)
const result = {
  cpu: cpus()[0].model,
  node: process.version,
  hz,
  frames,
  players,
  compile,
  samples: [1, 16, 64, 128].map(n => measure(n)),
}
console.table(result.samples.map(({ times, checks, ...s }) => s))
const out = process.argv.indexOf('--out')
if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify(result, null, 2) + '\n')
