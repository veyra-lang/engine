// A contact sheet records the real camera along recorded control inputs.
// Example: node tools/wheel-plates.mjs .tmp/rear --levels=41-50 --screen=390x844 --shots=start,rear
import { parseArgs } from 'node:util'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { protect } from './policy.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { wheelFiles } from '../web/wheel/pack.mjs'
import { machine } from '../web/wheel/runtime.mjs'
import { coursesByName } from '../web/wheel/records.mjs'
import { locations } from '../web/wheel/places.mjs'
import { delivery } from './wheel-routes.mjs'
import { skies } from '../web/wheel/hours.mjs'

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    screen: { type: 'string', default: '1280x720' },
    browser: { type: 'string', default: 'chromium' },
    mode: { type: 'string', default: 'auto' },
    levels: { type: 'string', default: '5-10' },
    shots: { type: 'string', default: 'start,rear' },
    png: { type: 'boolean', default: false },
    scale: { type: 'string', default: '1' },
    hours: { type: 'string', default: '' },
  },
})
const size = /^([0-9]{3,4})x([0-9]{3,4})$/.exec(options.screen)
const scale = Number(options.scale)
if (!size || !(scale >= 1 && scale <= 3) || +size[1] * +size[2] * scale * scale > 12_000_000)
  throw Error('Use --screen=WIDTHxHEIGHT and --scale=1..3 up to 12 megapixels')
if (!['chromium', 'webkit'].includes(options.browser)) throw Error('Choose chromium or webkit')
if (!['auto', 'sharp', 'fast'].includes(options.mode)) throw Error('Choose auto, fast or sharp')
const [width, height] = size.slice(1).map(Number)
const levels = new Set()
for (const range of options.levels.split(',')) {
  const match = /^(\d+)(?:-(\d+))?$/.exec(range)
  if (!match) throw Error('Use --levels=1-50 or a comma-separated selection')
  const start = +match[1],
    end = +(match[2] ?? match[1])
  if (start < 1 || start > end || end > coursesByName.length) throw Error('Choose levels 1 to 50')
  for (let i = start; i <= end; i++) levels.add(i)
}
const shots = [...new Set(options.shots.split(','))]
if (options.hours && !/^[0-6](,[0-6])*$/.test(options.hours)) throw Error('Use --hours=0,3,6')
const hours = options.hours ? options.hours.split(',').map(Number) : [null]
const labels = {
  opening: 'Opening view',
  start: 'Starting line',
  rear: 'Chase camera',
  bend: 'Bend',
  middle: 'Halfway',
  descent: 'Last section',
  landing: 'Approach',
  goal: 'Finish',
  salute: 'Victory lap',
}
for (const name of shots) if (!Object.hasOwn(labels, name)) throw Error('Unknown shot ' + name)
if (positionals.length > 1) throw Error('Choose one new directory for the plates')
const out = resolve(positionals[0] ?? '.tmp/wheel-plates-' + Date.now())
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const wasm = compileWheel(),
  vm = machine(wasm),
  routes = {}
for (const id of levels) {
  const { actions, ticks, won } = delivery(vm, id)
  if (!won || vm.e.awards() !== 7) throw Error('Missing control run on course ' + id)
  routes[id] = { actions, ticks }
}
const result = await build({
  entryPoints: [fileURLToPath(new URL('wheel-frame.mjs', import.meta.url))],
  format: 'iife',
  platform: 'browser',
  bundle: true,
  write: false,
  minify: true,
  target: 'es2022',
  plugins: [wheelFiles],
  charset: 'utf8',
  legalComments: 'none',
  metafile: true,
  define: {
    __FRAME_WASM__: JSON.stringify(Buffer.from(wasm).toString('base64')),
    __FRAME_ROUTES__: JSON.stringify(routes),
    __FRAME_QUALITY__: JSON.stringify(options.mode),
  },
})
const html = protect(
  '<!doctype html><meta charset="utf-8"><title>Course review</title>' +
    '<style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script>' +
    result.outputFiles[0].text.replaceAll('</script>', '<\\/script>') +
    '</script>',
)
const browser =
  options.browser === 'chromium'
    ? await chromium.launch({ channel: 'chromium', headless: true })
    : await webkit.launch({ headless: true })
