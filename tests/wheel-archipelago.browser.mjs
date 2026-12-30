// Run from the engine root. The test paints only its own single-file game
// canvas in a disposable browser context. Nothing is read from the desktop.
import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { compileWheel } from '../web/wheel/compile.mjs'
import { wheelFiles } from '../web/wheel/pack.mjs'

const preview = `
import * as R from '@veyra-lang/engine/render'
import { createArchipelago } from './web/wheel/archipelago.mjs'
import { library } from './web/wheel/kit.mjs'
import { machine } from './web/wheel/runtime.mjs'
import { mouse } from './web/wheel/mouse.mjs'
const vm = machine(Uint8Array.from(atob(__WHEEL_WASM__), (c) => c.charCodeAt(0)))
vm.start(1)
const renderer = new R.Renderer({
  canvas: document.querySelector('canvas'),
  antialias: true,
  alpha: false,
})
const map = createArchipelago({ renderer })
const kit = library(vm, { low: true })
const group = new R.Group()
map.scene.add(group)
const hero = mouse(group, kit, vm)
const gl = renderer.getContext()
function stats() {
  const { render, memory } = renderer.info
  const screen = Array.from({ length: 10 }, (_, i) => map.project(i))
  return {
    render: { ...render },
    memory: { ...memory },
    screen,
    scale: map.actorScale,
    glError: gl.getError(),
    drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
  }
}
window.paint = ({
  sea = 0,
  selected = 0,
  unlocked = 10,
  spotlight = 6,
  time = 3.12,
  pressure = 0,
  arrival = -1,
  from = selected,
  to = selected,
  t = 0,
  yaw = -0.48,
  avatar = true,
  probe = true,
  style = [0, 0],
} = {}) => {
  const w = innerWidth,
    h = innerHeight
  const portrait = w / h <= 0.9
  const narrow = w < 940 && h < 600
  const top = portrait ? 64 : narrow ? 45 : 72
  const bottom = portrait ? (h <= 625 ? 100 : 144) : narrow ? 64 : 104
  renderer.setSize(w * devicePixelRatio, h * devicePixelRatio, false)
  map.resize(w, h, { top, bottom })
  map.setChapter(sea)
  hero.style(...style)
  group.visible = avatar
  map.draw({
    time,
    selected,
    unlocked,
    spotlight,
    pressure,
    arrival,
    beforeRender: () => {
      vm.e.idle(time)
      hero.draw(time, pressure, 6.1)
      const p = map.path(from, to, t)
      group.position.set(p.x, p.y, p.z)
      group.rotation.y = from === to ? yaw : p.yaw
      group.scale.setScalar(map.actorScale)
      hero.root.position.set(0, 0.756, 0)
      hero.root.rotation.set(0, 0, 0)
      hero.wheel.rotation.x = from === to ? 0 : t * 12
      return avatar ? p : undefined
    },
  })
  if (probe) return stats()
}
// Read a small rectangle from this renderer only. Comparing two passes of
// the very same frame isolates the on-screen size of Mimo and the cheese.
window.riderSize = (cfg) => {
  const d = devicePixelRatio,
    { x, y } = map.project(cfg.selected ?? 0)
  const left = Math.round(Math.max(0, (x - 62) * d)),
    bottom = Math.round(Math.max(0, gl.drawingBufferHeight - (y + 19) * d)),
    width = Math.min(124 * d, gl.drawingBufferWidth - left),
    height = Math.min(198 * d, gl.drawingBufferHeight - bottom)
  function read(avatar) {
    window.paint({ ...cfg, avatar, probe: false })
    const pixels = new Uint8Array(width * height * 4)
    gl.readPixels(left, bottom, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return pixels
  }
  const sea = read(false),
    rider = read(true)
  let lo = height,
    hi = 0,
    pixels = 0
  for (let i = 0; i < sea.length; i += 4) {
    let delta = 0
    for (let k = 0; k < 3; k++) delta += Math.abs(sea[i + k] - rider[i + k])
    if (delta > 106) {
      const row = Math.floor(i / 4 / width)
      lo = Math.min(lo, row)
      hi = Math.max(hi, row)
      pixels++
    }
  }
  return { height: (hi - lo + 1) / d, changedPixels: pixels / (d * d) }
}

window.sequence = async ({ sea, pressure, frames }) => {
  const intervals = [],
    work = []
  let last = 0
  const next = () => new Promise(requestAnimationFrame)
  for (let k = -15; k <= frames; k++) {
    const now = await next()
    const before = performance.now()
    const t = Math.max(0, k / frames)
    window.paint({
      sea,
      pressure,
      from: 0,
      to: 9,
      t,
      selected: Math.round(t * 9),
      probe: false,
      time: 2 + t * 9,
    })
    if (k > 0) {
      work.push(performance.now() - before)
      intervals.push(now - last)
    }
    last = now
  }
  function report(a) {
    const b = a.slice().sort((x, y) => x - y)
    return {
      median: b[Math.floor(0.5 * b.length)],
      p95: b[Math.floor(0.95 * b.length)],
      max: b[b.length - 1],
    }
  }
  return {
    sea,
    pressure,
    frames,
    intervalMs: report(intervals),
    submitMs: report(work),
    render: stats().render,
    over50ms: intervals.filter((v) => v > 50).length,
    glError: gl.getError(),
  }
}
window.loop = () => {
  const counts = []
  for (let pass = 0; pass < 3; pass++) {
    for (let sea = 0; sea < 4; sea++)
      window.paint({ sea, arrival: 0.58, unlocked: 7, selected: 6, probe: false })
    counts.push({ ...renderer.info.memory })
  }
  return counts
}
window.done = () => {
  hero.dispose()
  kit.dispose()
  map.dispose()
  const after = { ...renderer.info.memory }
  renderer.dispose()
  return after
}
`
const args = process.argv.slice(2)
const out = resolve('.tmp/archipelago', args.includes('--webkit') ? 'webkit' : 'chromium')
mkdirSync(out, { recursive: true })
const artifact = await build({
  stdin: { contents: preview, resolveDir: process.cwd() },
  format: 'iife',
  platform: 'browser',
  bundle: true,
  write: false,
  minify: true,
  target: 'es2022',
  plugins: [wheelFiles],
  define: { __WHEEL_WASM__: JSON.stringify(Buffer.from(compileWheel()).toString('base64')) },
})
const html = resolve(out, 'scene.html')
writeFileSync(
  html,
  '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script>' +
    artifact.outputFiles[0].text.replaceAll('</script', '<\\/script') +
    '</script>',
)
const link = pathToFileURL(html).href
const engine = args.includes('--webkit') ? webkit : chromium
const browser = await engine.launch(
  engine === chromium
    ? { channel: 'chromium', headless: true, args: ['--use-angle=metal'] }
    : { headless: true },
)
const reports = [],
  timings = []
