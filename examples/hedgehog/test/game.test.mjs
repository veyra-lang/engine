import test from 'node:test'
import assert from 'node:assert/strict'
import { openGame } from '@veyra-lang/engine/cli'

test('nobody guards the flower and it withers', () => {
  const game = openGame('.')
  while (game.step(0));
  assert.equal(game.result, 'lost')
  assert.equal(game.state.caught, 0)
})

test('equal buttons give an equal game', () => {
  const a = openGame('.'),
    b = openGame('.')
  for (let i = 0; i < 900; i++) {
    a.step((i >> 4) & 31)
    b.step((i >> 4) & 31)
  }
  assert.equal(a.hash, b.hash)
  assert(a.state.floods > 1, 'pushed crates renew the search')
})
