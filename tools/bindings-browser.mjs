import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { bundleGame } from '@veyra-lang/engine/cli'
const {
  values: { out },
} = parseArgs({ options: { out: { type: 'string' } } })
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/bindings-'))
console.log(dir)
const file = join(dir, 'game.html')
writeFileSync(file, (await bundleGame('examples/dispatch')).html)
const results = []
for (const driver of [chromium, webkit]) {
  const browser = await driver.launch(
    driver === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const p = await browser.newPage({
      viewport: { width: 1210, height: 846 },
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(7400)
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('request', r => {
      if (!/^(file|data|blob):/.test(r.url())) errors.push('unexpected request')
    })
    await p.addInitScript(() => {
      window.testPad = {
        mapping: 'standard',
        connected: true,
        index: 0,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })),
      }
      window.polled = 0
      Object.defineProperty(navigator, 'getGamepads', {
        value: () => {
          window.polled++
          return [window.testPad]
        },
      })
    })
    await p.goto(pathToFileURL(file).href)
    const click = id => p.click('#' + id)
    const key = code => p.keyboard.press(code)
    const binding = (id, i = 0) => p.locator('[data-key="' + id + '-' + i + '"]')
    const action = async (id, value) => {
      await binding(id).click()
      await key(value)
    }
    const tick = async (ms = 0) =>
      p.evaluate(
        ms =>
          new Promise(resolve =>
            setTimeout(
              () => requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
              ms,
            ),
          ),
        ms,
      )
    const ready = async () => {
      await p.locator('body[data-ready=true]').waitFor()
      await tick()
    }
    const reached = async cell => p.locator('#view[data-goal="' + cell + '"]').waitFor()
    const shot = async name =>
      p.screenshot({ path: join(dir, driver.name() + '-' + name + '.png') })
    const pad = async button => {
      await p.evaluate(button => {
        window.testPad.buttons.forEach((b, i) => {
          b.pressed = button === i
          b.value = +b.pressed
        })
      }, button)
      await tick(10)
    }
    await ready()
    await click('help')
    await click('language')
    await click('changeKeys')
    assert.equal(await p.innerText('#remapTitle'), 'Controls')
    await action('up', 'ArrowDown')
    assert.equal(await binding('down').innerText(), '↑')
    assert.match(await p.innerText('#bindingNote'), /Swapped/)
    await click('discard')
    await click('language')
    await click('changeKeys')
    assert.equal(await binding('down').innerText(), '↓')
    await action('right', 'p')
    assert.match(await p.innerText('#bindingNote'), /меню/)
    await key('Escape')
    assert.equal(await binding('right').innerText(), '→')
    await action('up', 'i')
    assert.equal(await binding('up').innerText(), 'I')
    await shot('keyboard')
    const screens = [
      [320, 568],
      [390, 844],
      [568, 320],
      [768, 1024],
      [1280, 840],
    ]
    for (const [width, height] of screens) {
      await p.setViewportSize({ width, height })
      await tick()
      assert.ok(
        await p.evaluate(() => {
          const d = document.getElementById('bindings')
          return (
            d.scrollWidth <= d.clientWidth &&
            d.scrollHeight <= d.clientHeight + 1 &&
            document.documentElement.scrollWidth <= innerWidth
          )
        }),
        String(width),
      )
      if (width === 568) await shot('wide')
      if (width === 320) await shot('narrow')
    }
    await p.click('[data-mode=pad]')
    await binding('right').click()
    await tick(100)
    assert.ok(await p.evaluate(() => window.polled > 0))
    await pad(3)
    await pad(-1)
    assert.equal(await binding('right').innerText(), 'Y / △')
    await shot('pad')
    await click('saveControls')
    await click('close')
    await tick()
    await key('ArrowUp')
    await tick(90)
    await reached(104)
    await key('i')
    await reached(91)
    await click('reset')
    await tick()
    await pad(3)
    await pad(-1)
    await reached(105)
    await click('reset')
    await p.reload()
    await ready()
    await key('k')
    await p.locator('#bindings[open]').waitFor()
    const stored = (await binding('up').innerText()) === 'I'
    console.log(driver.name(), 'file storage', stored)
    if (driver === chromium) assert.ok(stored)
    await click('defaults')
    assert.equal(await binding('up').innerText(), '↑')
    await click('saveControls')
    await tick()
    await key('ArrowUp')
    await reached(91)
    await click('reset')
    await key('k')
    await action('up', 'i')
    await click('saveControls')
    await tick()
    await click('run')
    await p.waitForFunction(() => document.getElementById('seek').valueAsNumber > 2)
    await click('pause')
    await p.evaluate(() => {
      const track = document.querySelector('#seek')
      track.value = 283
      track.dispatchEvent(new Event('input'))
    })
    await p.locator('#view[data-mode=won]').waitFor()
    assert.equal(await p.innerText('#score'), '3 / 3')
    assert.equal(await p.innerText('#steps'), '48')
    const victory = await p.locator('#seek').inputValue()
    assert.equal(+victory, 283)
    assert.deepEqual(errors, [])
    results.push({
      browser: driver.name(),
      version: browser.version(),
      stored,
      keyboard: 91,
      gamepad: 105,
      swapped: true,
      cancelled: true,
      reset: true,
      languages: ['ru', 'en'],
      screens,
      victory: +victory,
      moves: 48,
    })
  } finally {
    await browser.close()
  }
}
if (out) writeFileSync(out, JSON.stringify(results, null, 2) + '\n')
