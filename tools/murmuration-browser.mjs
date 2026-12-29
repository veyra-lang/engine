import { chromium, webkit, firefox } from 'playwright-core'
import { buildMurmuration } from '../web/murmuration/build.mjs'
import { mkdirSync, writeFileSync as write, readFileSync as read } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const driver = args.includes('--webkit') ? webkit : args.includes('--firefox') ? firefox : chromium
const out = resolve(
  args.find(x => x.startsWith('--out='))?.slice(6) || '.tmp/flight-art',
  driver.name(),
)
const release = join(out, 'release'),
  inspected = join(out, 'inspected')
const product = await buildMurmuration(release)
await buildMurmuration(inspected, { inspect: true })
const uri = folder => pathToFileURL(join(folder, 'murmuration/index.html')).href
const errors = [],
  checks = [],
  frames = []
const driverOptions =
  driver === chromium && process.platform === 'darwin' && args.includes('--metal')
    ? { channel: 'chromium', args: ['--use-angle=metal'] }
    : {}
const browser = await driver.launch({ headless: true, ...driverOptions })
const record = (name, value) => {
  checks.push({ name, value })
  console.log(name, JSON.stringify(value))
}
const open = async (
  w,
  h,
  { reduced = false, blocked = false, file = inspected, query = '', dpr = 1 } = {},
) => {
  const p = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: dpr,
    acceptDownloads: true,
    hasTouch: w < 600,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  p.setDefaultTimeout(18000)
  p.on('pageerror', e => errors.push(e.message))
  await p.route(/^https?:/, route => {
    errors.push(route.request().url())
    return route.abort()
  })
  await p.addInitScript({ path: 'node_modules/axe-core/axe.min.js' })
  if (blocked)
    await p.addInitScript(() => {
      globalThis.Worker = class {
        constructor() {
          throw Error('Local worker blocked')
        }
      }
    })
  await p.goto(uri(file) + '?' + query)
  await p.evaluate(() => document.fonts.ready)
  await p.waitForFunction(
    () =>
      document.querySelector('#message').textContent.includes('birds') ||
      document.querySelector('#pause').textContent === 'Retry',
  )
  if ((await p.locator('#pause').innerText()) === 'Retry')
    throw Error('Rendering failed: ' + JSON.stringify(errors))
  return p
}
const need = (p, expr) => p.waitForFunction(expr)
const snap = async (p, id) => {
  const data = await p.evaluate(() => ({
    w: innerWidth,
    h: innerHeight,
    x: document.body.scrollWidth,
    layout: Array.from(document.querySelectorAll('main>header button,main>footer button')).map(
      b => {
        const r = b.getBoundingClientRect()
        return [r.left, r.top, r.right, r.bottom, r.width, r.height]
      },
    ),
  }))
  assert.ok(data.w + 1 >= data.x)
  assert.ok(
    data.layout.every(
      ([x, y, r, b, w, h]) =>
        x >= -1 && y >= -1 && r <= data.w + 1 && b <= data.h + 1 && w >= 42 && h >= 42,
    ),
    JSON.stringify(data),
  )
  await p.screenshot({ path: join(out, id + '.jpg'), quality: 95 })
  frames.push(id)
}
const state = p => p.evaluate(() => window.flightStats)
try {
  const variants = []
  for (const [query, blocked] of [
    ['mode=main', false],
    ['mode=auto', false],
    ['mode=auto', true],
  ]) {
    const p = await open(1280, 800, { reduced: true, blocked, query: query + '&birds=4096' })
    const report = await state(p)
    variants.push(report)
    record('First frame ' + query + (blocked ? ' blocked' : ''), report)
    assert.equal(report.tick, 0)
    assert.equal(report.birds, 4096)
    assert.ok(report.spread > 0.07 && report.spread < 0.45)
    assert.equal(report.error, 0)
    assert.equal(report.calls, 3)
    const hasTransfer = await p.evaluate(
      () => !!HTMLCanvasElement.prototype.transferControlToOffscreen,
    )
    if (query === 'mode=main' || blocked || !hasTransfer) assert.equal(report.engine, 'main')
    if (report.engine === 'worker') assert.equal(report.device, 'OffscreenCanvas')
    if (query === 'mode=auto' && !blocked && driver === chromium)
      assert.equal(report.engine, 'worker')
    const label = blocked ? 'fallback' : query.endsWith('main') ? 'main' : 'automatic'
    await snap(p, 'first-' + label)
    await p.locator('#pause').click()
    await need(p, () => flightStats.tick >= 70)
    await p.mouse.move(300, 220)
    await p.mouse.down()
    await p.mouse.move(945, 320, { steps: 10 })
    await need(p, () => flightStats.centre[0] > 0.56)
    await p.mouse.up()
    await p.locator('[data-tool="2"]').click()
    await p.mouse.move(765, 290)
    await p.mouse.down()
    const before = await state(p)
    await p.waitForFunction(n => flightStats.tick > n + 45, before.tick)
    await p.mouse.up()
    await p.locator('#pause').evaluate(button =>
      button.addEventListener(
        'click',
        () => {
          window.pausedAtTick = flightStats.tick
        },
        { once: true, capture: true },
      ),
    )
    await p.locator('#pause').click()
    // One previously submitted frame can still be in the worker.
    await need(p, () => flightStats.paused && flightStats.error === 0)
    const held = await state(p)
    const prior = await p.evaluate(() => window.pausedAtTick)
    assert.ok(held.tick >= prior && held.tick <= prior + 9)
    assert.equal(held.steps, 0)
    // Change the lighting twice. Both frames must show exactly the same birds.
    for (const light of [0, 1]) {
      await p.locator('[data-light="' + light + '"]').click()
      await p.waitForFunction(
        ({ light, from }) => flightStats.light === light && flightStats.submitted > from,
        { light, from: held.submitted },
      )
      const shown = await state(p)
      assert.equal(shown.paused, true)
      assert.equal(shown.steps, 0)
      assert.equal(shown.tick, held.tick)
      assert.equal(shown.digest, held.digest)
    }
    await p.waitForTimeout(160)
    assert.equal((await state(p)).tick, held.tick)
    record('Pause ' + label, { prior, held: held.tick, digest: held.digest })
    await snap(p, 'flight-' + label)
    await p.locator('#details').click()
    assert.equal(await p.locator('#settings').isVisible(), true)
    await p.selectOption('#birds', '8192')
    await need(p, () => flightStats.birds === 8192)
    await p.selectOption('#quality', 'sharp')
    await p.locator('#restart').click()
    await need(p, () => flightStats.tick === 0)
    await p.locator('[data-light="0"]').click()
    await need(p, () => flightStats.light === 0 && flightStats.tick === 0 && flightStats.paused)
    await snap(p, 'dawn-' + label)
    const [download] = await Promise.all([p.waitForEvent('download'), p.locator('#still').click()])
    const file = read(await download.path())
    assert.equal(file.readUInt32BE(16), 1280)
    assert.equal(file.readUInt32BE(20), 800)
    assert.ok(file.length > 32000)
    write(join(out, 'capture-' + label + '.png'), file)
    await p.locator('[data-light="2"]').click()
    await need(p, () => flightStats.light === 2 && flightStats.tick === 0 && flightStats.paused)
    await snap(p, 'night-' + label)
    await p.close()
  }
  assert.ok(variants.every(v => v.digest === variants[0].digest))
  record('Identical initial poses', variants[0].digest)
  const p = await open(390, 844, { query: 'birds=2048', dpr: 2 })
  assert.equal((await state(p)).width, 780)
  await p.locator('#view').tap({ position: { x: 200, y: 265 } })
  for (const [w, h] of [
    [390, 844],
    [320, 568],
    [568, 320],
    [844, 390],
    [900, 792],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await p.waitForTimeout(310)
    await snap(p, 'w' + w)
    const metrics = await state(p)
    assert.equal(metrics.error, 0)
    assert.equal(metrics.birds, 2048)
    if (w === 390 || w === 1440) {
      const issues = await p.evaluate(async () => {
        const audit = await axe.run({
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        })
        return audit.violations.map(v => [v.id, v.nodes.slice(0, 2).map(n => n.target)])
      })
      if (issues.length) errors.push([w, issues])
    }
  }
  await p.close()
  const restored = await open(960, 600, { reduced: true, query: 'mode=main' })
  const supported = await restored.evaluate(() => {
    const canvas = document.querySelector('#view canvas')
    const gl = canvas.getContext('webgl2')
    const control = gl.getExtension('WEBGL_lose_context')
    if (!control) return false
    window.restoreDisplay = () => control.restoreContext()
    control.loseContext()
    return true
  })
  if (driver === chromium) assert.ok(supported, 'The display loss test needs WEBGL_lose_context.')
  if (supported) {
    await restored.locator('#details').click()
    await need(restored, () => flightStats.lost)
    await restored.selectOption('#birds', '8192')
    await restored.selectOption('#birds', '512')
    await restored.locator('#restart').click()
    const frame = restored.waitForEvent('download')
    await restored.locator('#still').click()
    await restored.evaluate(() => window.restoreDisplay())
    await need(restored, () => flightStats.birds === 512)
    const recovered = await state(restored)
    assert.equal(recovered.tick, 0)
    assert.equal(recovered.error, 0)
    assert.ok(recovered.spread > 0.07 && recovered.spread < 0.45)
    const png = read(await (await frame).path())
    assert.equal(png.readUInt32BE(16), 960)
    assert.equal(png.readUInt32BE(20), 600)
    assert.ok(png.length > 19000)
    assert.equal(await restored.locator('#still').isEnabled(), true)
    record('Restore drew the last edit and kept the photo', recovered.birds)
    await restored.locator('#view').focus()
    await restored.keyboard.down('ArrowLeft')
    await need(restored, () => flightStats.tick >= 15)
    await restored.keyboard.up('ArrowLeft')
    assert.ok(await restored.locator('#aim').isHidden())
    await restored.keyboard.press('Space')
    await need(restored, () => document.getElementById('gesture').textContent === 'Flight paused.')
  }
  await restored.close()
  if (driver === chromium) {
    const retry = await browser.newPage({ viewport: { width: 960, height: 600 } })
    await retry.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      window.restoreGL = () => {
        HTMLCanvasElement.prototype.getContext = get
      }
      HTMLCanvasElement.prototype.getContext = function (name, ...args) {
        return name === 'webgl2' ? null : get.call(this, name, ...args)
      }
    })
    await retry.goto(uri(inspected) + '?mode=main&still=1')
    await retry.getByRole('button', { name: 'Retry locally' }).waitFor()
    await retry.locator('[data-tool="2"]').click()
    await retry.evaluate(() => window.restoreGL())
    await retry.getByRole('button', { name: 'Retry locally' }).click()
    await need(retry, () => window.flightStats?.birds === 4096)
    assert.equal(await retry.locator('#view canvas').count(), 1)
    assert.equal((await state(retry)).tick, 0)
    assert.equal(await retry.locator('#still').isEnabled(), true)
    record('Retry after renderer creation failed', true)
    await retry.close()
  }
  const shipping = await open(1024, 700, { file: release })
  assert.equal(await shipping.evaluate(() => Object.hasOwn(globalThis, 'flightStats')), false)
  assert.doesNotMatch(product.html, /getUserMedia|getDisplayMedia|Copy prompt|prompt for an agent/i)
  await shipping.locator('#details').click()
  assert.match(await shipping.locator('#backend').innerText(), /worker|page/i)
  await shipping.keyboard.press('Escape')
  await shipping.close()
  record('Shipped HTML and Wasm', [product.bytes, product.wasm])
} finally {
  write(
    join(out, 'report.json'),
    JSON.stringify({ driver: driver.name(), checks, frames, errors }, null, 2) + '\n',
  )
  await browser.close()
}
assert.deepEqual(errors, [])
