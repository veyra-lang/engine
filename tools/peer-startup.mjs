// Optional file startup experiment. The labels, licence notices and
// renderer adapters vary. The Wasm rules, UI, fonts and input do not.
import { parseArgs } from 'node:util'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { chromium, webkit } from 'playwright-core'
import { mosaic, puzzle } from './mosaic.mjs'
import { openMosaic, playMosaic, checkFrame } from './lib/mosaic-play.mjs'
import { start } from '../tests/mosaic-fixture.mjs'
import { levels } from '../examples/mosaic/search.mjs'

const { values } = parseArgs({
  options: {
    rounds: { type: 'string', default: '21' },
    reference: { type: 'string', default: '.tmp/scale/reference' },
    base: { type: 'string', default: '.tmp/scale/base' },
    out: { type: 'string' },
  },
})
const rounds = Number(values.rounds)
assert.ok(Number.isSafeInteger(rounds) && rounds > 0 && rounds <= 100)
const factor = ['before', 'veyra', 'three', 'playcanvas', 'babylon']
const report = {
  cpu: cpus()[0].model,
  platform: [process.platform, process.arch],
  runtime: process.version,
  versions: JSON.parse(readFileSync(resolve(values.reference, 'package.json'))).dependencies,
  rounds,
  unit: 'ms from file navigation to first synchronized draw and input',
  wasm: puzzle.length,
  samples: [],
}
mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/offline-test-'))
console.log(folder)
const file = name => join(folder, name + '.html')
for (const name of factor) {
  const page = await mosaic(null, name, values.reference, values.base)
  writeFileSync(file(name), page)
  report.samples.push({
    name,
    bytes: Buffer.byteLength(page),
    gzip: gzipSync(page, { level: 9 }).length,
    measurements: [],
  })
}
const summary = times => {
  const sorted = times.toSorted((a, b) => a - b)
  return {
    median: sorted[Math.ceil(times.length * 0.5) - 1],
    p95: sorted[Math.ceil(times.length * 0.95) - 1],
    times,
  }
}
for (const type of [chromium, webkit]) {
  const b = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const series = report.samples.map(s => {
      const row = { browser: type.name(), version: b.version(), ready: [], graphics: [] }
      s.measurements.push(row)
      return row
    })
    for (let i = -1; i < rounds; i++)
      for (let j = 0; j < factor.length; j++) {
        const index = (i + 1 + (i % 2 ? factor.length - j : j)) % factor.length
        const name = factor[index]
        const { page, data, close } = await openMosaic(type.name(), b, file(name))
        const row = series[index]
        try {
          if (i < 0) {
            row.first = data.ready
            row.test = await playMosaic(page)
            assert.equal(row.test.actions, 35)
            assert.equal(row.test.frames, 42)
            console.log(type.name(), name, 'passed', row.test)
          } else {
            row.ready.push(data.ready)
            row.graphics.push(data.graphics)
            await checkFrame(page, start(levels[0]))
          }
        } finally {
          await close()
        }
      }
    for (const [i, s] of series.entries()) {
      s.ready = summary(s.ready)
      s.graphics = summary(s.graphics)
      console.log(s.browser, factor[i], report.samples[i].bytes, s.ready.median, s.ready.p95)
    }
  } finally {
    await b.close()
  }
}
if (values.out) writeFileSync(values.out, JSON.stringify(report, null, 2) + '\n')
