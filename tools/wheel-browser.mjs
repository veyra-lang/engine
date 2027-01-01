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
    // The loading screen and the first delivery stamp both use .moon.
    // A leaked splash style can cover the receipt even on large screens.
    const row = document.getElementById('ribbons').getBoundingClientRect()
    for (const stamp of document.querySelectorAll('#ribbons .ribbon')) {
      const box = stamp.getBoundingClientRect()
      if (
        box.width &&
        (box.left < row.left - 1 ||
          box.right > row.right + 1 ||
          box.top < row.top - 1 ||
          box.bottom > row.bottom + 1)
      )
        outside.push(stamp.className)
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
async function tryGear(page) {
  for (const [index, name] of ['Classic', 'Parasol', 'Magnet', 'Flywheel'].entries()) {
    await load(page, '?stage=1&challenge=clean')
    await page.keyboard.press('g')
    await page.waitForSelector('dialog[open][data-card=equipment]')
    assert.equal(await page.locator('[data-equip]').count(), 4)
    if (!index) await snap(page, 'choose-gear')
    await page.click('[data-equip="' + index + '"]')
    assert.equal((await tick(page)).attachment, index)
    await load(page, '?stage=1&challenge=clean')
    assert.equal((await tick(page)).attachment, index)
    await page.click('#go')
    await tick(page, 111)
    if (index === 2) {
      const coin = await snap(page, 'gear-magnet', 36)
      assert.ok(coin.attracted > 0 || coin.gearActive)
      const later = await tick(page, 111)
      assert.ok(later.attracted > 0 && later.pocket >= later.attracted)
    } else if (index === 3 || !index) {
      await page.keyboard.down('e')
      let state = await tick(page, 80)
      for (let t = 0; t < 90 && !state.onFace; t++) state = await tick(page, 2)
      assert.ok(state.onFace && Math.abs(state.lean) > 1.5 && state.clean && state.rush)
      const flat = await snap(page, 'gear-' + name + '-flat', 10)
      await page.keyboard.up('e')
      const upright = await snap(page, 'gear-' + name + '-recovered', 155)
      assert.equal(upright.screen, 'ride')
      assert.equal(upright.held, false)
      assert.ok(upright.clean && !upright.side && upright.tips === 1 && upright.cs > flat.cs)
      assert.equal(upright.rescues, Number(index === 3))
    } else {
      await page.keyboard.down('Space')
      await tick(page, 31)
      await page.keyboard.up('Space')
      await tick(page, 8)
      await page.keyboard.down('s')
      const descent = await snap(page, 'gear-parasol', 48)
      assert.ok(descent.gearActive && !descent.grounded)
      const landed = await tick(page, 62)
      await page.keyboard.up('s')
      assert.ok(landed.grounded && landed.glideBest >= 30)
    }
  }
  await load(page, '?stage=1')
  await page.click('#gear')
  await page.click('[data-equip="0"]')
  console.log('Three devices, two recoveries in One life and a persistent choice passed')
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
  await tryGear(page)
  await load(page)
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
  while (run.nearJump > 4.7 && run.clock < 2610) run = await tick(page, 3)
  assert.ok(run.nearJump <= 4.7 && run.grounded)
  await page.keyboard.down('Space')
  let tuck = await tick(page, 44)
  assert.ok(tuck.grounded && tuck.crouch > 0.46 && tuck.charge > 0.5)
  while (tuck.nearJump > 1.32 && tuck.clock < run.clock + 100) tuck = await tick(page, 2)
  assert.ok(tuck.grounded)
  await snap(page, 'release-cue')
  assert.match(await page.locator('#hint').innerText(), /Release/)
  await page.keyboard.up('Space')
  const airborne = await snap(page, 'manual-leap', 41)
  assert.ok(airborne.cy > run.cy + 0.85 && !airborne.grounded && airborne.rolling > run.rolling)
  const clear = await tick(page, 810, true)
  assert.equal(clear.phase, 2)
  assert.equal(clear.falls, 0)
  await page.keyboard.up('w')
  await snap(page, 'first-delivery')
  for (const route of routePlans) await play(page, route)
  console.log(`All ${routePlans.length} complete route replays and a manual market jump passed`)
  await load(page, '?stage=6#look=0-19')
  assert.equal((await tick(page)).screen, 'outfit')
  const beforeLoan = await tick(page)
  await page.click('#testRide')
  const testRide = await snap(page, 'peppermint-ride', 105)
  assert.equal(testRide.screen, 'ride')
  assert.equal(testRide.look.cheese, 19)
  assert.ok(testRide.loan)
  assert.equal(testRide.owned, beforeLoan.owned)
  assert.deepEqual(testRide.wallet, beforeLoan.wallet)
  await page.keyboard.press('Escape')
  await page.click('[data-act=restart]')
  const owned = await tick(page)
  assert.equal(owned.loan, false)
  assert.equal(owned.look.cheese, 0)
  assert.equal(owned.owned, beforeLoan.owned)
  assert.deepEqual(owned.wallet, beforeLoan.wallet)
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
    const earned = report.routes.find(([id, short]) => id === 1 && !short)
    assert.ok(earned && earned[2] > 0)
    await mobile.addInitScript(best => {
      localStorage.setItem(
        'moonwheel.v2',
        JSON.stringify({ version: 2, rows: [{ best, rides: 1 }] }),
      )
    }, earned[2])
    await load(mobile, '?stage=2#look=03')
    assert.equal((await tick(mobile)).frontier, 2)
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
    const crouched = await tick(mobile, 24, true)
    assert.ok(
      crouched.steering < 0 && crouched.grounded && crouched.vx < 0 && crouched.charge > 0.3,
    )
    await touch('touchEnd', [])
    const air = await tick(mobile, 4, true)
    assert.ok(!air.grounded && air.vy > 0)
    assert.equal(air.steering, 0)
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
  // Read the same approaching lip that a player sees. The crest and
  // tailwind both change arrival time relative to the old flat course.
  let takeoff = await tick(blocked, 1500)
  while (takeoff.nearJump > 4.7 && takeoff.clock < 2610) takeoff = await tick(blocked, 3)
  assert.ok(takeoff.nearJump <= 4.7 && takeoff.grounded)
  await blocked.keyboard.down('Space')
  const press = takeoff.clock
  while (takeoff.nearJump > 1.32 && takeoff.clock < press + 100) takeoff = await tick(blocked, 2)
  assert.ok(takeoff.nearJump < 1.5 && takeoff.nearJump > 1)
  assert.ok(takeoff.grounded && takeoff.charge >= 0.5)
  await blocked.keyboard.up('Space')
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
