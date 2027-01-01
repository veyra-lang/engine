import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const args = process.argv.slice(2)
const rounds = args.includes('--rounds') ? +args[args.indexOf('--rounds') + 1] : 0
assert.ok(Number.isInteger(rounds) && rounds >= 0 && rounds <= 100)
mkdirSync('.tmp', { recursive: true })
const file = join(mkdtempSync(resolve('.tmp/wall-')), 'test.html')
writeFileSync(file, '<!doctype html><title>Veyra · Occlusion</title>')
const { outputFiles } = await build({
  entryPoints: ['tests/occlusion.browser.mjs'],
  write: false,
  bundle: true,
  platform: 'browser',
  format: 'iife',
})
const data = []
for (const type of [chromium, webkit]) {
  const b = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const p = await b.newPage()
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 160))
    })
    await p.goto(pathToFileURL(file).href)
    await p.addScriptTag({ content: outputFiles[0].text })
    const backend = type === chromium && args.includes('--require-webgpu') ? 'webgpu' : 'auto'
    const result = await p.evaluate(([a, n]) => window.occlusion(a, n), [backend, rounds])
    assert.deepEqual(errors, [])
    console.log(
      type.name(),
      result.backend,
      result.images.map(r => r.to),
    )
    for (const v of result.tests)
      console.log(
        v.label,
        v.calls,
        v.stats.map(s => [s.median, s.p95]),
      )
    data.push({ browser: type.name(), version: b.version(), ...result })
  } finally {
    await b.close()
  }
}
if (args.includes('--out'))
  writeFileSync(args[args.indexOf('--out') + 1], JSON.stringify(data, null, 2) + '\n')
