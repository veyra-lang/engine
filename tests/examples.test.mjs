import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyGame } from '../packages/engine/cli/index.mjs'

const folder = fileURLToPath(new URL('../examples/', import.meta.url))
const games = readdirSync(folder).filter(name => existsSync(join(folder, name, 'game.json')))

test('there is a game that uses physics3 and nav together', () => {
  assert(games.includes('hedgehog'))
  const game = JSON.parse(readFileSync(join(folder, 'hedgehog/game.json'), 'utf8'))
  assert.deepEqual(Object.keys(game.libraries).sort(), ['nav', 'physics3'])
})

for (const name of games)
  test(name + ' passes verify and repeats its recorded run', async () => {
    const report = await verifyGame(join(folder, name))
    assert.equal(report.ok, true, JSON.stringify(report))
    assert(report.rules.length >= 5)
    assert.equal(report.replays[0].outcome, 'won')
  })
