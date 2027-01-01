import { chromium, webkit } from 'playwright-core'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { startServer } from '../examples/rooms/server.mjs'
import { racePage, rules } from './rooms.mjs'
import { verifyMatch } from '@veyra-lang/engine/rollback'
import assert from 'node:assert/strict'

mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/duel-'))
console.log(dir)
const local = join(dir, 'race.html')
await racePage(local)
const finishes = []
const server = await startServer({ onFinish: r => finishes.push(r) })
const all = []
const windows = [],
  errors = []
const wait = (p, state) => p.locator('body[data-mode=' + state + ']').waitFor({ timeout: 36000 })
const click = (w, key) => w.p.locator('#' + key).click()
const soon = (w, time) =>
  w.p.waitForFunction(t => +document.querySelector('#tick').dataset.value >= t, time, {
    timeout: 10500,
  })
const screenshot = (w, key) =>
  w.p.screenshot({ path: join(dir, w.tag + '-' + key + '.png'), fullPage: true })
try {
  for (const t of [chromium, webkit]) {
    const b = await t.launch(
      t === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
    )
    all.push(b)
    for (const offline of [false, true]) {
      const mobile = offline ? t === webkit : t === chromium
      const p = await b.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1310, height: 806 },
        hasTouch: true,
        reducedMotion: 'reduce',
        isMobile: mobile,
      })
      const tag = t.name() + (offline ? '-solo' : '-online')
      p.on('pageerror', e => {
        errors.push([tag, e.message])
        console.log(tag, e.message)
      })
      p.on('console', m => {
        if (m.type() === 'error') {
          errors.push([tag, m.text().slice(0, 130)])
          console.log(errors.at(-1))
        }
      })
      p.on('request', r => {
        if (!/^(data:|file:|blob:)/.test(r.url()) && (offline || !r.url().startsWith(server.url)))
          errors.push([tag, 'unexpected request'])
      })
      const w = { p, version: b.version(), browser: t.name(), offline, mobile, tag }
      windows.push(w)
      await p.goto(offline ? pathToFileURL(local).href : server.url)
      await wait(p, 'idle')
      await p.waitForTimeout(230)
      await screenshot(w, 'start')
    }
  }
  const [one, solo, two] = windows
  await click(one, 'start')
  await wait(one.p, 'waiting')
  await click(one, 'leave')
  await wait(one.p, 'idle')
  await one.p.waitForTimeout(90)
  assert.equal(server.stats.waiting, 0)
  await Promise.all(windows.map(w => click(w, 'start')))
  await Promise.all(windows.map(w => wait(w.p, 'playing')))
  await Promise.all(
    windows.map(async (w, i) => {
      const { p } = w
      await soon(w, 14 + i * 9)
      await p.tap('#shift')
      await soon(w, 62 + i * 8)
      await p.keyboard.press('Space')
      await soon(w, 104 + i * 16)
      await screenshot(w, 'race')
      await p.tap('#boost')
      await soon(w, 168 + i * 21)
      await p.keyboard.press('ArrowUp')
      await wait(p, 'done')
      await screenshot(w, 'result')
    }),
  )
  assert.equal(finishes.length, 1)
  const result = []
  for (const w of windows) {
    const { p } = w
    const [save] = await Promise.all([p.waitForEvent('download'), p.click('#save')])
    const replay = JSON.parse(readFileSync(await save.path()))
    if (!w.offline) assert.deepEqual(replay, finishes[0])
    const verified = verifyMatch(rules, replay)
    assert.equal(verified.tick, 1200)
    assert.equal(Number(await p.locator('body').getAttribute('data-result')), verified.hash)
    assert.equal(await p.textContent('#ahead'), '0')
    const corrections = Number((await p.textContent('#roll')).replace(/\s/g, ''))
    assert.ok(corrections > 0)
    const score = Array.from(verified.fields['moth.score'].subarray(0, 2))
    result.push({
      browser: w.browser,
      version: w.version,
      offline: w.offline,
      ticks: verified.tick,
      hash: verified.hash,
      corrections,
      score,
    })
    for (const [width, height] of [
      [320, 568],
      [844, 390],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(90)
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'narrow width',
      )
    }
  }
  assert.equal(server.stats.finished, 1)
  assert.equal(server.stats.active, 0)
  assert.equal(server.stats.waiting, 0)
  assert.deepEqual(errors, [])
  const proof = { server: server.stats, runs: result }
  console.log(JSON.stringify(proof))
  const k = process.argv.indexOf('--out')
  if (k > 0) writeFileSync(process.argv[k + 1], JSON.stringify(proof, null, 2) + '\n')
} catch (e) {
  for (const w of windows) console.log(w.tag, (await w.p.locator('body').innerText()).slice(-149))
  throw e
} finally {
  await server.close()
  for (const b of all) await b.close()
}
