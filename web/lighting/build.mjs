import { readFileSync as read } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { protect } from '../../tools/policy.mjs'
import { withBrand } from '../../tools/brand.mjs'
import { file } from '../site/base.mjs'

const text = path => read(path, 'utf8')
const escape = content =>
  content.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const knob = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5" fill="none" stroke="#1b1b1c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
)

export async function buildLighting() {
  const output = await build({
    entryPoints: ['web/lighting/app.mjs'],
    bundle: true,
    metafile: true,
    format: 'iife',
    platform: 'browser',
    minify: true,
    target: 'es2022',
    legalComments: 'none',
    charset: 'utf8',
    write: false,
  })
  for (const input of Object.keys(output.metafile.inputs)) {
    if (input.includes('node_modules/') && !input.includes('node_modules/fflate/'))
      throw Error('Unexpected game dependency ' + input)
  }
  const code = output.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')
  const licence = [
    'LICENSE',
    'node_modules/@fontsource/manrope/LICENSE',
    'node_modules/fflate/LICENSE',
  ]
    .map(text)
    .join('\n\n')
  const font = read(
    'node_modules/@fontsource/manrope/files/manrope-latin-600-normal.woff2',
  ).toString('base64')
  const css = text('web/lighting/style.css')
    .replace('__MANROPE__', font)
    .replaceAll('__SPLIT__', knob)
  const html = text('web/lighting/index.html')
    .replace('__SCRIPT__', () => code)
    .replace('__STYLE__', () => css)
    .replace('__LEGAL__', () => escape(licence))
  const page = protect(withBrand(html))
  file('lighting/index.html', page)
  return { bytes: Buffer.byteLength(page) }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { bytes } = await buildLighting()
  console.log('Lighting lab built offline, ' + bytes + ' bytes.')
}
