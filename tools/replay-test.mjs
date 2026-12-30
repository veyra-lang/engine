import { chromium, webkit } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
const root = process.argv.find(arg => arg.startsWith('http')) || 'http://127.0.0.1:4173/'
const errors = []
mkdirSync('.tmp/checks', { recursive: true })
for (const d of [chromium, webkit]) {
  // Match the live home page check on macOS. Its WebGL cover shares
  // a main thread with the timeline. Keep the software path opt-in.
  const metal =
    d === chromium && process.platform === 'darwin' && !process.argv.includes('--software')
  const b = await d.launch({
    headless: true,
    ...(metal ? { channel: 'chromium', args: ['--use-angle=metal'] } : {}),
  })
  try {
    for (const width of [1440, 390, 320]) {
      const page = await b.newPage({
        viewport: { width, height: width > 600 ? 944 : 844 },
        hasTouch: width < 600,
      })
      page.on('pageerror', err => errors.push(err.message))
      page.setDefaultTimeout(8500)
      for (const slug of ['', 'guide/agents.html', 'guide/playtesting.html']) {
        await page.goto(root + slug)
        const scope = page.locator('.jump-study')
        await scope.scrollIntoViewIfNeeded()
        await page.evaluate(() => document.fonts.ready)
        for (const n of [58, 59, 90, 132, 133]) {
          await page.locator('[data-press="' + n + '"]').click()
          const mark = await page.locator('#jump-score').textContent()
          assert.equal(mark.startsWith('Won'), n >= 59 && n <= 132)
          if (n === 59 && !slug)
            await scope.screenshot({ path: '.tmp/checks/' + d.name() + '-' + width + '-jump.png' })
        }
        await page.locator('#jump-play').click()
        await page.waitForTimeout(100)
        await page.locator('#jump-play').click()
        assert.equal(await page.locator('#jump-play').textContent(), 'Replay')
        assert.equal(await page.evaluate(() => document.body.scrollWidth), width)
      }
      await page.close()
      console.log(width, d.name(), '3 timelines, 15 runs')
    }
  } finally {
    await b.close()
  }
}
assert.deepEqual(errors, [])
