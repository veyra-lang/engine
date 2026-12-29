import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '@veyra-lang/veyra'
import { protect } from '../../tools/policy.mjs'
import { displaySource } from '../../tools/style.mjs'
import assert from 'node:assert/strict'
const dir = dirname(fileURLToPath(import.meta.url))
const text = path => read(join(dir, path), 'utf8')
export function compileFlock(tests = false, optimize = true) {
  return compile(text('flock.vey'), {
    file: 'flock.vey',
    tests,
    optimize,
    simd: optimize,
    metadata: tests,
    maxBytes: 1 << 20,
  })
}
export async function buildMurmuration(out = 'docs', { inspect = false } = {}) {
  const fonts = [600, 800]
    .map(
      w =>
        `@font-face{font-family:Manrope;font-display:swap;font-weight:${w};src:url(data:font/woff2;base64,${read('node_modules/@fontsource/manrope/files/manrope-latin-' + w + '-normal.woff2').toString('base64')}) format("woff2")}`,
    )
    .join('')
  const credits = ['LICENSE', 'node_modules/@fontsource/manrope/LICENSE']
    .map(p => read(p, 'utf8'))
    .join('\n\n')
  const assembly = compileFlock()
  const array = assembly.manifest.arrays.find(a => a.name === 'instances')
  assert.equal(array?.size, 8192 * 8)
  const inputs = new Set()
  async function bundle(name, define = {}) {
    const res = await build({
      entryPoints: [join(dir, name)],
      define,
      bundle: true,
      write: false,
      platform: 'browser',
      format: 'iife',
      target: 'es2022',
      charset: 'utf8',
      minify: true,
      metafile: true,
      legalComments: 'none',
    })
    for (const f of Object.keys(res.metafile.inputs)) inputs.add(f)
    return res.outputFiles[0].text
  }
  const renderer = await bundle('worker.mjs')
  const code = await bundle('app.mjs', {
    __INSPECT__: String(inspect),
    __FLOCK__: JSON.stringify(Buffer.from(assembly.bytes).toString('base64')),
    __OFFSET__: String(array.offset),
    __RENDERER__: JSON.stringify(renderer),
  })
  const escape = s => s.replace(/<\/script/gi, '<\\/script')
  const html = protect(
    text('index.html')
      .replace('/*STYLE*/', () => fonts + text('style.css'))
      .replace('/*PROGRAM*/', () => escape(code))
      .replace('/*CREDITS*/', () => escape(credits)),
  )
  assert.ok(
    [...inputs].every(
      name => !/(?:^|\/)(?:three|node_modules|prompts\.mjs|vendor)(?:\/|$)/.test(name),
    ),
  )
  if (!inspect) assert.ok(!html.includes('flightStats'))
  const target = resolve(out, 'murmuration')
  mkdirSync(target, { recursive: true })
  write(join(target, 'index.html'), html)
  write(join(target, 'flock.vey'), text('flock.vey'))
  return { html, inputs: [...inputs], bytes: Buffer.byteLength(html), wasm: assembly.bytes.length }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--format'))
    write(join(dir, 'flock.vey'), displaySource(text('flock.vey'), 'flock.vey'))
  const info = await buildMurmuration()
  console.log('Murmuration', info.bytes, 'bytes,', info.wasm, 'bytes of Veyra WebAssembly')
}
