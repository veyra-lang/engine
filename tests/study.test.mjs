import test from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync as read } from 'node:fs'
import { recipes as tasks } from '../web/compare/catalog.mjs'
import { recipes } from '../web/island/recipes.mjs'
import { checkStudy } from '../tools/physics-study.mjs'

test('Each chart uses a measured sample in both targets', () => {
  const { rows } = checkStudy()
  assert.deepEqual(
    rows.map(v => v.id + '-' + v.mode),
    Object.keys(tasks).flatMap(name => ['web', 'native'].map(target => name + '-' + target)),
  )
})
test('Changed samples, missing rounds and incorrect median values stop the site build', () => {
  for (const change of [
    s => (s.raw[0] += 10),
    s => s.elapsedNs.pop(),
    s => (s.median *= 2),
    s => (s.elapsedNs[1] = 0),
  ]) {
    const { data } = checkStudy()
    change(data.rows[0].web.results.Veyra)
    assert.throws(() => checkStudy(data))
  }
})
test('The README canal is the runnable recipe', () => {
  const sample = recipes.find(v => v.id === 'canal').source
  assert.ok(read('README.md', 'utf8').includes('\n' + sample + '\n'))
})
