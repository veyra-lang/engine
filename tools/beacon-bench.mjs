import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const opt = (name, d) => (args.includes(name) ? args[args.indexOf(name) + 1] : d)
const rounds = +opt('--rounds', 21)
const names = opt('--views', 'bay,tower,boat,map').split(',')
const sizes = opt('--cells', '').split(',').filter(Boolean).map(Number)
assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 60)
assert.ok(sizes.length <= 5 && sizes.every(s => s > 0 && s < 1e4))
const type = args.includes('--webkit') ? webkit : chromium
const backend = opt('--api', type === webkit ? 'webgl2' : 'webgpu')
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/harbour-'))
const file = resolve(dir, 'test.html')
writeFileSync(file, '<!doctype html><title>Harbour</title>')
const bundle = await build({
  entryPoints: ['research/scale/harbour.browser.mjs'],
  write: false,
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  minify: true,
})
const b = await type.launch(
  type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
)
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 840 }, deviceScaleFactor: 1 })
  const errors = []
  p.on('pageerror', err => errors.push(err.message))
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  await p.goto(pathToFileURL(file).href)
  await p.addScriptTag({ content: bundle.outputFiles[0].text })
  const result = await p.evaluate(options => window.harbour(options), {
    rounds,
    backend,
    names,
    sizes,
  })
  assert.deepEqual(errors, [])
  assert.equal(result.tests.length, names.length * (2 + sizes.length))
  assert.equal(result.backend, backend)
  for (const { name, mode, calls, triangles, shared, diff, cpu, gpu, sync } of result.tests)
    console.log(
      name,
      mode,
      calls,
      triangles,
      diff.changed,
      diff.peak,
      ...[cpu, gpu, sync].map(t => t?.median.toFixed(3) ?? 'n/a'),
    )
  const data = { browser: type.name(), version: b.version(), ...result }
  writeFileSync(opt('--out', resolve(dir, 'harbour.json')), JSON.stringify(data, null, 2) + '\n')
} finally {
  await b.close()
}
