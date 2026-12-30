// The manual shows programs with their output. Run them and compare.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../', import.meta.url)
for (const page of ['physics3', 'nav']) {
  const text = readFileSync(new URL('manual/' + page + '.md', root), 'utf8')
  // A program that is followed by a text block, with prose in between.
  const pairs = [...text.matchAll(/```js\n(import [^]*?)```([^`#]*)```text\n([^]*?)```/g)]
  test('the programs in ' + page + '.md print what the page says', () => {
    assert.ok(pairs.length > 0)
    for (const [, code, , expected] of pairs) {
      const run = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
        cwd: root,
        encoding: 'utf8',
      })
      assert.equal(run.stderr, '')
      assert.equal(run.stdout, expected)
    }
  })
}
