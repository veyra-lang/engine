// Standalone browser acceptance. Uses the inspection handle for telemetry
// only. Every step comes from the keyboard or the actual touch controls.
import { chromium, webkit } from 'playwright-core'
import { buildCharacter } from '../web/character/build.mjs'
import { readRecording, replayCharacter } from '../packages/engine/character/index.mjs'
import { mkdirSync, writeFileSync as write, readFileSync as read } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const driver = args.includes('--webkit') ? webkit : chromium
const width = Number(args.find(x => /^\d+$/.test(x)) ?? 1440)
const touch = width < 900 && driver === chromium
const height = width === 320 ? 568 : width === 390 ? 844 : width === 844 ? 390 : 900
const lines = ['mill', 'lantern', 'aurora']
const only = lines.find(x => args.includes(x))
const out = resolve('.tmp/air-test/' + driver.name() + '-' + width)
mkdirSync(out, { recursive: true })
const { html } = await buildCharacter(out, { inspect: true })
assert.ok(!html.includes('Ask an agent'))
const local = pathToFileURL(out + '/character/index.html').href
const browser = await driver.launch({
  headless: true,
  ...(driver === chromium && process.platform === 'darwin'
    ? { channel: 'chromium', args: ['--use-angle=metal'] }
    : {}),
})
const p = await browser.newPage({
  viewport: { width, height },
  isMobile: touch,
  hasTouch: touch,
  deviceScaleFactor: args.includes('--retina') ? 2 : 1,
  acceptDownloads: true,
})
const pipe = touch ? await p.context().newCDPSession(p) : null
const log = { issues: [], checks: [] }
p.setDefaultTimeout(15000)
p.on('pageerror', err => log.issues.push(err.message))
p.on('console', m => {
  if (m.type() === 'error') log.issues.push(m.text())
})
await p.route('**/*', r => {
  if ([local, 'data:', 'blob:'].some(x => r.request().url().startsWith(x))) return r.continue()
  log.issues.push('External request')
  return r.abort()
})
const photo = async n => p.screenshot({ path: out + '/' + n + '.jpg', quality: 94 })
const click = async (action, area = '') => {
  const button = p.locator(area + ' [data-do="' + action + '"]').first()
  await (touch ? button.tap() : button.click())
}
const state = () =>
  p.evaluate(() => {
    const e = kite.air,
      { s } = kite.game.controller,
      g = kite.game.view.renderer
    return {
      tick: s.tick,
      letter: s.collected,
      clock: e.elapsed.value,
      wing: s.wingOpen,
      air: e.airTicks.value,
      grounded: s.grounded,
      z: s.pz,
      x: s.px,
      vx: s.vx,
      aim: e.bearingX(s.px, s.pz, !s.grounded),
      deaths: s.deaths,
      glides: s.glides,
      delivered: s.victory,
      best: kite.receipt?.best,
      valid: kite.receipt?.checked?.ticks,
      marks: e.postmarks.value,
      anchor: e.anchorTick.value,
      mode: kite.c.mode,
      error: g.getContext().getError(),
      calls: g.info.render.calls,
      triangles: g.info.render.triangles,
    }
  })
