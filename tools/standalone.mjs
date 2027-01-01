import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { protect } from './policy.mjs'
import { withBrand } from './brand.mjs'

export async function standalone(
  src,
  path,
  { define = {}, notice = '', alias = {}, nodePaths = [], plugins = [] } = {},
) {
  const read = name => readFileSync(name, 'utf8')
  const code = await build({
    define,
    alias,
    nodePaths,
    plugins,
    entryPoints: [src + 'app.mjs'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    minify: true,
    write: false,
    charset: 'utf8',
    target: 'es2022',
    legalComments: 'none',
  })
  const fonts = []
  for (const weight of [500, 700, 800]) {
    for (const set of ['latin', 'cyrillic']) {
      const data = readFileSync(
        'node_modules/@fontsource/manrope/files/manrope-' + set + '-' + weight + '-normal.woff2',
      ).toString('base64')
      const range = set === 'latin' ? 'U+0000-00FF,U+2000-206F,U+20AC,U+2212' : 'U+0400-052F,U+2116'
      fonts.push(
        '@font-face{font-family:Manrope;font-weight:' +
          weight +
          ';font-display:swap;src:url(data:font/woff2;base64,' +
          data +
          ') format("woff2");unicode-range:' +
          range +
          '}',
      )
    }
  }
  const license = [
    'LICENSE',
    'node_modules/@fontsource/manrope/LICENSE',
    'vendor/veyra/compiler/UNICODE-LICENSE.txt',
  ]
    .map(read)
    .join('\n\n')
  const html = protect(
    withBrand(read(src + 'index.html'))
      .replace('/*STYLE*/', () => fonts.join('\n') + read(src + 'style.css'))
      .replace('/*APP*/', () => code.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
      .replace('/*CREDITS*/', () => license + '\n' + notice),
  )
  if (path === null) return html
  path = resolve(path)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, html)
  console.log(path, Buffer.byteLength(html), 'bytes')
}
