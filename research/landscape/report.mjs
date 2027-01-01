import { gunzipSync } from 'node:zlib'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { liveProgram } from './live-program.mjs'
import { withBrand } from '../../tools/brand.mjs'
import { protect } from '../../tools/policy.mjs'
import { gallery } from './gallery.mjs'
import { catalog, csv } from './catalog.mjs'
import { measurements as collect } from '../scale/summary.mjs'

const path = name => fileURLToPath(new URL(name, import.meta.url))
const read = name => readFileSync(path(name), 'utf8')
const destination = resolve(process.argv[2] ?? '.tmp')
mkdirSync(destination, { recursive: true })
const data = catalog()
const measurements = collect()
const apps = [
  ['studio/play', 'Veyra-Studio'],
  ['island/index', 'Cala-Luma'],
  ['murmuration/index', 'Veyra-Flight'],
]
const editors = { start: 'start', studio: 'index', games: 'play', rollback: 'rollback' }
const localStudio = resolve(destination, 'Veyra-Editors')
const portable = name =>
  gunzipSync(readFileSync(path('../../packages/studio/gen/' + name + '.html.gz'))).toString('utf8')
const files = [
  'Veyra-Dispatch',
  'Veyra-Lab',
  'Veyra-Beacon',
  'Veyra-Maker',
  'Veyra-Menu',
  'Veyra-Match',
  'Veyra-Pair',
  'Veyra-Garden',
  'Veyra-Mosaic',
].filter(name => existsSync(resolve(destination, name + '.html')))
for (const [from, to] of apps) {
  const file = path('../../docs/' + from + '.html')
  if (existsSync(file)) {
    const output = resolve(destination, to + '.html')
    if (to === 'Veyra-Studio') {
      // Relocate the portable entry only. Keep the normal web build intact.
      mkdirSync(localStudio, { recursive: true })
      for (const [name, entry] of Object.entries(editors))
        writeFileSync(resolve(localStudio, entry + '.html'), portable(name))
      const prefix = 'Veyra-Editors/'
      const markup = portable('games')
        .replace(
          /<meta http-equiv="Content-Security-Policy" content="[^"]*"><meta name="referrer" content="no-referrer">/,
          '',
        )
        .replace('href="start.html"', () => 'href="' + prefix + 'start.html"')
        .replace('index.html#orchard', () => prefix + 'index.html#orchard')
      writeFileSync(output, protect(markup))
    } else copyFileSync(file, output)
    files.push(to)
  }
}
const payload = {
  ...data,
  measurements,
  mobile: existsSync(resolve(destination, 'Veyra-Mobile.zip')),
  screens: Object.fromEntries(
    ['ios-original', 'ios-phone', 'ios-tablet', 'ios-small', 'android-upright', 'android-wide'].map(
      k => [k, readFileSync(path('../scale/screens/' + k + '.png')).toString('base64')],
    ),
  ),
  native: existsSync(resolve(destination, 'Veyra-Native.zip')),
  vulkanZip: existsSync(resolve(destination, 'Veyra-Vulkan.zip')),
  captures: Object.fromEntries(
    measurements.vulkan.scenes.flatMap(s =>
      ['start-cpu', 'start-gpu', 'end-cpu', 'end-gpu'].map(shot => {
        const k = s.id + '-' + shot
        return [k, readFileSync(path('../scale/vulkan/' + k + '.png')).toString('base64')]
      }),
    ),
  ),
  gallery: gallery
    .filter(e => existsSync(resolve(destination, e.target.split('#')[0])))
    .map(e => ({ ...e, image: readFileSync(path('preview/' + e.id + '.jpg')).toString('base64') })),
  files,
  repo: relative(destination, path('../../')).replaceAll('\\', '/') || '.',
}
const fonts = []
for (const weight of [500, 700, 800])
  for (const set of ['latin', 'cyrillic']) {
    const raw = readFileSync(
      path(
        '../../node_modules/@fontsource/manrope/files/manrope-' +
          set +
          '-' +
          weight +
          '-normal.woff2',
      ),
    ).toString('base64')
    const range =
      set === 'latin' ? 'U+0000-00FF,U+2000-206F,U+2212,U+2190-21FF' : 'U+0400-052F,U+2116'
    fonts.push(
      '@font-face{font-family:Manrope;font-weight:' +
        weight +
        ';font-display:swap;src:url(data:font/woff2;base64,' +
        raw +
        ') format("woff2");unicode-range:' +
        range +
        '}',
    )
  }
const source = await build({
  entryPoints: [path('report-ui.mjs')],
  platform: 'browser',
  write: false,
  bundle: true,
  minify: true,
  charset: 'utf8',
  format: 'iife',
})
const image = readFileSync(path('../scale/bay.jpg')).toString('base64')
const bench = await liveProgram()
const html = protect(
  withBrand(read('report.html'))
    .replace('/*STYLE*/', () => fonts.join('\n') + read('report.css'))
    .replace('/*DATA*/', () => JSON.stringify(payload).replaceAll('<', '\\u003c'))
    .replace('/*PROGRAM*/', () => source.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
    .replace('/*BENCH*/', () => bench.replace(/<\/script/gi, '<\\/script'))
    .replace('/*PHOTO*/', () => image)
    .replace(
      '/*NOTICE*/',
      () => read('../../LICENSE') + '\n' + read('../../node_modules/@fontsource/manrope/LICENSE'),
    ),
)
writeFileSync(resolve(destination, 'Veyra-Engine.html'), html)
writeFileSync(resolve(destination, 'engines.csv'), csv(data))
writeFileSync(resolve(destination, 'sources.csv'), csv(data, true))
console.log(
  'Engine survey',
  data.items.length,
  data.metrics.length,
  Buffer.byteLength(html),
  'bytes',
)
