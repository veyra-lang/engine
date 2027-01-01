import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { bundleGame } from '@veyra-lang/engine/cli'
const {
  values: { out },
} = parseArgs({ options: { out: { type: 'string' } } })
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/turns-'))
const target = join(dir, 'game.html')
writeFileSync(target, (await bundleGame('examples/dispatch')).html)
const url = pathToFileURL(target).href
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const reference = JSON.parse(readFileSync('examples/dispatch/replays/delivery.json'))
console.log(dir)
const results = []
for (const driver of [chromium, webkit]) {
  const b = await driver.launch(
    driver === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 1270, height: 840 },
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(8500)
    const errors = []
    p.on('pageerror', e => {
      errors.push(e.message)
      console.log('Page error', e.message)
    })
    p.on('request', r => {
      if (!/^(file|data|blob):/.test(r.url())) errors.push('outside request')
    })
    await p.addInitScript(() => {
      window.graphics = 0
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (...args) {
        if (args[0].startsWith('webg')) window.graphics++
        return get.apply(this, args)
      }
    })
    await p.goto(url + '#turns')
    const page = p.locator('#turnBoard')
    await page.waitFor()
    const info = () => page.evaluate(d => ({ ...d.dataset }))
    const shot = name => p.screenshot({ path: join(dir, driver.name() + '-' + name + '.png') })
    const press = k => p.keyboard.press(k)
    // Navigate the active UI with keyboard events only. On macOS,
    // WebKit can reserve Tab for text inputs, with Option+Tab for buttons.
    const focusTab = async target => {
      for (const key of driver === webkit ? ['Tab', 'Alt+Tab'] : ['Tab']) {
        for (let i = 0; i < 18; i++) {
          if (await target.evaluate(e => document.activeElement === e)) return
          await press(key)
        }
      }
      throw Error('Tab order did not reach ' + String(target))
    }
    const trigger = async button => {
      const el = p.locator('#' + button)
      assert.notEqual(await el.getAttribute('aria-disabled'), 'true', button)
      await focusTab(el)
      await press('Enter')
    }
    await shot('start')
    assert.equal(await p.locator('#dockPlan button').count(), 117)
    assert.equal(await p.locator('#dockPlan button[tabindex="0"]').count(), 1)
    assert.equal(await p.locator('#turnTitle').evaluate(e => e === document.activeElement), true)
    assert.equal(await p.locator('#view canvas').count(), 0)
    assert.equal(await p.evaluate(() => window.graphics), 0)
    await p.evaluate(axe)
    const audit = async () => {
      const failures = await p.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          })
        ).violations.map(e => [
          e.id,
          e.nodes.length,
          e.nodes[0].target,
          e.nodes[0].failureSummary.slice(0, 145),
        ]),
      )
      if (failures.length) console.log(failures)
      return failures.length
    }
    const issues = [await audit()]
    const start = await info()
    const buttons = p.locator('#dockPlan button')
    const moveTo = async cell => {
      await focusTab(p.locator('#dockPlan button[tabindex="0"]'))
      const current = +(await p.evaluate(() => document.activeElement.dataset.cell))
      const dx = (cell % 13) - (current % 13),
        dy = Math.floor(cell / 13) - Math.floor(current / 13)
      for (let i = 0; i < Math.abs(dx); i++) await press(dx > 0 ? 'ArrowRight' : 'ArrowLeft')
      for (let i = 0; i < Math.abs(dy); i++) await press(dy > 0 ? 'ArrowDown' : 'ArrowUp')
      assert.equal(await p.evaluate(() => +document.activeElement.dataset.cell), cell)
      await press('Enter')
    }
    await moveTo(79) // stored container
    assert.equal(await buttons.nth(79).getAttribute('aria-disabled'), 'true')
    assert.equal((await info()).tick, '0')
    await focusTab(p.locator('#dockPlan button[tabindex="0"]'))
    await press('Home')
    assert.equal(await p.evaluate(() => +document.activeElement.dataset.cell), 104)
    for (const [cell, count] of [
      [0, 8],
      [116, 20],
      [58, 10],
      [12, 10],
    ]) {
      await moveTo(cell)
      await focusTab(p.locator('#keepGoing'))
      for (let k = 1; k < count; k++) await press('Enter')
      console.log(driver.name(), cell, JSON.stringify(await info()))
      if (cell === 0) {
        assert.equal((await info()).tick, '43')
        const saved = await info()
        await trigger('backMove')
        assert.equal((await info()).tick, '37')
        await trigger('nextMove')
        assert.deepEqual(await info(), saved)
        await shot('pickup')
      }
    }
    const done = await info()
    assert.equal(done.hash, reference.hash)
    assert.equal(+done.tick, reference.tick)
    assert.equal(+done.moves, reference.state.moves)
    assert.equal(done.result, 'won')
    assert.match(await p.locator('#turnStatus').innerText(), /доставлен/i)
    await shot('done')
    issues.push(await audit())
    await trigger('backMove')
    await trigger('waitMove')
    const branch = await info()
    assert.notEqual(branch.hash, done.hash)
    assert.equal(await p.locator('#nextMove').getAttribute('aria-disabled'), 'true')
    await trigger('clearRoute')
    assert.equal((await info()).hash, branch.hash)
    await trigger('clearRoute')
    assert.deepEqual(await info(), start)
    await trigger('turnLanguage')
    assert.equal(await p.locator('#turnTitle').innerText(), 'Turn-based delivery')
    await p.locator('[data-dest="0"]').tap()
    await p.locator('#keepGoing').tap()
    const small = await info()
    assert.equal(small.tick, '7')
    const widths = [320, 390, 568, 768, 1230]
    for (const width of widths) {
      await p.setViewportSize({ width, height: width === 568 ? 320 : 760 })
      await p.waitForTimeout(90)
      assert.ok(
        await page.evaluate(
          el =>
            el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        ),
        'turns overflow ' + width,
      )
      assert.equal((await info()).hash, small.hash)
      if (width === 320 || width === 390) {
        await page.evaluate(e => (e.scrollTop = 0))
        await shot('phone-' + width)
      }
    }
    await trigger('toScene')
    await p.locator('#view canvas').waitFor()
    await p.locator('#view[data-tile="78"]').waitFor()
    await trigger('showTurns')
    await page.waitFor()
    assert.deepEqual(await info(), small)
    assert.deepEqual(errors, [])
    const no = await b.newPage()
    no.setDefaultTimeout(9000)
    await no.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (...args) {
        if (args[0].startsWith('webg')) return null
        return get.apply(this, args)
      }
      Object.defineProperty(navigator, 'gpu', { value: undefined })
    })
    no.on('pageerror', e => errors.push(e.message))
    await no.goto(url)
    await no.locator('#noDevice').waitFor()
    await no.locator('[data-dest="0"]').click()
    assert.equal(await no.locator('#turnBoard').getAttribute('data-tick'), '1')
    assert.deepEqual(errors, [])
    console.log(driver.name(), 'axe', issues, 'verified no device and round trip')
    assert.deepEqual(issues, [0, 0])
    results.push({
      browser: driver.name(),
      version: b.version(),
      widths,
      turns: +done.turn,
      tick: +done.tick,
      moves: +done.moves,
      hash: done.hash,
      branch: branch.hash,
      cells: 117,
      violations: issues,
      keyboardOnly: true,
      graphicsAtStart: 0,
      restored: true,
      fallback: true,
    })
  } finally {
    await b.close()
  }
}
if (out) writeFileSync(out, JSON.stringify(results, null, 2) + '\n')
