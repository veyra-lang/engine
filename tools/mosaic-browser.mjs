import { mosaic } from './mosaic.mjs'
import { openMosaic, checkFrame, playMosaic } from './lib/mosaic-play.mjs'
import { start, slide, solved, solutions } from '../tests/mosaic-fixture.mjs'
import { levels } from '../examples/mosaic/search.mjs'
import { resolve, join } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/mosaic-'))
const path = join(dir, 'index.html')
await mosaic(path)
const report = []
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(
    engine === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const name = engine.name()
    const { page, close } = await openMosaic(name, browser, path)
    const viewports = []
    const widths = [
      [320, 568],
      [390, 844],
      [430, 740],
      [412, 915],
      [680, 720],
      [568, 320],
      [640, 360],
      [768, 1024],
      [844, 390],
      [740, 567],
      [744, 574],
      [900, 720],
      [1024, 600],
      [1280, 720],
      [1360, 860],
    ]
    await page.evaluate(() => document.fonts.ready.then(() => true))
    for (const [width, height] of widths) {
      await page.setViewportSize({ width, height })
      const bad = await page.evaluate(() => {
        const bad = []
        if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('overflow')
        for (const el of document.querySelectorAll('button:not([hidden]),#goal,#canvas')) {
          if (!el.offsetWidth || !el.offsetHeight) continue
          const { left, top, right, bottom, width, height } = el.getBoundingClientRect()
          if (left < -0.1 || top < -0.1 || right > innerWidth + 1 || bottom > innerHeight + 1)
            bad.push([el.id || el.title, 'edge', left, top, right, bottom])
          if (el.tagName === 'BUTTON') {
            const mid = document.elementFromPoint(left + width / 2, top + height / 2)
            if (!el.contains(mid) || width < 24 || height < 24)
              bad.push([el.id || el.title, 'cover', width, height])
          }
        }
        return bad
      })
      await page.screenshot({ path: join(dir, name + width + '.png') })
      if (bad.length) console.log(name, width, bad)
      viewports.push({ width, height, bad })
    }
    await page.evaluate(axe)
    async function issues() {
      const list = await page.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          })
        ).violations.map(x => [x.id, x.nodes[0].target, x.nodes[0].failureSummary.slice(0, 165)]),
      )
      if (list.length) console.log(name, list)
      return list.length
    }
    const audits = [await issues()]
    await page.locator('#help').click()
    await page.locator('dialog[open]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('#hint').click()
    const tip = await page.locator('[data-move].show').getAttribute('data-move')
    assert.equal(+tip, solutions[0][0])
    const original = start(levels[0]),
      after = slide(original, +tip)
    await page.keyboard.press('2')
    await page.keyboard.press('ArrowUp')
    await checkFrame(page, after)
    await page.keyboard.press('z')
    await checkFrame(page, original)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const rect = await page.locator('#cells').boundingBox()
    const x = rect.x + rect.width * 0.375,
      y = rect.y + rect.height * 0.8
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 80, { steps: 6 })
    await page.mouse.up()
    await checkFrame(page, after)
    await page.locator('[data-move="4"]').click()
    await checkFrame(page, solved)
    audits.push(await issues())
    await page.screenshot({ path: join(dir, name + '-win.png') })
    await page.locator('#undo').click()
    await checkFrame(page, after)
    await page.locator('#again').click()
    await checkFrame(page, original)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const played = await playMosaic(page)
    await close()
    const flat = await openMosaic(name, browser, path, { flat: true, width: 320, height: 568 })
    await playMosaic(flat.page, { all: false, flat: true })
    await flat.close()
    report.push({
      browser: name,
      version: browser.version(),
      viewports,
      played,
      audits,
      flat: true,
      swipe: true,
      keyboard: true,
    })
    console.log(name, played, audits)
  } finally {
    await browser.close()
  }
}
for (const entry of report) {
  assert.deepEqual(entry.audits, [0, 0])
  assert.ok(entry.viewports.every(v => !v.bad.length))
}
if (values.out) writeFileSync(values.out, JSON.stringify(report, null, 2) + '\n')