const report = {
  schema: 1,
  browser: options.browser,
  version: browser.version(),
  viewport: [width, height],
  scale,
  htmlBytes: Buffer.byteLength(html),
  wasm: hash(wasm),
  frames: [],
  sheets: [],
}
const problems = []
try {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    offline: true,
  })
  const page = await context.newPage()
  page.on('console', m => {
    if (m.type() === 'error') problems.push(m.text().slice(-600))
  })
  page.on('pageerror', e => problems.push(e.message.slice(-600)))
  await page.route(/^https?:/, route => {
    problems.push('Unexpected request')
    return route.abort()
  })
  await page.setContent(html)
  if (problems.length) throw Error(problems[0])
  const sheet = []
  const limit = width < height ? 10 : 12
  async function finishSheet() {
    if (!sheet.length) return
    const name = 'sheet-' + String(report.sheets.length + 1).padStart(2, '0') + '.jpg'
    const image = await page.evaluate(drawSheet, { items: sheet, portrait: width < height })
    const data = Buffer.from(image, 'base64')
    await writeFile(resolve(out, name), data, { flag: 'wx' })
    report.sheets.push({ name, sha256: hash(data), frames: sheet.map(m => m.file) })
    sheet.length = 0
  }
  for (const id of levels) {
    for (const [shot, hour] of shots.flatMap(shot => hours.map(hour => [shot, hour]))) {
      const { rgb, ...frame } = await page.evaluate(
        args => globalThis.plateCamera.frame(...args),
        [id, shot, options.png, hour],
      )
      if (problems.length) throw Error(problems[0])
      const file =
        String(id).padStart(2, '0') +
        '-' +
        shot +
        (hour === null ? '' : '-h' + hour) +
        (options.png ? '.png' : '.jpg')
      const data = Buffer.from(rgb, 'base64')
      if (data.length < 512) throw Error('Empty frame ' + file)
      await writeFile(resolve(out, file), data, { flag: 'wx' })
      report.frames.push({
        ...frame,
        course: coursesByName[id - 1],
        place: locations[frame.theme],
        file,
        sha256: hash(data),
      })
      sheet.push({
        file,
        src: 'data:image/' + (options.png ? 'png' : 'jpeg') + ';base64,' + rgb,
        title: String(id).padStart(2, '0') + '   ' + coursesByName[id - 1],
        caption:
          (hour === null ? labels[shot] : skies[hour].name) +
          '   ·   ' +
          Math.round(frame.distance) +
          ' m',
        width: frame.width,
        height: frame.height,
        mode: frame.mode,
      })
      if (sheet.length >= limit) await finishSheet()
    }
    if (id % 10 === 0) await finishSheet()
  }
  await finishSheet()
  report.disposed = await page.evaluate(() => globalThis.plateCamera.dispose())
  if (problems.length) throw Error(problems[0])
  await context.close()
} finally {
  await browser.close()
}
await writeFile(resolve(out, 'frames.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
console.log(
  report.frames.length +
    ' local game frames, ' +
    report.sheets.length +
    ' contact sheets, ' +
    report.browser +
    ' ' +
    report.version,
)

async function drawSheet({ items, portrait }) {
  const first = items[0]
  const columns = Math.min(items.length, portrait ? 5 : 3)
  const w = portrait ? 310 : 514,
    h = Math.round((w * first.height) / first.width),
    g = 15,
    m = 27,
    b = portrait ? 67 : 44
  const board = document.createElement('canvas')
  board.width = 2 * m + columns * (w + g) - g
  board.height = 116 + Math.ceil(items.length / columns) * (h + b + g) + 9
  const ctx = board.getContext('2d')
  ctx.fillStyle = '#13222f'
  ctx.fillRect(0, 0, board.width, board.height)
  ctx.fillStyle = '#fff7e2'
  ctx.font = 'bold 30px system-ui'
  ctx.fillText('Mimo & the Moonwheel', m, 49, board.width - 2 * m)
  ctx.font = '16px system-ui'
  ctx.fillStyle = '#a5d5cd'
  ctx.fillText(
    'Veyra Engine   /   ' +
      first.mode +
      '   ·   ' +
      first.width +
      ' × ' +
      first.height +
      ' px   ·   Input replay',
    m,
    83,
    board.width - 2 * m,
  )
  ctx.imageSmoothingQuality = 'high'
  for (let i = 0; i < items.length; i++) {
    const f = items[i],
      x = m + (i % columns) * (w + g),
      y = 112 + Math.floor(i / columns) * (h + b + g)
    const image = new Image()
    image.src = f.src
    await image.decode()
    ctx.drawImage(image, x, y, w, h)
    ctx.fillStyle = '#fff7e2'
    ctx.font = 'bold 16px system-ui'
    ctx.fillText(f.title, x + 1, y + h + 27, w - 2)
    ctx.font = '14px system-ui'
    ctx.fillStyle = '#efbda3'
    const offset = portrait ? 1 : w - ctx.measureText(f.caption).width - 1
    ctx.fillText(f.caption, x + offset, y + h + (portrait ? 51 : 27))
  }
  return board.toDataURL('image/jpeg', 0.951).split(',')[1]
}
