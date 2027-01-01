import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { study } from '../research/scale/collision-cases.mjs'
const {
  values: { base, out },
} = parseArgs({
  options: {
    base: { type: 'string', default: '.tmp/scale/base' },
    out: { type: 'string', default: '.tmp/sweeps.json' },
  },
})
const original = await import(pathToFileURL(resolve(base, 'packages/engine/physics3/index.mjs')))
const baseline = study(31415, 4000, original),
  current = study()
assert.equal(baseline.cases, current.cases)
for (const v of current.oriented) assert.ok(Object.values(v.failures).every(n => n === 0))
for (const v of current.straight) assert.equal(v.crossed + v.missed, 0)
for (const v of current.paths) assert.ok(v.peak < 4.876 && v.first !== null)
for (const data of [baseline, current]) {
  console.log(data.straight)
  console.log(data.oriented.map(v => [v.shape, v.failures]))
}
writeFileSync(out, JSON.stringify({ baseline, current }, null, 2) + '\n')
