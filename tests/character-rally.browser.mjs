// Run from the engine directory. Touch and keyboard events go through the
// normal scene. Telemetry only reads the inspector, never writes game state.
import { chromium, webkit } from 'playwright-core'
import { buildCharacter } from '../web/character/build.mjs'
import { evidence, mod } from './character-rally.fixture.mjs'
import { verifyLine } from '../web/character/routes.mjs'
import { mkdirSync, writeFileSync as write } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const driver = process.argv.includes('--webkit') ? webkit : chromium
const out = resolve('.tmp/kite-campaign/' + driver.name())
mkdirSync(out, { recursive: true })
const { html } = await buildCharacter(out, { inspect: true })
assert.ok(!html.includes('Ask an agent'))
const local = pathToFileURL(out + '/character/index.html').href
const records = evidence(49)
const browser = await driver.launch({
  headless: true,
  ...(driver === chromium && process.platform === 'darwin'
    ? { channel: 'chromium', args: ['--use-angle=metal'] }
    : {}),
})
const report = { issues: [], frames: [], receipts: [] }
try {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
    [320, 568],
    [844, 390],
  ]) {
    const touch = width < 900
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      deviceScaleFactor: width === 390 ? 2 : 1,
    })
    page.setDefaultTimeout(16000)
    page.on('pageerror', err => report.issues.push(err.message))
    page.on('console', m => {
      if (m.type() === 'error') report.issues.push(m.text().slice(0, 350))
    })
    await page.route(/^https?:/, r => {
      report.issues.push('External request')
      return r.abort()
    })
    const pipe = touch && driver === chromium ? await page.context().newCDPSession(page) : null
    async function click(name, area = '') {
      const button = page.locator(area + ' [data-do="' + name + '"]').first()
      await (touch ? button.tap() : button.click())
    }
    async function view(label) {
      await page.waitForTimeout(140)
      const box = await page.evaluate(() => {
        const sections = [
          '.mission',
          '#airActions',
          '#compass',
          '#dialog .sheet',
          '#dialog .airBook',
          '.airReceipt',
        ]
        const boxes = {}
        for (const sel of sections) {
          const el = document.querySelector(sel)
          if (!el || !el.offsetHeight) continue
          const { left, right, top, bottom } = el.getBoundingClientRect()
          boxes[sel] = [left, right, top, bottom]
        }
        const g = kite.game.view.renderer
        return {
          boxes,
          error: g.getContext().getError(),
          calls: g.info.render.calls,
          triangles: g.info.render.triangles,
        }
      })
      assert.equal(box.error, 0)
      for (const [key, [l, r, t, b]] of Object.entries(box.boxes))
        assert.ok(
          l >= -1 && r <= width + 1 && t >= -1 && b <= height + 1,
          label + ' ' + key + ' ' + [l, r, t, b],
        )
      report.frames.push({ width, label, ...box })
      await page.screenshot({ path: out + '/' + width + '-' + label + '.jpg', quality: 92 })
    }
    async function start(n) {
      await page.waitForFunction(
        stage =>
          window.kite?.air?.rally.value === stage &&
          !kite.c.modal &&
          kite.game.controller.s.tick > 1,
        n,
      )
    }
    async function navigate(path = '?campaign=1') {
      await page.goto(local + path)
      await page.waitForFunction(() => window.kite?.air)
    }
    async function preload(n) {
      // Supply earlier keyboard input records from independent, complete runs.
      const before = Object.fromEntries(
        Object.entries(records).filter(([k]) => Number(k.match(/bag(\d+)/)[1]) < n),
      )
      await page.evaluate(r => {
        for (const [k, v] of Object.entries(r)) localStorage.setItem(k, v)
      }, before)
      await navigate()
      await start(n)
    }
    const state = () =>
      page.evaluate(() => {
        const { s } = kite.game.controller,
          e = kite.air
        return {
          id: kite.c.route,
          tick: s.tick,
          letter: s.collected,
          clock: e.elapsed.value,
          wing: s.wingOpen,
          grounded: s.grounded,
          z: s.pz,
          x: s.px,
          vx: s.vx,
          aim: e.bearingX(s.px, s.pz, !s.grounded),
          cue: e.controlCue(s.px, s.pz, !s.grounded),
          deaths: s.deaths,
          delivered: s.victory,
          best: kite.receipt?.best,
          verified: kite.receipt?.checked?.ticks,
          marks: e.postmarks.value,
          failed: e.wrongLeg.value,
        }
      })
    async function fly(n, skip = false) {
      const keys = new Set()
      const send = (type, touchPoints) =>
        pipe.send('Input.dispatchTouchEvent', { type, touchPoints })
      async function point(id, selector) {
        const r = await page.locator(selector).boundingBox()
        return { id, x: r.x + r.width / 2, y: r.y + r.height / 2 }
      }
      const stick = pipe ? await point(1, '#thumb') : null
      const actions = pipe
        ? {
            wing: await point(2, '[data-hold=jump]'),
            run: await point(3, '[data-hold=run]'),
            duck: await point(4, '[data-hold=crouch]'),
          }
        : {}
      if (!pipe) await page.locator('#flight').focus()
      let prior = '',
        snapped = false
      let s = await state()
      const until = Date.now() + 39000
      while (!s.delivered && !s.failed && Date.now() < until) {
        const lateral = (s.aim - s.x) * 0.82 - s.vx * 0.12
        const action =
          s.cue === 3
            ? 'duck'
            : s.cue === 2 && !skip
              ? 'run'
              : !s.grounded && s.cue !== 1
                ? 'wing'
                : ''
        if (pipe) {
          if (!prior || prior !== action) {
            if (prior) await send('touchEnd', [])
            if (prior !== action || !keys.size) await send('touchStart', [stick])
            keys.add('touch')
          }
          const pt = {
            ...stick,
            x: stick.x + 45 * Math.max(-0.99, Math.min(0.99, lateral)),
            y: stick.y - 45,
          }
          if (action && action !== prior) await send('touchStart', [pt, actions[action]])
          await send('touchMove', action ? [pt, actions[action]] : [pt])
          prior = action
        } else {
          const goal = new Set(['w'])
          if (action) goal.add({ wing: 'Space', run: 'Shift', duck: 'c' }[action])
          if (Math.abs(lateral) > 0.253) goal.add(lateral < 0 ? 'a' : 'd')
          for (const k of keys)
            if (!goal.has(k)) {
              await page.keyboard.up(k)
              keys.delete(k)
            }
          for (const k of goal)
            if (!keys.has(k)) {
              await page.keyboard.down(k)
              keys.add(k)
            }
        }
        if (!snapped && s.wing && s.letter === 1 && !skip) {
          snapped = true
          await page.screenshot({ path: out + '/' + width + '-glide-' + n + '.jpg', quality: 94 })
        }
        if (s.deaths) break
        await page.waitForTimeout(18)
        s = await state()
      }
      if (pipe) await send('touchEnd', [])
      else for (const k of keys) await page.keyboard.up(k)
      console.log(driver.name(), width, n, skip ? 'miss' : 'race', JSON.stringify(s))
      if (skip) {
        assert.equal(s.failed, 1)
        return
      }
      assert.ok(s.delivered)
      assert.equal(s.deaths, 0)
      assert.equal(s.verified, s.clock)
      await view('delivery-' + n)
      const data = await page.evaluate(
        id => localStorage.getItem('kite.post.2.' + id + '.fast'),
        s.id,
      )
      const proof = verifyLine(
        mod,
        s.id,
        await page.evaluate(() =>
          JSON.stringify({
            format: 'kite.post.2',
            line: kite.c.route,
            commands: kite.game.controller.recording().segments,
          }),
        ),
      )
      assert.ok(verifyLine(mod, s.id, data).ticks <= proof.ticks)
      assert.equal(proof.ticks, s.clock)
      write(
        out + '/' + width + '-inputs-' + n + '.json',
        JSON.stringify({ format: 'kite.post.2', line: s.id, commands: proof.take.segments }),
      )
      report.receipts.push({ width, ...s })
    }
    try {
      await navigate('')
      await view('classic')
      await click('rally', '#hud')
      await view('book')
      await click('district-4', '#dialog')
      await click('bag-50', '#dialog')
      assert.equal(await page.locator('[data-do=line-bag50]').count(), 0)
      await view('locked')
      await click('line-bag1', '#dialog')
      await start(1)
      await view('start')
      const live = (width === 390 && driver === chromium) || width === 1440
      if (live) {
        await fly(1)
        await click('line-bag2', '#won')
        await start(2)
        await navigate()
        await start(2)
        await click('rally', '#hud')
        await click('bag-1', '#dialog')
        await click('watch-bag1', '#dialog')
        await page.waitForFunction(() => kite.c.mode === 'demo' && kite.game.controller.s.wingOpen)
        await view('replay')
        await click('takeover')
        assert.equal(await page.evaluate(() => kite.c.mode), 'play')
      }
      if (driver === chromium && width === 1440) {
        await preload(8)
        await fly(8, true)
        await view('miss')
        await click('reissue', '#dialog')
        await page.waitForFunction(() => !kite.c.modal && !kite.air.wrongLeg.value)
        await fly(8)
      }
      await preload(50)
      for (const n of width === 1440 || width === 390 ? [14, 26, 34, 50] : [50]) {
        if (n !== 50 || width === 1440 || width === 390) {
          await click('rally', '#hud')
          await click('district-' + Math.floor((n - 1) / 10), '#dialog')
          await click('bag-' + n, '#dialog')
          await click('line-bag' + n, '#dialog')
          await start(n)
        }
        await view('stop-' + n)
        if (n === 14 && driver === chromium && width === 1440) {
          await fly(n)
          await click('rally', '#hud')
          await view('fourteen')
          await click('close', '#dialog')
        }
      }
      if (driver === chromium && width === 1440) {
        await fly(50)
        await click('rally', '#won')
        await view('all')
        // A fresh verifier per saved best used to exhaust the browser's
        // Wasm reservation limit on the second full-book navigation.
        for (let i = 0; i < 5; i++) {
          await navigate()
          await start(50)
          assert.equal(await page.evaluate(() => !!kite.c.book.entry('bag50').full), true)
        }
        report.fullBookReloads = 5
      }
    } catch (err) {
      console.log(report.issues, await state().catch(() => null))
      await page.screenshot({ path: out + '/' + width + '-failure.jpg' })
      throw err
    } finally {
      await page.close()
    }
  }
  assert.deepEqual(report.issues, [])
} finally {
  write(out + '/report.json', JSON.stringify(report, null, 2))
  await browser.close()
}
