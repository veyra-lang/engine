import { assertOptics } from '../tests/optics-results.mjs'
import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { resolve, join } from 'node:path'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
const { values } = parseArgs({ options: { out: { type: 'string' } } })
const { outputFiles } = await build({
  entryPoints: ['tests/optics.browser.mjs'],
  platform: 'browser',
  format: 'iife',
  write: false,
  bundle: true,
})
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/optics-'))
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
    await p.route(/^https?:/, route => {
      errors.push('External request')
      return route.abort()
    })
    p.on('console', msg => {
      if (msg.type() === 'error') {
        console.log(msg.text().slice(0, 310))
        errors.push(msg.text().slice(0, 310))
      }
    })
    await p.addScriptTag({ content: outputFiles[0].text })
    const { report, shots } = await p.evaluate(() => window.verifyOptics())
    for (const [name, data] of Object.entries(shots))
      writeFileSync(
        join(dir, type.name() + '-' + name + '.png'),
        Buffer.from(data.split(',')[1], 'base64'),
      )
    assertOptics(report)
    console.log(
      type.name(),
      b.version(),
      report.mirror.length,
      'mirror views, focus halos',
      report.focus.halo.map(x => x.changed),
      'motion trails',
      report.mesh.trail,
      report.vertices.trail,
      report.instances.trail,
      'pixels. Resources released.',
    )
    assert.deepEqual(errors, [])
    reports.push({ browser: type.name(), version: b.version(), ...report })
  } finally {
    await b.close()
  }
}
if (values.out) writeFileSync(values.out, JSON.stringify(reports, null, 2) + '\n')