const errors = []
async function previewAt(width, height, dpr, shots) {
  const narrow = width < 600
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    isMobile: narrow,
    hasTouch: narrow,
  })
  page.on('console', m => {
    if (['warning', 'error'].includes(m.type())) console.log(m.type(), m.text().slice(-800))
  })
  page.on('pageerror', e => {
    errors.push(e.message)
    console.error(e.message, e.stack)
  })
  await page.route('**/*', r => (r.request().url() === link ? r.continue() : r.abort()))
  await page.goto(link)
  assert.deepEqual(errors, [])
  for (const [name, opts] of shots) {
    const frame = await page.evaluate(config => window.paint(config), opts)
    assert.equal(frame.glError, 0)
    assert.deepEqual(frame.drawingBuffer, [width * dpr, height * dpr])
    assert.ok(frame.screen.every(p => p.visible))
    assert.ok(frame.render.calls > 10 && frame.render.calls < 80)
    assert.ok(frame.render.triangles < 190000)
    if (opts.pressure >= 3) assert.equal(frame.render.shadowCalls, 0)
    else assert.ok(frame.render.shadowCalls > 0)
    if (name.startsWith('tide-') || name === 'first') {
      frame.rider = await page.evaluate(cfg => window.riderSize(cfg), opts)
      assert.ok(frame.rider.changedPixels > 300)
      assert.ok(frame.rider.height >= (width === 1440 ? 80 : 47), JSON.stringify(frame.rider))
    }
    const path = resolve(out, name + '-' + width + '.jpg')
    await page.screenshot({ path, quality: 94 })
    reports.push({ name, width, height, dpr, ...frame })
    console.log(name, width, frame.render.calls, frame.render.triangles)
  }
  if (args.includes('--cadence') && [1440, 390].includes(width)) {
    for (const pressure of width === 390 ? [0, 3] : [0]) {
      const res = await page.evaluate(options => window.sequence(options), {
        sea: 3,
        pressure,
        frames: 99,
      })
      assert.equal(res.glError, 0)
      console.log('Cadence', width, res)
      timings.push({ width, height, dpr, ...res })
    }
  }
  if (width === 1440 || width === 390) {
    const cycle = await page.evaluate(() => window.loop())
    assert.deepEqual(cycle[1], cycle[2])
    console.log('Chapter cycle', cycle[2])
  }
  const after = await page.evaluate(() => window.done())
  for (const key of ['buffers', 'programs', 'textures', 'targets']) assert.equal(after[key], 0, key)
  console.log('After scene cleanup', after)
  await page.close()
}
try {
  const quick = args.includes('--quick')
  const chapters = [0, 1, 2, 3, 4].map((sea, i) => [
    'tide-' + sea,
    {
      sea,
      selected: [0, 5, 7, 9, 4][i],
      spotlight: [3, 7, 4, 0, 9][i],
      style: [
        [0, 0],
        [1, 1],
        [2, 2],
        [3, 3],
        [0, 19],
      ][i],
    },
  ])
  if (quick) {
    await previewAt(1440, 900, 1, chapters.slice(0, 1))
    await previewAt(390, 844, 2, [['first', { unlocked: 1 }]])
  } else {
    await previewAt(1440, 900, 1, [
      ...chapters,
      ['first', { unlocked: 1 }],
      ['welcome', { unlocked: 6, selected: 5, arrival: 0.52 }],
      ['bridge', { sea: 2, from: 6, to: 7, t: 0.46, selected: 7 }],
    ])
    await previewAt(390, 844, 2, [...chapters, ['first', { unlocked: 1 }]])
    await previewAt(320, 568, 2, [['short', { sea: 2, pressure: 4, selected: 3, unlocked: 4 }]])
    await previewAt(844, 390, 1, [['wide', { sea: 3, selected: 8, unlocked: 9 }]])
    await previewAt(768, 1024, 1, [['tablet', { sea: 1, selected: 4, unlocked: 7 }]])
  }
  assert.deepEqual(errors, [])
  if (timings.length) writeFileSync(resolve(out, 'cadence.json'), JSON.stringify(timings, null, 2))
  writeFileSync(resolve(out, 'report.json'), JSON.stringify(reports, null, 2))
} finally {
  await browser.close()
}
