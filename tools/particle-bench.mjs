import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { cpus } from 'node:os'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const rounds = args.includes('--rounds') ? Number(args[args.indexOf('--rounds') + 1]) : 21
assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 100)
const code = await build({
  entryPoints: ['tools/particle-bench-page.mjs'],
  platform: 'browser',
  format: 'iife',
  bundle: true,
  minify: true,
  write: false,
})
mkdirSync('.tmp', { recursive: true })
const file = join(mkdtempSync(resolve('.tmp/particle-bench-')), 'compute.html')
writeFileSync(file, '<!doctype html><title>Veyra GPU measurements</title>')
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal'] })
try {
  const p = await b.newPage()
  const errors = []
  p.on('console', msg => {
    if (msg.type() === 'error' || /validation error/i.test(msg.text()))
      errors.push(msg.text().slice(0, 225))
  })
  await p.goto(pathToFileURL(file).href)
  await p.addScriptTag({ content: code.outputFiles[0].text })
  const report = {
    cpu: cpus()[0].model,
    browser: 'chromium',
    version: b.version(),
    ...(await p.evaluate(n => window.runStudy(n), rounds)),
  }
  assert.deepEqual(errors, [])
  for (const s of report.samples)
    console.log(
      s.rows,
      Object.entries(s.results)
        .map(([id, v]) => id + ' ' + v.median.toFixed(4))
        .join(' · '),
    )
  if (args.includes('--out'))
    writeFileSync(args[args.indexOf('--out') + 1], JSON.stringify(report, null, 2) + '\n')
} finally {
  await b.close()
}
