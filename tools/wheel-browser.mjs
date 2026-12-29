import { chromium } from 'playwright-core'
import { buildWheel } from '../web/wheel/build.mjs'
import { tour } from './wheel-routes.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const directory = resolve(process.argv[2] || '.tmp/wheel28/acceptance')
const root = resolve(process.argv[3] || '.')
await mkdir(directory, { recursive: true })
const normal = await buildWheel(join(directory, 'shipping'), { root })
const test = await buildWheel(join(directory, 'local'), { root, inspect: true })
assert.ok(!normal.html.includes('__moonwheelInspect'))
assert.ok(test.html.includes('__moonwheelInspect'))
const browser = await chromium.launch({
  channel: 'chromium',
  headless: true,
  ...(process.platform === 'darwin' ? { args: ['--use-angle=metal'] } : {}),
})
const problems = [],
  report = { bytes: normal.bytes, wasm: normal.wasm, routes: [], views: [], looks: [] }
const routePlans = tour()
const codes = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'Space']
function file(plain = false) {
  return pathToFileURL(join(directory, plain ? 'shipping' : 'local', 'wheel/index.html')).href
}
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
async function makePage(ctx) {
  const p = await ctx.newPage()
  p.on('console', message => {
    if (message.type() === 'error') problems.push(message.text().slice(-570))
  })
  p.on('pageerror', error => problems.push(error.message.slice(-570)))
  await p.route(/^https?:/, route => {
    problems.push('Unexpected request')
    return route.abort()
  })
  return p
}
async function load(page, query = '', plain = false) {
  await page.goto(file(plain) + query)
  if (problems.length) throw Error(problems[0])
  if (plain) await page.waitForSelector('#welcome:not([hidden])')
  else await page.waitForFunction(() => window.__moonwheelInspect !== undefined)
}
const tick = (page, n = 0, paint = false) =>
  page.evaluate(([q, r]) => window.__moonwheelInspect.advance(q, r), [n, paint])
