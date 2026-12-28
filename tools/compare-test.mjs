import { chromium, webkit, firefox } from 'playwright-core'
import { readFileSync as read, mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { engines } from '../web/compare/catalog.mjs'
import { checkStudy } from './physics-study.mjs'
const driver = process.argv.includes('--webkit')
  ? webkit
  : process.argv.includes('--firefox')
    ? firefox
    : chromium
const root = process.argv.find(s => s.startsWith('http')) || 'http://127.0.0.1:4173/'
const dest = '.tmp/compare/' + driver.name() + '/'
mkdirSync(dest, { recursive: true })
const { rows } = checkStudy()
const browser = await driver.launch({ headless: true })
const errors = []
try {
  for (const width of [1440, 390, 320, 820, 850, 1024]) {
    const p = await browser.newPage({
      viewport: { width, height: width > 900 ? 960 : 844 },
      hasTouch: width < 600,
    })
    p.on('response', r => {
      if (r.status() >= 400) errors.push([r.status(), r.url()])
    })
    p.on('pageerror', err => errors.push(err.message))
    p.setDefaultTimeout(7500)
    const $ = s => p.locator(s)
    await p.goto(root + 'compare/')
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: dest + width + '-choices.png' })
    assert.equal(await $('h1').count(), 1)
    for (const group of ['Agent', 'World', '2D', 'Release', 'All']) {
      await $('[data-filter="' + group + '"]').click()
      assert.equal(
        await $('[data-topic]:visible').count(),
        engines.filter(x => x[0] === group || group === 'All').length,
      )
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
    }
    for (const { id, mode, values } of rows) {
      await $('[data-case="' + id + '"]').click()
      await $('[data-mode="' + mode + '"]').click()
      const active = $('[data-panel]:visible')
      assert.equal(await active.getAttribute('data-panel'), id + '-' + mode)
      assert.deepEqual(
        await active.locator('dt').allTextContents(),
        values.map(x => x.name),
      )
      assert.deepEqual(
        await active.locator('.bar b').allTextContents(),
        values.map(x => (x.ns / 1000).toFixed(3) + ' µs'),
      )
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
      if (id === 'impulses' && mode === 'web')
        await $('#time').screenshot({ path: dest + width + '-physics.png' })
    }
    await p.evaluate(read('node_modules/axe-core/axe.min.js', 'utf8'))
    const wcag = await p.evaluate(async () => {
      const r = await axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
      return r.violations.map(v => [v.id, v.nodes.slice(0, 4).map(n => n.target)])
    })
    if (wcag.length) errors.push([width, wcag])
    await p.close()
    console.log(width, driver.name(), engines.length, 'workflows, 6 measures and accessibility')
  }
} finally {
  await browser.close()
}
assert.deepEqual(errors, [])
