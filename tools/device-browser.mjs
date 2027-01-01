import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const bundle = await build({
  entryPoints: ['tests/renderer-device.browser.mjs'],
  write: false,
  bundle: true,
  platform: 'browser',
  format: 'iife',
})
const data = []
mkdirSync('.tmp', { recursive: true })
const pagePath = '.tmp/device-browser.html'
writeFileSync(pagePath, '<!doctype html><title>Veyra renderer verification</title>')
for (const type of [chromium, webkit]) {
  const browser = await type.launch(
    type === chromium
      ? { headless: true, channel: 'chromium', args: ['--use-angle=metal'] }
      : { headless: true },
  )
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => {
      if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 290))
    })
    await page.goto(pathToFileURL(pagePath).href)
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    const result = await page.evaluate(() => window.checkDevice())
    result.materials = await page.evaluate(() => window.checkMaterials())
    console.log(type.name(), result.materials.backend, result.materials.operations)
    console.table(result.materials.stats)
    assert.equal(result.materials.backend, result.backend)
    result.shadows = await page.evaluate(() => window.checkShadows())
    result.distant = await page.evaluate(() => window.checkDepth())
    result.lightmap = await page.evaluate(() => window.checkBaked())
    console.log(type.name(), 'baked', result.lightmap)
    assert.ok(Math.abs(result.shadows[0].shaded - result.shadows[1].shaded) < 128)
    if (result.backend === 'webgpu') {
      assert.equal(result.shadows[1].backend, 'webgpu')
      assert.ok(result.distant)
    }
    console.log(
      type.name(),
      result.backend,
      result.software,
      result.reason,
      result.shadows,
      result.distant,
    )
    console.table(result.images)
    if (process.argv.includes('--require-webgpu') && type === chromium)
      assert.equal(result.backend, 'webgpu')
    assert.deepEqual(errors, [])
    data.push({ browser: type.name(), version: browser.version(), ...result })
  } finally {
    await browser.close()
  }
}
const arg = process.argv.indexOf('--out')
if (arg > 0) writeFileSync(process.argv[arg + 1], JSON.stringify(data, null, 2) + '\n')
