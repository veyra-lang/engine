import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { count, parse, stale } from '../tools/languages.mjs'

const root = new URL('../', import.meta.url)
const text = readFileSync(new URL('manual/languages.md', root), 'utf8')
const skip = existsSync(new URL('.git', root)) ? false : 'The count needs the Git repository.'

test('the language table is up to date', { skip }, () => {
  assert.deepEqual(stale(parse(text), count()), [], 'Refresh with node tools/languages.mjs')
})
test('a table that is out of date is found', () => {
  const written = parse(text)
  const counted = change => written.map((row, i) => (i ? row : { ...row, ...change(row) }))
  assert.equal(written.length, 6)
  assert.deepEqual(
    stale(
      written,
      counted(row => ({ script: row.script + 40 })),
    ),
    [],
  )
  assert.equal(
    stale(
      written,
      counted(row => ({ script: row.script * 1.2 })),
    ).length,
    1,
  )
  assert.equal(
    stale(
      written,
      counted(row => ({ veyra: row.veyra * 2 })),
    ).length,
    1,
  )
  assert.deepEqual(stale(written.slice(1), written), ['The parts differ.'])
})
