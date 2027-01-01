import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const bundle = await build({
  entryPoints: ['tests/batch.browser.mjs'],
  write: false,
  bundle: true,
  platform: 'browser',
  format: 'iife',
})
const data = []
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
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    for (const throttle of type === chromium ? [1, 4] : [1]) {
      if (throttle > 1) {
        const dev = await page.context().newCDPSession(page)
        await dev.send('Emulation.setCPUThrottlingRate', { rate: throttle })
      }
      const result = await page.evaluate(() => window.testBatch(64, 21))
      const q = (i, key, p) =>
        result.frames.map(pair => pair[i][key]).sort((a, b) => a - b)[
          Math.ceil(result.frames.length * p) - 1
        ]
      const summary = [0, 1].map(i => ({
        cpu: q(i, 'cpu', 0.5),
        sync: q(i, 'sync', 0.5),
        p95: q(i, 'sync', 0.95),
      }))
      assert.equal(result.from.before, 4096)
      assert.equal(result.from.after, 8)
      assert.equal(result.from.delta, 0)
      assert.equal(result.from.triangles, 4096 * 12)
      assert.ok(result.from.covered > 65000)
      console.log(type.name(), throttle, result.from, summary)
      data.push({ browser: type.name(), version: browser.version(), throttle, summary, ...result })
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
const arg = process.argv.indexOf('--out')
if (arg > 0) writeFileSync(process.argv[arg + 1], JSON.stringify(data, null, 2) + '\n')
