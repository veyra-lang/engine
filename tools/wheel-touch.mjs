import { chromium } from 'playwright-core'
import { writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { buildWheel } from '../web/wheel/build.mjs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { motor, delivery, perform } from '../tools/wheel-routes.mjs'
import { records } from '../web/wheel/records.mjs'
const vm = motor()
await mkdir('.tmp', { recursive: true })
const output = await mkdtemp(resolve('.tmp/wheel-touch-'))
console.log('Touch report', output)
await buildWheel(output, { inspect: true })
const url = pathToFileURL(resolve(output, 'wheel/index.html')).href
// Build each save through normal wins, without granting islands or coins.
const controls = Array.from({ length: 50 }, (_, i) => delivery(vm, i + 1))
const store = new Map(),
  save = () => ({ getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) })
const book = records(save),
  saves = new Map()
for (const path of controls) {
  saves.set(path.id, store.get('moonwheel.v2'))
  const effect = perform(vm, path)
  assert.ok(effect.won && effect.ticks === path.ticks && effect.awards === 7)
  assert.ok(book.win(vm))
}
const browser = await chromium.launch({ channel: 'chromium', headless: true })
let issues = [],
  outputs = []
const pin = (selector, id, fraction, measure) => ({
  x: measure[selector].x + measure[selector].width * fraction,
  y: measure[selector].y + measure[selector].height * 0.5,
  id,
})
try {
  for (const [w, h, levels] of [
    [390, 844, [1, 41, 48, 50]],
    [812, 375, [50]],
  ]) {
    for (const level of levels) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        isMobile: true,
        hasTouch: true,
        offline: true,
      })
      const page = await ctx.newPage()
      page.on('pageerror', err => issues.push(err.message))
      await page.route(/^https?:/, route => {
        issues.push('External URL')
        return route.abort()
      })
      if (level > 1)
        await page.addInitScript(
          saved => localStorage.setItem('moonwheel.v2', saved),
          saves.get(level),
        )
      await page.goto(url + '?stage=' + level + '&play=1')
      if (issues.length) throw Error(issues[0])
      await page.waitForFunction(() => window.__moonwheelInspect !== undefined)
      const advance = (q, d = false) =>
        page.evaluate(
          ([q, d]) => {
            const s = window.__moonwheelInspect.advance(q, d)
            const hint = document.querySelector('#hint')
            return {
              cs: s.cs,
              clock: s.clock,
              touch: s.touch,
              screen: s.screen,
              keys: s.keys,
              steering: s.steering,
              auto: s.auto,
              level: s.level,
              awards: s.awards,
              flags: s.flags,
              falls: s.falls,
              bumps: s.bumps,
              result: s.result,
              error: s.error,
              phase: s.phase,
              hint: hint.hidden ? '' : hint.textContent,
              nextSlow: s.nextSlow,
              powers: s.powerCount,
              nearJump: s.nearJump,
              power: s.lastPower,
              charge: s.charge,
            }
          },
          [q, d],
        )
      const cdp = await ctx.newCDPSession(page)
      let s = await advance(0, true)
      assert.equal(s.level, level)
      assert.ok(s.auto && s.touch && s.screen === 'ride' && s.clock === 0)
      const boxes = {}
      for (const sel of ['#steer', '.brake', '.jump', '[data-key="16"]', '[data-key="32"]'])
        boxes[sel] = await page.locator(sel).boundingBox()
      const touch = (type, touchPoints) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
      const span = controls[level - 1]
      let events = 0,
        stamps = new Set(),
        hints = [],
        held = false
      for (const [n, b] of span.actions) {
        // Change both thumbs between ticks. A thumb can slide from Lean
        // into Jump or from Steer onto Brake without releasing its upper control.
        if (held) {
          await touch('touchEnd', [])
          events++
        }
        const fingers = [],
          end = []
        const steer = b & 4 ? -1 : b & 8 ? 1 : 0
        const lean = b & 16 ? -1 : b & 32 ? 1 : 0
        if (steer || b & 2) {
          const begin = steer
            ? pin('#steer', 1, steer > 0 ? 0.95 : 0.05, boxes)
            : pin('.brake', 1, 0.5, boxes)
          fingers.push(begin)
          end.push(steer && b & 2 ? { ...begin, y: pin('.brake', 1, 0.5, boxes).y } : begin)
        }
        if (lean || b & 64) {
          const begin = pin(
            lean < 0 ? '[data-key="16"]' : lean > 0 ? '[data-key="32"]' : '.jump',
            2,
            0.5,
            boxes,
          )
          fingers.push(begin)
          end.push(lean && b & 64 ? pin('.jump', 2, 0.5, boxes) : begin)
        }
        held = !!fingers.length
        if (held) {
          await touch('touchStart', fingers)
          events++
        }
        if (end.some((p, i) => p !== fingers[i])) {
          await touch('touchMove', end)
          events++
        }
        s = await advance(n)
        if (s.phase === 0) {
          assert.equal(s.steering, steer, JSON.stringify({ b, s }))
          assert.equal(s.keys, (b & ~12) | 1, JSON.stringify({ b, s }))
        }
        if (s.hint && !hints.includes(s.hint)) hints.push(s.hint)
        const label =
          s.nextSlow < 7 && s.nextSlow >= 0
            ? 'brake'
            : s.charge > 0.7
              ? 'hold'
              : s.power && !stamps.has('charm-' + s.power)
                ? 'charm-' + s.power
                : ''
        if (label && !stamps.has(label) && s.phase === 0) {
          stamps.add(label)
          await advance(0, true)
          const clipped = await page.evaluate(() => {
            let r = document.querySelector('#hint').getBoundingClientRect()
            return (
              r.width > 0 &&
              (r.left < -0.75 || r.right > innerWidth + 0.75 || r.top < 0 || r.bottom > innerHeight)
            )
          })
          assert.equal(clipped, false)
          await page.screenshot({
            path: output + '/' + w + '-' + level + '-' + label + '.jpg',
            quality: 94,
          })
        }
      }
      if (held) {
        await touch('touchEnd', [])
        events++
      }
      s = await advance(0, true)
      assert.equal(s.error, 0)
      assert.equal(s.phase, 2, JSON.stringify(s))
      assert.equal(s.result, span.ticks)
      assert.equal(s.falls + s.bumps, 0)
      assert.equal(s.awards, 7)
      outputs.push({
        w,
        h,
        level,
        events,
        result: s.result,
        awards: s.awards,
        flags: s.flags,
        powers: s.powers,
        hints,
      })
      console.log(w, h, level, events, s.result, s.awards)
      await ctx.close()
    }
  }
  assert.deepEqual(issues, [])
  await writeFile(output + '/results.json', JSON.stringify({ issues, outputs }, null, 2))
} finally {
  await browser.close()
}
