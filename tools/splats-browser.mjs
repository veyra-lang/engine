import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/splats-'))
const file = join(dir, 'index.html')
writeFileSync(file, '<!doctype html><title>Gaussian projection and visibility</title>')
const { outputFiles } = await build({
  stdin: {
    contents: "import './tests/splats.browser.mjs';import './tests/stereo.browser.mjs'",
    resolveDir: resolve('.'),
  },
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
})
const samples = []
for (const type of [chromium, webkit]) {
  const b = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const p = await b.newPage()
    p.on('console', m => {
      if (m.type() === 'error') console.log(m.text().slice(0, 222))
    })
    await p.goto(pathToFileURL(file).href)
    await p.addScriptTag({ content: outputFiles[0].text })
    const row = await p.evaluate(() => window.checkSplats())
    row.stereo = await p.evaluate(() => window.testStereo())
    const { backend, a, b: same, c, d, wide, large, hidden } = row
    console.log(type.name(), backend, JSON.stringify(row))
    assert.equal(backend, 'webgl2')
    assert.equal(a.calls, 1)
    assert.equal(a.triangles, 4)
    assert.ok(a.center[0] > 120 && a.center[1] > 58 && a.center[1] < 69 && a.center[2] === 0)
    assert.deepEqual(a, same)
    assert.ok(c.center[1] > 120 && c.center[0] > 58 && c.center[0] < 69 && c.sorts === 2)
    assert.ok(a.x[0] > 65 && a.y[0] < 3 && d.y[1] > 65 && d.x[1] < 3)
    assert.ok(large.y[0] > wide.y[0])
    assert.deepEqual(hidden.center, [0, 0, 255])
    samples.push({ browser: type.name(), version: b.version(), ...row })
  } finally {
    await b.close()
  }
}
if (process.argv.includes('--out'))
  writeFileSync(
    process.argv[process.argv.indexOf('--out') + 1],
    JSON.stringify(samples, null, 2) + '\n',
  )
