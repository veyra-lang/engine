import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { readFileSync } from 'node:fs'
import { applyMoves, createGuide, levels } from '../examples/mosaic/search.mjs'
import { solved, solutions, slide, pack, start } from './mosaic-fixture.mjs'
const rules = load(readFileSync('examples/mosaic/mosaic.vey', 'utf8')).exports

test('The mosaic uses 32 bits, all strips move and opposite shifts are exact inverses', () => {
  let b = solved,
    packed = rules.target(),
    seed = 11
  assert.equal(pack(b), packed)
  for (let i = 0; i < 5000; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const cmd = seed >>> 28
    const next = rules.slide(packed, cmd)
    assert.equal(rules.slide(next, cmd ^ 4), packed)
    b = slide(b, cmd)
    packed = next
    assert.equal(pack(b), packed)
  }
  for (const command of [-1, 16, 1024]) assert.equal(rules.slide(packed, command), packed)
})
test('Hints lead to the advertised shortest lengths using an independent array search and replay', () => {
  const solve = createGuide(rules)
  function within(initial, n) {
    const todo = [initial],
      dist = new Map([[pack(initial), 0]])
    for (const current of todo) {
      const d = dist.get(pack(current))
      if (d === n) break
      for (let move = 0; move < 16; move++) {
        const next = slide(current, move),
          key = pack(next)
        if (!dist.has(key)) {
          dist.set(key, d + 1)
          todo.push(next)
        }
      }
    }
    return dist
  }
  const last = within(solved, 4)
  assert.equal(levels.length, solutions.length)
  for (const [i, puzzle] of levels.entries()) {
    const begin = start(puzzle)
    let state = applyMoves(rules, puzzle)
    assert.equal(pack(begin), state)
    const path = solve(state)
    assert.equal(path.length, 2 + i)
    assert.deepEqual(solutions[i].reduce(slide, begin), solved)
    assert.equal(solutions[i].length, path.length)
    for (const [key, d] of within(begin, Math.max(0, path.length - 5))) {
      if (last.has(key)) assert.ok(d + last.get(key) >= path.length)
    }
    for (let j = 0; j < path.length; j++) {
      const p = solve(state)
      assert.equal(p.length, path.length - j)
      state = rules.slide(state, p[0])
    }
    assert.deepEqual(solve(state), [])
    assert.equal(state, rules.target())
  }
})
