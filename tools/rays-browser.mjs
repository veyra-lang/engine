import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'
import { checkRayPackets } from '../tests/physics3-rays.browser.mjs'
const {
  values: { out },
} = parseArgs({ options: { out: { type: 'string' } } })
const { outputFiles } = await build({
  entryPoints: ['tests/physics3-rays.browser.mjs'],
  platform: 'browser',
  format: 'iife',
  bundle: true,
  write: false,
})
const reference = checkRayPackets()
const report = [{ browser: 'node', version: process.version, ...reference }]
for (const type of [chromium, webkit]) {
  const b = await type.launch(type === chromium ? { channel: 'chromium' } : {})
  try {
    const page = await b.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addScriptTag({ content: outputFiles[0].text })
    const result = await page.evaluate(() => window.checkRayPackets())
    assert.deepEqual(errors, [])
    assert.deepEqual(result, reference)
    report.push({ browser: type.name(), version: b.version(), ...result })
    console.log(
      type.name(),
      result.queries,
      'rays',
      result.hits,
      'hits',
      result.parts,
      'parts',
      result.hash,
      result.state,
    )
  } finally {
    await b.close()
  }
}
if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
