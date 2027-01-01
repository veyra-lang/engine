import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, readGame } from '@veyra-lang/engine/play'
import { decodeAsset } from '@veyra-lang/engine/assets'
import { cards } from './sprite-fixture.mjs'
import { spriteHit, drawSprite } from '../packages/engine/paint/sprite.mjs'
import { spriteFrame } from '../packages/engine/play/sprite.mjs'

test('sprite frames survive recording, arbitrary seeks and live edits without changing simulation state', () => {
  const project = cards()
  const game = new Game(project)
  try {
    for (const id of [0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 1, 1, 0]) {
      const a = game.frame().graphics[0]
      assert.equal(a.sheet.frame, id)
      a.sheet.frame = 999
      a.slice.fill(100)
      const b = game.frame().graphics[0]
      assert.deepEqual(b.slice, [1, 1, 1, 1])
      assert.equal(b.sheet.frame, id)
      game.step(0)
    }
    const replay = Game.fromReplay(game.replay())
    try {
      for (const k of [8, 5, 6, 2, 0, 13]) {
        game.seek(k)
        replay.seek(k)
        assert.deepEqual(replay.frame().graphics, game.frame().graphics)
        assert.deepEqual(replay.state, game.state)
      }
    } finally {
      replay.dispose()
    }
  } finally {
    game.dispose()
  }
})
test('sprite sheet ranges and nonlooping or manual playback clamp safely', () => {
  const v = { first: 2, count: 3, ticks: 2, mode: 'loop' }
  const sequence = mode =>
    Array.from({ length: 7 }, (_, i) => spriteFrame({ ...v, mode }, i * 2, i - 1))
  assert.deepEqual(sequence('loop'), [2, 3, 4, 2, 3, 4, 2])
  assert.deepEqual(sequence('once'), [2, 3, 4, 4, 4, 4, 4])
  assert.deepEqual(sequence('value'), [2, 2, 3, 4, 4, 4, 4])
  assert.deepEqual(sequence('pingpong'), [2, 3, 4, 3, 2, 3, 4])
  assert.equal(spriteFrame({ ...v, count: 1, mode: 'pingpong' }, 2147483647, 0), 2)
  for (const invalid of [
    { kind: 'text' },
    { sheet: null },
    { sheet: { columns: 3 } },
    { sheet: { columns: 2, count: 3 } },
    { sheet: { columns: 1, rows: 0 } },
    { sheet: { columns: 2, ticks: 0.5 } },
    { sheet: { columns: 1, mode: 'bad' } },
    { slice: [1, 1] },
    { slice: [3, 1, 2, 1] },
    { slice: [-1, 0, 0, 0] },
  ]) {
    const p = cards()
    Object.assign(p.graphics[0], invalid)
    assert.throws(() => readGame(p))
  }
})
test('nine regions use one unscaled corner, preserve the transparent hit area and shrink into tiny panels', () => {
  const p = cards(),
    game = new Game(p)
  const sheet = decodeAsset(p.assets[0])
  try {
    game.step(0)
    game.step(0)
    const s = game.frame().graphics[0]
    const jobs = []
    const drawImage = (im, ...a) => {
      assert.equal(im, sheet)
      jobs.push(a)
    }
    drawSprite({ drawImage }, sheet, s, 32, 24)
    assert.equal(jobs.length, 9)
    assert.deepEqual(jobs[0], [5, 0, 1, 1, -16, -12, 1, 1])
    assert.deepEqual(jobs[4], [6, 1, 3, 3, -15, -11, 30, 22])
    assert.equal(spriteHit({ sheet, pixels: sheet.pixels }, s, 31.5 / 32, 23.5 / 24), false)
    assert.equal(spriteHit({ sheet, pixels: sheet.pixels }, s, 30 / 32, 22 / 24), true)
    jobs.length = 0
    drawSprite({ drawImage }, sheet, s, 1, 1)
    assert.equal(jobs.length, 4)
    assert.ok(jobs.every(a => a[6] === 0.5 && a[7] === 0.5))
  } finally {
    game.dispose()
  }
})
