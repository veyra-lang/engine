import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/beacon-'))
const file = join(folder, 'beacon.html')
execFileSync(process.execPath, ['tools/beacon.mjs', file], { stdio: 'inherit' })
const url = pathToFileURL(file).href
const out = []
const integer = s => Number(s.replace(/\s/g, ''))
for (const type of [chromium, webkit]) {
  const browser = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  const problems = []
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 840 },
      reducedMotion: 'reduce',
      hasTouch: true,
      deviceScaleFactor: 1,
    })
    page.setDefaultTimeout(15000)
    page.on('pageerror', e => problems.push(e.message))
    page.on('request', r => {
      if (!r.url().startsWith(url) && !r.url().startsWith('data:'))
        problems.push('unexpected request')
    })
    // The application only requests audio in response to a gesture.
    // Substitute a real offline graph to avoid opening an output device.
    await page.addInitScript(() => {
      window.__audioStats = { graphs: 0, starts: 0, stops: 0 }
      class Silent extends OfflineAudioContext {
        constructor() {
          super(2, 24000, 24000)
          window.__audioStats.graphs++
        }
        createBufferSource() {
          const s = super.createBufferSource()
          const start = s.start.bind(s),
            stop = s.stop.bind(s)
          s.start = (...args) => {
            window.__audioStats.starts++
            start(...args)
          }
          s.stop = (...args) => {
            window.__audioStats.stops++
            stop(...args)
          }
          return s
        }
        close() {
          return Promise.resolve()
        }
      }
      Object.defineProperty(globalThis, 'AudioContext', { value: Silent })
    })
    await page.goto(url)
    await page.locator('#loading').waitFor({ state: 'hidden' })
    const id = name => page.locator('#' + name)
    const shot = name =>
      page.screenshot({ path: join(folder, type.name() + '-' + name + '.jpg'), quality: 94 })
    assert.equal(await id('fps').textContent(), 'Пауза')
    const backend = (await id('api').textContent()).split('·')[0].trim()
    const grouped = integer(await id('calls').textContent())
    assert.ok(grouped > 0 && grouped < 85)
    await shot('view')
    await id('batch').click()
    await page.waitForFunction(
      () => document.querySelector('#calls').textContent.replace(/\s/g, '') > 2000,
    )
    const single = integer(await id('calls').textContent())
    assert.ok(single / grouped > 100)
    await id('batch').click()
    await id('measure').click()
    await page.locator('dialog[open] table').waitFor()
    const comparison = await id('details').innerText()
    const [originalTriangles, groupedTriangles] = (
      await page.locator('#details tbody tr').nth(1).locator('td').allTextContents()
    ).map(integer)
    assert.ok(originalTriangles > 100000 && groupedTriangles >= originalTriangles)
    const [changed, total, peak] = [
      ...comparison.matchAll(
        /Различия в цвете у ([\d\s]+) из ([\d\s]+) пикселей\. Максимальная разница в канале (\d+)/gu,
      ),
    ][0]
      .slice(1)
      .map(integer)
    assert.equal(total, await page.locator('#world canvas').evaluate(el => el.width * el.height))
    assert.ok(changed / total < 0.001, comparison)
    await id('close').click()
    await page.keyboard.press('2')
    await page.waitForTimeout(190)
    await shot('tower')
    await page.keyboard.press('4')
    await page.waitForTimeout(190)
    await shot('map')
    await id('reset').click()
    await page.waitForTimeout(210)
    const bounds = await id('world').boundingBox()
    await page.touchscreen.tap(bounds.width * 0.5, bounds.y + bounds.height * 0.765)
    await id('route').waitFor({ state: 'visible' })
    await id('route').click()
    await id('route').waitFor({ state: 'hidden' })
    await page.waitForFunction(() => /^\d/.test(document.getElementById('fps').textContent))
    assert.equal(await page.evaluate(() => window.__audioStats.graphs), 0)
    await id('sound').click()
    await page.waitForFunction(
      () => document.querySelector('#sound').getAttribute('aria-busy') === 'false',
    )
    assert.equal(await id('sound').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.evaluate(() => window.__audioStats.starts), 1)
    await page.keyboard.press('3')
    await id('pause').click()
    await id('sound').click()
    assert.equal(await id('sound').getAttribute('aria-pressed'), 'false')
    await page.waitForFunction(() => window.__audioStats.stops === 1)
    await id('closer').click()
    await id('away').click()
    await page.keyboard.press('ArrowLeft')
    await id('help').click()
    assert.equal(await id('title').textContent(), 'Управление')
    await page.keyboard.press('Escape')
    await id('reset').click()
    const sizes = [
      [390, 844],
      [320, 568],
      [711, 780],
      [768, 1024],
      [881, 690],
      [640, 360],
      [512, 330],
      [844, 390],
      [568, 320],
      [1440, 900],
    ]
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(140)
      const overflow = await page.evaluate(() => {
        const w = innerWidth,
          h = innerHeight
        const areas = [...document.querySelectorAll('button:not([hidden])')]
          .map(e => e.getBoundingClientRect())
          .filter(b => b.width > 0)
        return {
          wide: document.documentElement.scrollWidth > w,
          clipped: areas.some(b => b.left < 0 || b.top < 0 || b.bottom > h || b.right > w),
          overlap: areas.some((a, i) =>
            areas
              .slice(i + 1)
              .some(
                b =>
                  a.left < b.right - 1 &&
                  a.right > b.left + 1 &&
                  a.top < b.bottom - 1 &&
                  a.bottom > b.top + 1,
              ),
          ),
        }
      })
      if (width === 390 || width === 568) await shot(String(width))
      assert.ok(!Object.values(overflow).some(Boolean), JSON.stringify({ width, height, overflow }))
    }
    assert.deepEqual(problems, [])
    console.log(type.name(), backend, { single, grouped, changed, total, peak })
    out.push({
      browser: type.name(),
      version: browser.version(),
      backend,
      width: 1360,
      height: 840,
      dpr: 1,
      sizes,
      single,
      grouped,
      changed,
      total,
      peak,
      originalTriangles,
      groupedTriangles,
      comparison,
    })
  } finally {
    await browser.close()
  }
}
const arg = process.argv.indexOf('--out')
writeFileSync(
  arg > 0 ? process.argv[arg + 1] : join(folder, 'beacon.json'),
  JSON.stringify(out, null, 2) + '\n',
)
