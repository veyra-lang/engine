import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write, readdirSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { compileWheel } from './compile.mjs'
import { packFiles } from './pack.mjs'
import { machine } from './runtime.mjs'
import { directory } from '../../tools/directory.mjs'
import { delivery } from '../../tools/wheel-routes.mjs'
import { routeAtlas } from './atlas.mjs'
import { VERSION } from './version.mjs'

const folder = dirname(fileURLToPath(import.meta.url))
const text = path => read(path, 'utf8')
const escape = code => code.replace(/<\/script/gi, '<\\/script')
// The browser checks look at more of the module than the game does.
const scripts = () =>
  readdirSync(folder)
    .filter(name => name.endsWith('.mjs'))
    .map(name => text(join(folder, name)))
    .concat(text(fileURLToPath(new URL('../../tools/wheel-routes.mjs', import.meta.url))))
    .join('\n')
export async function buildWheel(out = 'docs', { root = process.cwd(), inspect = false } = {}) {
  const { protect } = await import(pathToFileURL(resolve(root, 'tools/policy.mjs')).href)
  const bytes = directory(compileWheel(), inspect ? {} : { scripts: scripts() })
  const vm = machine(bytes)
  const plans = Array.from({ length: 50 }, (_, k) => k + 1).map(id => {
    const route = delivery(vm, id)
    if (!route.won || vm.e.awards() !== 7) throw Error('Replay failed on course ' + id)
    return route.actions
  })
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
    plugins: [packFiles({ 'program.bin': deflateSync(bytes, { level: 9 }) })],
    define: {
      __WHEEL_INSPECT__: String(inspect),
      __WHEEL_LINES__: JSON.stringify(plans),
      __COURSE_MAPS__: JSON.stringify(routeAtlas(vm)),
    },
  })
  const faces = [600, 800].map(weight => {
    const path = resolve(
      root,
      'node_modules/@fontsource/manrope/files/manrope-latin-' + weight + '-normal.woff2',
    )
    const data = read(path).toString('base64')
    return (
      '@font-face{font-family:Manrope;font-display:swap;font-weight:' +
      weight +
      ';src:url(data:font/woff2;base64,' +
      data +
      ') format("woff2")}'
    )
  })
  const notices = [
    'LICENSE',
    'node_modules/@fontsource/manrope/LICENSE',
    'node_modules/fflate/LICENSE',
  ]
    .map(f => text(resolve(root, f)))
    .join('\n\n')
  const html = protect(
    text(join(folder, 'index.html'))
      .replace(
        '/*STYLE*/',
        () =>
          faces.join('\n') +
          text(join(folder, 'style.css')) +
          text(join(folder, 'opening/opening.css')) +
          text(join(folder, 'sailing.css')) +
          text(join(folder, 'modes.css')),
      )
      .replace('/*VERSION*/', () => VERSION)
      .replace('/*RUN*/', () => read(join(folder, 'opening/run.webp')).toString('base64'))
      .replace('/*CREDITS*/', () => escape(notices))
      .replace('/*APP*/', () => escape(result.outputFiles[0].text)),
  )
  const output = join(out, 'wheel')
  mkdirSync(output, { recursive: true })
  write(join(output, 'index.html'), html)
  return {
    bytes: Buffer.byteLength(html),
    wasm: bytes.byteLength,
    inputs: Object.keys(result.metafile.inputs),
    html,
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { bytes, wasm } = await buildWheel()
  console.log('Mimo & the Moonwheel · ' + bytes + ' bytes · ' + wasm + ' bytes of WebAssembly')
}
