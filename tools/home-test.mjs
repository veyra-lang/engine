import { chromium, webkit } from 'playwright-core'
import { writeFileSync as write, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.argv.find(a => a.startsWith('http')) || 'http://127.0.0.1:4173/'
mkdirSync('.tmp/checks', { recursive: true })
const useWK = process.argv.includes('--webkit')
const driver = useWK ? webkit : chromium
const browser = await driver.launch({
  headless: true,
  ...(!useWK && process.platform === 'darwin'
    ? { channel: 'chromium', args: ['--use-angle=metal'] }
    : {}),
})
const errors = []
try {
  for (const [width, height, lang] of [
    [1440, 900, ''],
    [390, 844, ''],
    [320, 660, ''],
    [900, 740, ''],
  ]) {
    const mobile = width <= 815
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
      reducedMotion: 'no-preference',
    })
    p.setDefaultTimeout(7500)
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200))
    })
    p.on('response', r => {
      if (r.status() >= 400) errors.push([r.status(), r.url()])
    })
    const take = async name =>
      p.screenshot({ path: '.tmp/checks/' + driver.name() + '-' + width + '-' + name + '.png' })
    await p.goto(base + lang)
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(720)
    await take('cover')
    console.log(
      width,
      await p.locator('#cover').getAttribute('data-running'),
      await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]),
      errors,
    )
    await p.locator('#cover[data-running]').waitFor({ state: 'attached' })
    await p.locator('[data-mode=edit]').click()
    await p.locator('#cala.live').waitFor()
    await p.waitForTimeout(320)
    await take('edit')
    await p.locator('#return').click()
    await p.locator('#cala.live').waitFor({ state: 'hidden' })
    if ([390, 1440].includes(width)) {
      await p.locator('#build').scrollIntoViewIfNeeded()
      await p.locator('[data-recipe=garden]').click()
      await p.locator('#run').click()
      await p.waitForFunction(() => {
        const e = document.getElementById('status')
        return e.textContent === e.dataset.ready
      })
      await p.waitForTimeout(520)
      await take('garden')
      await p.locator('[data-recipe=canal]').click()
      await p.locator('#run').click()
      await p.waitForFunction(() => {
        const e = document.getElementById('status')
        return e.textContent === e.dataset.ready
      })
      await p.locator('[data-language=prompt]').click()
      await take('agent')
      // The sample game: twenty nights, three pictures and the game itself.
      await p.locator('#nights').scrollIntoViewIfNeeded()
      await p.locator('#nights-at').fill('40')
      assert.equal(await p.locator('#nights-time').textContent(), '0:40')
      assert.equal(await p.locator('#nights-play').textContent(), 'Play')
      // Later cards cover this one. Focus brings it back.
      await p.locator('[data-moment="2"]').focus()
      await p.locator('[data-moment="2"]').click()
      assert.ok(await p.locator('[data-shot="2"]').isVisible())
      assert.ok(await p.locator('[data-shot="0"]').isHidden())
      const films = p.locator('video[data-clip]')
      assert.equal(await films.count(), 4)
      for (const id of ['dawn', 'room', 'wheel', 'flight']) {
        const clip = p.locator('video[data-control="pause-' + id + '"]')
        const control = p.locator('#pause-' + id)
        await clip.evaluate(el => el.scrollIntoView({ block: 'center' }))
        await p.waitForFunction(
          id => {
            const v = document.querySelector('video[data-control="pause-' + id + '"]')
            return v.currentTime > 0 && !v.paused
          },
          id,
          { timeout: 15000 },
        )
        await take(id === 'room' ? 'light' : id)
        await control.click()
        assert.ok(await clip.evaluate(el => el.paused))
        await control.click()
        await p.waitForFunction(
          id => !document.querySelector('video[data-control="pause-' + id + '"]').paused,
          id,
        )
      }
    }
    await p.close()
  }
} finally {
  write('.tmp/checks/initial.json', JSON.stringify(errors))
  await browser.close()
}
assert.deepEqual(errors, [])
