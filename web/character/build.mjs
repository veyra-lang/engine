import { build } from 'esbuild'
import { createCompiler } from '@veyra-lang/veyra/compiler'
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const folder = dirname(fileURLToPath(import.meta.url))
const wasm = fileURLToPath(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))
const data = path => read(path).toString('base64')
const text = path => read(path, 'utf8')
const escape = s => s.replace(/<\/script/gi, '<\\/script')
export async function buildCharacter(out = 'docs', { root = process.cwd(), inspect = false } = {}) {
  const { protect } = await import(pathToFileURL(resolve(root, 'tools/policy.mjs')).href)
  const air = createCompiler(read(wasm)).compile(text(join(folder, 'air.vey')), { metadata: false })
  const result = await build({
    entryPoints: [join(folder, 'app.mjs')],
    format: 'iife',
    platform: 'browser',
    bundle: true,
    write: false,
    minify: true,
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'none',
    metafile: true,
    define: {
      __KITE_INSPECT__: String(inspect),
      __KITE_COMPILER__: JSON.stringify(data(wasm)),
      __KITE_AIR__: JSON.stringify(Buffer.from(air.bytes).toString('base64')),
    },
  })
  const faces = []
  for (const weight of [600, 800]) {
    const file = resolve(
      root,
      'node_modules/@fontsource/manrope/files/manrope-latin-' + weight + '-normal.woff2',
    )
    faces.push(
      '@font-face{font-family:Manrope;font-display:swap;font-weight:' +
        weight +
        ';src:url(data:font/woff2;base64,' +
        data(file) +
        ') format("woff2")}',
    )
  }
  const notices = [
    'LICENSE',
    'node_modules/@fontsource/manrope/LICENSE',
    'node_modules/fflate/LICENSE',
    'vendor/veyra/compiler/UNICODE-LICENSE.txt',
  ]
    .map(f => text(resolve(root, f)))
    .join('\n\n')
  const html = protect(
    text(join(folder, 'index.html'))
      .replace('/*STYLE*/', () => faces.join('\n') + text(join(folder, 'style.css')))
      .replace('/*CREDITS*/', () => escape(notices))
      .replace('/*APP*/', () => escape(result.outputFiles[0].text)),
  )
  const output = join(out, 'character')
  mkdirSync(output, { recursive: true })
  write(join(output, 'index.html'), html)
  return { bytes: Buffer.byteLength(html), html, inputs: Object.keys(result.metafile.inputs) }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { bytes } = await buildCharacter()
  console.log('Kite Post · ' + bytes + ' bytes')
}
