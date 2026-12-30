import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from '../tools/game-lab/lab.mjs'
import { hand, players } from '../tools/game-lab/players.mjs'
import { correlation, digest, judge, quietest } from '../tools/game-lab/measure.mjs'
import { page } from '../tools/game-lab/page.mjs'

test('a seeded hand repeats itself and a newcomer reacts later than an expert', () => {
  const script = name => {
    const h = hand(name, 91, 120)
    return Array.from({ length: 900 }, (_, i) => [h.see(i), h.ready(i), h.drift, h.slip()])
  }
  for (const name of Object.keys(players)) assert.deepEqual(script(name), script(name))
  assert.ok(script('newcomer').at(-1)[0] < script('expert').at(-1)[0])
  assert.throws(() => hand('wizard', 1, 120), /Unknown player/)
})
const ride = (falls, events, extra = {}) => ({
  won: true,
  seconds: 20,
  falls: falls.map(at => ({ at, t: at / 8, why: 1 })),
  events: events.map(t => [t, 'coin']),
  presses: 40,
  moves: 4,
  rank: 1,
  ...extra,
})
test('the judge finds a wall, a trap, silence and an unfair level', () => {
  const lively = Array.from({ length: 24 }, (_, i) => i * 0.8)
  assert.ok(Math.abs(quietest(ride([], [2, 5, 18])).longest - 13) < 1e-9)
  const good = () => digest([ride([], lively), ride([], lively)])
  const levels = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    name: 'Course ' + (i + 1),
    players: {
      expert: good(),
      regular: good(),
      newcomer: digest([ride(Array(Math.floor(i / 3)).fill(i * 7), lively)]),
    },
  }))
  assert.deepEqual(judge({ levels }).issues, [])
  levels[4].players.newcomer = digest([ride(Array(9).fill(40), lively)])
  levels[7].players.expert = digest([ride([], lively, { won: false }), ride([], lively)])
  levels[9].players.regular = digest([ride([], [1, 19])])
  const { issues } = judge({ levels })
  const has = (level, rule) => issues.some(i => i.level === level && i.rule === rule)
  assert.ok(has(5, 'spike') && has(5, 'trap') && has(8, 'unfair') && has(10, 'dull'))
  assert.equal(correlation([1, 2, 3], [4, 5, 9]), 1)
})
test('Mimo carries every newcomer to the end of the first island chain', async () => {
  const report = await run('mimo', { rides: 4, jobs: 2, levels: [1, 5, 10, 20, 33, 47, 50] })
  for (const { id, players: p } of report.levels) {
    assert.equal(p.expert.won, 1, 'expert on ' + id)
    assert.equal(p.regular.won, 1, 'regular on ' + id)
    if (id <= 20) assert.equal(p.newcomer.won, 1, 'newcomer on ' + id)
  }
  assert.match(page(report), /Falls on each level/)
})
test('Kite Post lets a regular deliver every tested bag', async () => {
  const report = await run('kitepost', { rides: 4, jobs: 2, levels: [1, 21, 29, 41, 45, 50] })
  for (const { id, players: p } of report.levels) {
    assert.equal(p.expert.won, 1, 'expert on ' + id)
    assert.equal(p.regular.won, 1, 'regular on ' + id)
  }
})