async function steer() {
  let keys = new Set(),
    moved = false,
    down = false
  const press = (type, touchPoints) => pipe.send('Input.dispatchTouchEvent', { type, touchPoints })
  async function point(id, selector) {
    const r = await p.locator(selector).boundingBox()
    assert.ok(r)
    return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  const stick = touch ? await point(1, '#thumb') : null,
    button = touch ? await point(2, '[data-hold=jump]') : null
  if (!touch) await p.locator('#flight').focus()
  return async (s, boost = false) => {
    if (touch) {
      if (!s) {
        await press('touchEnd', [])
        return
      }
      if (!moved) {
        await press('touchStart', [stick])
        moved = true
      }
      const lateral = Math.max(-0.99, Math.min(0.99, (s.aim - s.x) * 0.82 - s.vx * 0.12))
      const pt = { ...stick, x: stick.x + 45 * lateral, y: stick.y - 45 }
      if (!s.grounded && !down) {
        await press('touchStart', [pt, button])
        down = true
      }
      await press('touchMove', down ? [pt, button] : [pt])
    } else {
      const goal = new Set()
      if (s) {
        goal.add('w')
        if (boost) goal.add('Shift')
        if (boost && s.clock < 112) goal.add('c')
        if (!s.grounded) down = true
        if (down) goal.add('Space')
        const intent = (s.aim - s.x) * 0.82 - s.vx * 0.12
        if (Math.abs(intent) > 0.29) goal.add(intent < 0 ? 'a' : 'd')
      }
      for (const k of keys) if (!goal.has(k)) await p.keyboard.up(k)
      for (const k of goal) if (!keys.has(k)) await p.keyboard.down(k)
      keys = goal
    }
  }
}
async function fly(line, race = false) {
  const name = line + (race ? '-race' : '')
  const control = await steer()
  let s = await state()
  const photos = new Set()
  let last = -1
  const stop = Date.now() + 42000
  while (!s.delivered && Date.now() < stop) {
    await control(s, race)
    if (race && !touch && s.clock >= 123 && !photos.has('ghost')) {
      photos.add('ghost')
      await photo('ghost')
    }
    if (last !== s.letter) {
      last = s.letter
      console.log(name, last, s.tick, s.marks, s.x.toFixed(2), s.z.toFixed(2))
    }
    if (s.wing && s.letter > 0 && !photos.has(s.letter)) {
      photos.add(s.letter)
      await photo(name + '-' + s.letter)
    }
    assert.equal(s.error, 0)
    assert.equal(s.deaths, 0, 'unexpected fall at tick ' + s.tick)
    await p.waitForTimeout(20)
    s = await state()
  }
  await control(null)
  // Let the postmaster accept the envelope before photographing this pose.
  await p.waitForTimeout(1040)
  await photo(name + '-finish')
  console.log(name, s)
  assert.ok(s.delivered)
  assert.equal(s.letter, 3)
  assert.equal(s.marks, 3)
  assert.equal(s.valid, s.clock)
  assert.equal(s.mode, 'play')
  log.checks.push({ name, ...s })
  return s
}
try {
  await p.goto(local + '?book=1')
  await p.locator('.airBook').waitFor()
  await photo('book')
  for (const line of only ? [only] : lines) {
    await click('line-' + line, '#dialog')
    await p.waitForFunction(
      v => window.kite?.c.route === v && kite.air && kite.game.controller.s.tick > 2,
      line,
    )
    const result = await fly(line)
    await click('menu')
    await click('files', '#dialog')
    const [file] = await Promise.all([p.waitForEvent('download'), click('take', '#dialog')])
    const bytes = read(await file.path())
    const record = readRecording(JSON.parse(bytes))
    const again = replayCharacter(record)
    assert.equal(again.s.victory, result.delivered)
    assert.equal(again.s.collected, 3)
    write(out + '/' + line + '.take.json', bytes)
    await p.goto(local + '?scene=' + line + '&book=1')
    await p.locator('[data-do="race-' + line + '"]').waitFor()
    if (line === (only ?? 'mill') && !args.includes('--quick')) {
      await click('watch-' + line, '#dialog')
      await p.waitForFunction(() => kite.c.mode === 'demo' && kite.game.controller.s.wingOpen)
      await photo('replay')
      await click('takeover')
      await p.waitForFunction(() => kite.c.mode === 'play')
      await click('routes', '#hud')
      await click('branch', '#dialog')
      await p.waitForFunction(() => !kite.c.modal)
      const branch = await state()
      assert.ok(branch.tick >= branch.anchor && branch.tick - branch.anchor < 100)
      await photo('flag')
      await click('routes', '#hud')
      await click('race-' + line, '#dialog')
      await p.waitForFunction(() => !kite.c.modal && kite.game.controller.s.tick > 1)
      await fly(line, true)
      await click('routes', '#hud')
    }
  }
  await photo('stamped')
  assert.deepEqual(log.issues, [])
} catch (err) {
  console.error(log.issues)
  await photo('failure')
  console.error(await state().catch(() => null))
  throw err
} finally {
  write(out + '/report.json', JSON.stringify(log, null, 2))
  await browser.close()
}
