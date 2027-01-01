import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileGame, loadProject, openGame } from '@veyra-lang/engine/cli'
import { Timeline } from '@veyra-lang/engine/app'
import { encodeInput } from '@veyra-lang/engine/play'
import { solution, pointer } from '../examples/dispatch/bot.mjs'

const loaded = loadProject('examples/dispatch')
const order = cell => encodeInput(loaded.project, { pointer: pointer(cell) })
const route = targets => new Map(targets.map(([at, cell]) => [at, order(cell)]))
const play = (sim, tape, orders) => {
  const tasks = new Set()
  while (sim.result === 'running' && tape.tick < 600) {
    tape.step(orders.get(tape.tick + 1) ?? 0)
    const a = sim.vm.arrays
    tasks.add(sim.state.guardA)
    tasks.add(sim.state.guardB)
    for (const id of [0, 1, 2]) assert.ok(a.nvCost[a['ec_rover.cell'][id]] > 0)
    assert.notEqual(a['ec_rover.cell'][1], a['ec_rover.cell'][2])
  }
  return tasks
}
test('a compiled, local game connects ECS, tree decisions and navigation to one recording', () => {
  assert.ok(compileGame(loaded).bytes.length < 40000)
  const game = openGame(loaded)
  const timeline = new Timeline(game, { interval: 15, maxHistory: 8 << 20 })
  const original = game.hash
  const lost = route([
    [1, 0],
    [44, 58],
    [104, 116],
    [164, 12],
  ])
  play(game, timeline, lost)
  assert.equal(game.result, 'lost')
  assert.equal(game.tick, 181)
  const last = game.hash
  timeline.seek(0)
  assert.equal(game.hash, original)
  while (timeline.forward());
  assert.equal(game.hash, last)
  timeline.seek(43)
  const tasks = play(game, timeline, route(solution))
  assert.equal(game.result, 'won')
  assert.equal(game.state.count, 3)
  assert.equal(game.tick, 283)
  assert.deepEqual([...tasks].sort(), [1, 2, 3])
  const win = game.hash
  assert.notEqual(win, last)
  timeline.reset()
  play(game, timeline, route(solution))
  assert.equal(game.hash, win)
  assert.equal(timeline.earliest, 0)
  assert.ok(timeline.bytes < 1 << 20)
  timeline.dispose()
})
