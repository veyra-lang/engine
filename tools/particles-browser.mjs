import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
const bundle = await build({
  entryPoints: ['tests/particles.browser.mjs'],
  platform: 'browser',
  format: 'iife',
  bundle: true,
  write: false,
})
mkdirSync('.tmp', { recursive: true })
const root = mkdtempSync(resolve('.tmp/particles-')),
  file = join(root, 'test.html')
writeFileSync(file, '<!doctype html><title>Veyra particles</title>')
console.log(root)
const reports = []
for (const t of [chromium, webkit]) {
  const browser = await t.launch(
    t === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const p = await browser.newPage()
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => {
      if (m.type() === 'error' || m.type() === 'warning') {
        console.log(t.name(), m.text().slice(0, 280))
        if (m.type() === 'error' || /validation error/i.test(m.text()))
          errors.push(m.text().slice(0, 160))
      }
    })
    await p.goto(pathToFileURL(file).href)
    await p.addScriptTag({ content: bundle.outputFiles[0].text })
    const data = await p.evaluate(() => window.particles())
    if (t === chromium && process.argv.includes('--require-webgpu'))
      assert.equal(data.backend, 'webgpu')
    console.log(t.name(), data.backend, data.drift, data.velocity, data.rows, data.large)
    console.table(data.results)
    assert.deepEqual(errors, [])
    reports.push({ browser: t.name(), version: browser.version(), ...data })
  } finally {
    await browser.close()
  }
}
const index = process.argv.indexOf('--out')
if (index > 0) writeFileSync(process.argv[index + 1], JSON.stringify(reports, null, 2) + '\n')
