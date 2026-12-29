import { chromium, webkit } from 'playwright-core'
import { buildWheel } from '../web/wheel/build.mjs'
import { motor, delivery } from './wheel-routes.mjs'
import { mkdirSync, writeFileSync as emit } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const driver = process.argv.includes('--webkit') ? webkit : chromium
const out = resolve('.tmp/frames', 'store-' + process.pid, driver.name())
mkdirSync(out, { recursive: true })
const game = await buildWheel(out, { inspect: true })
console.log(game.bytes, game.wasm)
const browser = await driver.launch({
  headless: true,
  ...(driver === chromium && process.platform === 'darwin'
    ? { channel: 'chromium', args: ['--use-angle=metal'] }
    : {}),
})
const vm = motor()
const route = delivery(vm, 1)
let errors = [],
  report = []
const file = pathToFileURL(join(out, 'wheel/index.html')).href
try {
  for (const [w, h] of process.argv.includes('--short')
    ? [
        [1280, 720],
        [390, 844],
      ]
    : [
        [1280, 720],
        [390, 844],
        [320, 568],
        [844, 390],
        [568, 320],
        [900, 750],
        [768, 1024],
        [360, 740],
      ]) {
    const touch = w < 840 || h < 500
    const p = await browser.newPage({
      viewport: { width: w, height: h },
      hasTouch: touch,
      reducedMotion: 'no-preference',
      deviceScaleFactor: 1,
    })
    p.on('pageerror', err => errors.push(err.message))
    p.on('console', e => {
      if (e.type() === 'error') errors.push(e.text().slice(-190))
    })
    p.setDefaultTimeout(5800)
    const $ = sel => p.locator(sel)
    const hit = sel => (touch ? $(sel).tap() : $(sel).click())
    const data = {}
    const tick = (n = 0) => p.evaluate(t => window.__moonwheelInspect.advance(t, true), n)
    async function snap(k, steps = 0) {
      const sim = await tick(steps)
      if (sim.error) throw Error('Graphics error on ' + k)
      await p.screenshot({ path: join(out, w + '-' + k + '.jpg'), quality: 94 })
      const { screen, level, wallet, owned, lastReceipt, awards, phase, bumps, falls, look } = sim
      const boxes = await p.evaluate(() => {
        let result = []
        const F = document.querySelector('dialog[open]') ?? document
        for (const node of F.querySelectorAll('button,#steer,.watch,.speed,.dial,h1')) {
          const r = node.getBoundingClientRect()
          if (!r.width || !r.height || node.closest('.routeBox, #savedLooks')) continue
          if (
            r.left < -0.75 ||
            r.top < -0.75 ||
            r.right > innerWidth + 0.75 ||
            r.bottom > innerHeight + 0.75
          )
            result.push(node.id || node.tagName)
        }
        return result
      })
      data[k] = {
        screen,
        level,
        wallet,
        owned,
        lastReceipt,
        awards,
        phase,
        bumps,
        falls,
        look,
        boxes,
      }
      assert.deepEqual(boxes, [], w + ' ' + k + ' controls')
      return sim
    }
    await p.goto(file)
    await p.evaluate(() => document.fonts.ready)
    await snap('menu')
    await hit('#outfit')
    assert.equal((await snap('shop')).screen, 'outfit')
    await hit('#bakers [data-variant="4"]')
    await hit('#allRounds')
    await hit('#rounds [data-variant="4"]')
    await hit('#heart')
    await snap('unowned', 24)
    assert.ok(await $('#wear').isDisabled())
    await hit('#nextShelf')
    await hit('#nextShelf')
    await hit('#nextShelf')
    await hit('#rounds [data-variant="39"]')
    await snap('last')
    await hit('#leaveKit')
    assert.deepEqual((await tick()).look, { baker: 0, cheese: 0 })
    await hit('#courses')
    await snap('map')
    await hit('[data-circuit="3"]')
    await snap('masters')
    await hit('[data-act="stage40"]')
    assert.equal((await snap('forty')).level, 40)
    await hit('#next')
    assert.equal((await tick()).level, 41)
    await hit('#courses')
    await hit('[data-circuit="4"]')
    await hit('[data-act="stage50"]')
    assert.equal((await snap('fifty')).level, 50)
    await hit('#next')
    assert.equal((await tick()).level, 1)
    await p.evaluate(actions => {
      let previous = 0
      const codes = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'Space']
      const press = mask => {
        for (let i = 0; i < 7; i++) {
          if ((mask ^ previous) & (1 << i))
            document.body.dispatchEvent(
              new KeyboardEvent(mask & (1 << i) ? 'keydown' : 'keyup', {
                code: codes[i],
                cancelable: true,
                bubbles: true,
              }),
            )
        }
        previous = mask
      }
      for (const [n, b] of actions) {
        press(b)
        window.__moonwheelInspect.advance(n)
      }
      press(0)
    }, route.actions)
    const result = await snap('finish', 365)
    assert.equal(result.phase, 2)
    assert.equal(result.awards, 7)
    assert.ok(result.wallet.coins >= 70)
    await hit('#winnings')
    await hit('#starred')
    await snap('favorite')
    await hit('#savedLooks button')
    await hit('#wear')
    await snap('confirm')
    await hit('#keepBrowsing')
    assert.equal((await tick()).wallet.coins, result.wallet.coins)
    await hit('#wear')
    await hit('#confirmBuy')
    await $('#go').waitFor()
    const bought = await snap('bought')
    assert.deepEqual(bought.look, { baker: 4, cheese: 4 })
    assert.equal(bought.owned, 10)
    assert.equal(bought.wallet.coins, result.wallet.coins - 56)
    await p.reload()
    assert.deepEqual((await tick()).look, bought.look)
    await hit('#rush')
    await hit('#go')
    const played = await snap('lost', 3000)
    assert.ok(played.held && played.falls === 1)
    await hit('[data-act=tour]')
    const restarted = await tick()
    assert.equal(restarted.rush, false)
    assert.equal(restarted.level, 1)
    assert.equal(restarted.falls, 0)
    console.log('passed', w, bought.wallet.coins, errors.length)
    report.push({ w, h, data })
    emit(join(out, 'log.json'), JSON.stringify({ errors, report }, null, 2))
    await p.close()
  }
} finally {
  emit(join(out, 'log.json'), JSON.stringify({ errors, report }, null, 2))
  await browser.close()
}
assert.deepEqual(errors, [])
console.log(driver.name(), report.length, 'shop layouts passed')
