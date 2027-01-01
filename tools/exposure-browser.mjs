import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { resolve, join } from 'node:path'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { values } = parseArgs({
  options: { out: { type: 'string' }, 'require-webgpu': { type: 'boolean' } },
})
const { outputFiles } = await build({
  entryPoints: ['tests/exposure.browser.mjs'],
  platform: 'browser',
  format: 'iife',
  write: false,
  bundle: true,
})
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/exposure-'))
const html = join(dir, 'test.html')
writeFileSync(html, '<!doctype html><title>Lens</title>')
console.log(dir)
const reports = []
for (const type of [chromium, webkit]) {
  const b = await type.launch(
    type === chromium && process.platform === 'darwin'
      ? { channel: 'chromium', args: ['--use-angle=metal'] }
      : {},
  )
  try {
    const p = await b.newPage()
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', msg => {
      if (msg.type() === 'error') {
        console.log(msg.text().slice(0, 310))
        errors.push(msg.text().slice(0, 310))
      }
    })
    await p.route(/^https?:/, route => {
      errors.push('Unexpected request')
      return route.abort()
    })
    await p.goto(pathToFileURL(html).href)
    await p.addScriptTag({ content: outputFiles[0].text })
    for (const mode of ['auto', 'webgl2']) {
      const { pictures, ...report } = await p.evaluate(api => window.exposure(api), mode)
      console.log(type.name(), JSON.stringify(report))
      for (const [name, data] of Object.entries(pictures))
        writeFileSync(
          join(dir, type.name() + '-' + report.backend + '-' + name + '.png'),
          Buffer.from(data.split(',')[1], 'base64'),
        )
      assert.deepEqual(errors, [])
      const { lens, motion } = report
      assert.equal(lens.single, 0)
      assert.equal(lens.repeat, 0)
      assert.ok(lens.center[0] < 4 && lens.center[1] > 70)
      for (const [sharp, soft] of [lens.front, lens.back]) assert.ok(sharp > 30 && sharp > soft * 3)
      assert.ok(motion.span[1] > motion.span[0] * 3)
      assert.ok(motion.cancelled && motion.restored === 0 && motion.x === 1)
      reports.push({ browser: type.name(), version: b.version(), ...report })
      if (mode === 'auto' && type === chromium && values['require-webgpu'])
        assert.equal(report.backend, 'webgpu')
      if (report.backend === 'webgl2') break
    }
  } finally {
    await b.close()
  }
}
if (values.out) writeFileSync(values.out, JSON.stringify(reports, null, 2) + '\n')
