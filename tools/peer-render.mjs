// Optional WebGL experiment. Dependency versions live in a temporary test
// prefix, never in a runtime package, game export or viewer.
import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const flags = process.argv.slice(2)
const opt = (key, d) => (flags.includes(key) ? flags[flags.indexOf(key) + 1] : d)
const dir = resolve(opt('--reference', '.tmp/scale/reference'))
const versions = JSON.parse(readFileSync(resolve(dir, 'package.json'))).dependencies
const names = opt('--only', 'before,veyra,three,babylon,playcanvas').split(',')
const rounds = +opt('--rounds', 20)
assert.ok(rounds >= 1 && rounds <= 60 && Number.isInteger(rounds))
const shots = 12
const record = { versions, rounds, shots, tests: [] }
const code = {}
for (const name of names) {
  assert.ok(['before', 'veyra', 'three', 'babylon', 'playcanvas'].includes(name))
  const base = resolve('research/scale/peers')
  const output = await build({
    stdin: {
      resolveDir: base,
      contents:
        "import {setup} from './" +
        (name === 'before' ? 'veyra' : name) +
        ".mjs';import {run} from './run.mjs'; window.prepare=async packed=>{window.fixture=await run(setup,packed);return {verify:fixture.verify,setupMs:fixture.setupMs}}",
    },
    alias:
      name === 'before'
        ? {
            '@veyra-lang/engine/render': resolve(
              opt('--base', '.tmp/scale/base'),
              'packages/engine/render/index.mjs',
            ),
          }
        : undefined,
    nodePaths: [resolve(dir, 'node_modules')],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    minify: true,
    legalComments: 'none',
  })
  code[name] = output.outputFiles[0].text
  console.log(name, code[name].length)
}
for (const type of flags.includes('--webkit') ? [webkit] : [chromium]) {
  const browser = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  const pages = []
  try {
    for (const name of names)
      for (const packed of [false, true]) {
        const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
        await page.route('**/*', route => route.abort())
        page.on('pageerror', e => console.log(name, e.message.slice(0, 200)))
        page.on('console', m => {
          if (m.type() === 'error') console.log(name, m.text().slice(0, 210))
        })
        await page.addScriptTag({ content: code[name] })
        const check = await page.evaluate(value => window.prepare(value), packed)
        const result = {
          browser: type.name(),
          version: browser.version(),
          name,
          packed,
          ...check,
          times: [],
        }
        console.log('Ready', name, packed, check.verify)
        pages.push({ page, result })
      }
    for (let i = 0; i < rounds; i++)
      for (let j = 0; j < pages.length; j++) {
        const { page, result } = pages[(i + (i % 2 ? pages.length - j : j)) % pages.length]
        await page.bringToFront()
        const frame = await page.evaluate(n => window.fixture.measure(n), shots)
        assert.ok(frame > 0)
        result.times.push(frame)
      }
    for (const { page, result } of pages) {
      assert.deepEqual(await page.evaluate(() => window.fixture.capture()), result.verify)
      const sorted = [...result.times].sort((x, y) => x - y)
      result.median = sorted[Math.ceil(sorted.length * 0.5) - 1]
      result.p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]
      record.tests.push(result)
      console.log(result.name, result.packed, result.median, result.p95)
    }
  } finally {
    await browser.close()
  }
}
if (flags.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(record, null, 2) + '\n')