async function snap(page, name, ticks = 0) {
  const vm = await tick(page, ticks, true)
  assert.equal(vm.error, 0, name)
  const bad = await page.evaluate(() => {
    const outside = []
    for (const node of document.querySelectorAll('button,#steer,.watch,.speed,.dial,h1')) {
      const box = node.getBoundingClientRect()
      if (box.width === 0 || box.height === 0) continue
      if (
        box.left < -0.75 ||
        box.top < -0.75 ||
        box.right > innerWidth + 0.75 ||
        box.bottom > innerHeight + 0.75
      )
        outside.push(node.id || node.tagName)
    }
    return outside
  })
  if (bad.length) throw Error('Control outside ' + name + ' · ' + bad.join(', '))
  await page.screenshot({ path: join(directory, name + '.jpg'), quality: 94 })
  report.views.push({
    name,
    width: vm.width,
    height: vm.height,
    draws: vm.draws,
    triangles: vm.triangles,
  })
  return vm
}
async function play(page, route) {
  await load(page, '?stage=' + route.id)
  const finish = await page.evaluate(
    ({ route, codes }) => {
      const sim = window.__moonwheelInspect
      let previous = 0
      const press = mask => {
        for (let bit = 0; bit < codes.length; bit++)
          if ((mask ^ previous) & (1 << bit)) {
            const down = !!(mask & (1 << bit))
            document.body.dispatchEvent(
              new KeyboardEvent(down ? 'keydown' : 'keyup', {
                code: codes[bit],
                cancelable: true,
                bubbles: true,
              }),
            )
          }
        previous = mask
      }
      for (const [ticks, buttons] of route.actions) {
        press(buttons)
        sim.advance(ticks)
      }
      press(0)
      return sim.snapshot()
    },
    { route, codes },
  )
  assert.equal(finish.phase, 2)
  assert.equal(finish.result, route.ticks)
  assert.equal(finish.awards, 7)
  assert.equal(finish.skipPath, route.short)
  assert.equal(finish.falls + finish.bumps, 0)
  const final = await snap(page, 'delivered-' + route.id + (route.short ? '-shortcut' : ''), 351)
  assert.equal(final.screen, 'finish')
  assert.equal(final.rows[route.id - 1].stamps, 7)
  assert.ok(final.lastReceipt.pay >= final.pocket && final.pocket > 0)
  assert.equal(final.scenicFault, false)
  report.routes.push([route.id, route.short, finish.result, finish.crumbs, finish.awards])
}
try {
  const page = await makePage(context)
  await load(page)
  await snap(page, 'title')
  await page.keyboard.down('w')
  const novice = await snap(page, 'market', 282)
  assert.equal(novice.crumbs, 1)
  await page.keyboard.down('s')
  const parked = await tick(page, 93)
  assert.ok(parked.pace < 0.1)
  await page.keyboard.up('s')
  await page.keyboard.press('Escape')
  assert.ok((await tick(page, 78)).held)
  assert.equal((await tick(page, 99)).clock, parked.clock)
  await snap(page, 'pause')
  await page.keyboard.up('w')
  await page.keyboard.press('Escape')
  // DOM dialogs restore focus to the button that opened them. Riding
  // must still jump on Space after closing Pause by mouse or keyboard.
  await page.click('#pause')
  await page.click('#close')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'game')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pause')
  await page.keyboard.press('Space')
  assert.ok((await tick(page, 5)).held)
  await page.click('[data-act=resume]')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'game')
  await page.keyboard.down('w')
  let run = await tick(page, 1500)
  while (run.cs < 100.15 && run.clock < 2610) run = await tick(page, 3)
  assert.ok(run.cs >= 100.15 && run.cs < 100.5 && run.grounded)
  await page.keyboard.down('Space')
  const tuck = await tick(page, 7)
  assert.ok(tuck.grounded && tuck.crouch > 0.46)
  const airborne = await snap(page, 'manual-leap', 41)
  assert.ok(airborne.cy > run.cy + 0.85 && !airborne.grounded && airborne.rolling > run.rolling)
  await page.keyboard.up('Space')
  const clear = await tick(page, 810, true)
  assert.equal(clear.phase, 2)
  assert.equal(clear.falls, 0)
  await page.keyboard.up('w')
  await snap(page, 'first-delivery')
  for (const route of routePlans) await play(page, route)
  console.log('All 56 complete route replays and a manual market jump passed')
  await load(page, '?stage=1')
  await page.click('#outfit')
  await snap(page, 'wardrobe')
  for (let baker = 0; baker < 4; baker++) {
    await page.click('#allLooks')
    await page.click('#bakers [data-variant="' + baker + '"]')
    await page.click('#allRounds')
    for (let cheese = 0; cheese < 4; cheese++) {
      await page.click('#rounds [data-variant="' + cheese + '"]')
      const result = await tick(page, 34, true)
      assert.deepEqual(result.look, { baker, cheese })
      assert.equal(result.error, 0)
      report.looks.push([baker, cheese])
      if (baker === cheese) {
        await snap(page, 'kit-' + baker)
        await page.click('#heart')
      }
    }
  }
  await page.click('#starred')
  assert.equal(await page.locator('#savedLooks button').count(), 4)
  await snap(page, 'favorites')
  await page.click('#savedLooks [data-pair="41"]')
  await page.click('#wear')
  await page.reload()
  assert.deepEqual((await tick(page)).look, { baker: 1, cheese: 1 })
  assert.ok((await tick(page)).rows.every(r => r.stamps === 7))
  await page.click('#outfit')
  await page.keyboard.press('ArrowRight')
  assert.equal((await tick(page)).look.baker, 2)
  await page.keyboard.press('Escape')
  assert.equal((await tick(page)).look.baker, 1)
  await load(page, '?stage=4#look=12')
  assert.deepEqual((await tick(page)).look, { baker: 1, cheese: 2 })
  await page.click('#outfit')
  await page.click('#defaultKit')
  await page.click('#wear')
  await page.reload()
  assert.deepEqual((await tick(page)).look, { baker: 0, cheese: 0 })
  for (const profile of ['fast', 'sharp', 'auto']) {
    await page.click('#prefs')
    await page.selectOption('[data-field=quality]', profile)
    assert.equal((await tick(page)).policy, profile)
    await page.keyboard.press('Escape')
    await snap(page, 'quality-' + profile)
  }
  console.log('Sixteen look pairs, favorite persistence and display profiles passed')
  for (let n = 1; n <= 4; n++) {
    await load(page, '?cover=1&stage=' + n)
    assert.equal((await tick(page)).screen, 'preview')
    await snap(page, 'cover-' + n)
    await snap(page, 'ride-' + n, 641)
    await snap(page, 'later-' + n, 930)
    assert.equal((await tick(page, 4000)).screen, 'preview')
  }
  for (const [width, height, tag] of [
    [320, 568, 'tiny'],
    [390, 844, 'phone'],
    [812, 375, 'wide'],
    [768, 1024, 'pad'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: tag === 'phone' ? 2 : 1,
      hasTouch: true,
      isMobile: true,
    })
    const mobile = await makePage(ctx)
    await load(mobile, '?stage=2#look=03')
    await snap(mobile, tag)
    await mobile.tap('#outfit')
    await snap(mobile, tag + '-wear')
    await mobile.tap('#wear')
    await mobile.tap('#go')
    const start = await snap(mobile, tag + '-drive', 157)
    assert.ok(start.touch && start.auto && start.vs > 4)
    const cdp = await ctx.newCDPSession(mobile)
    const point = async (selector, id, fraction = 0.5) => {
      const box = await mobile.locator(selector).boundingBox()
      return { id, x: box.x + fraction * box.width, y: box.y + box.height * 0.5 }
    }
    const a = await point('#steer', 1, 0.29),
      b = await point('.jump', 2)
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await touch('touchStart', [a, b])
    const air = await tick(mobile, 24, true)
    assert.ok(air.steering < 0 && !air.grounded && air.vx < 0)
    await touch('touchEnd', [])
    assert.equal((await tick(mobile)).steering, 0)
    await tick(mobile, 90)
    await touch('touchStart', [await point('.brake', 3)])
    assert.ok((await tick(mobile, 60)).pace < 0.12)
    await touch('touchEnd', [])
    await mobile.tap('#pause')
    await snap(mobile, tag + '-paused')
    await mobile.tap('[data-act=retry]')
    const ready = await tick(mobile, 83)
    assert.ok(ready.vs > 2 && ready.falls === 1)
    await ctx.close()
  }
  const blocked = await makePage(context)
  await blocked.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw Error('Storage disabled')
      },
    }),
  )
  await load(blocked, '?stage=1#look=zz')
  assert.deepEqual((await tick(blocked)).look, { baker: 0, cheese: 0 })
  await blocked.click('#go')
  const takeoff = await tick(blocked, 2089)
  assert.ok(takeoff.nearJump < 1.5 && takeoff.nearJump > 1)
  await blocked.keyboard.press('Space')
  assert.equal((await tick(blocked, 1134)).phase, 2)
  const production = await makePage(context)
  await load(production, '?stage=1', true)
  await production.click('#go')
  await production.waitForFunction(() => document.querySelector('#time').innerText !== '0.00')
  await production.keyboard.press('Escape')
  assert.ok(await production.locator('#dialog[data-card=pause]').isVisible())
  assert.equal(await production.evaluate(() => typeof window.__moonwheelInspect), 'undefined')
  assert.deepEqual(problems, [])
  await writeFile(join(directory, 'results.json'), JSON.stringify(report, null, 2))
  console.log(
    report.views.length +
      ' rendered frames · mobile steering, jump, brake, retry, storage failures, offline release passed',
  )
} finally {
  await browser.close()
  if (problems.length) console.error(problems.slice(0, 4))
}
