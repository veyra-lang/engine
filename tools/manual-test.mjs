// Check page-level behaviour in a real browser. The companion executable
// checks exercise the code copied out of the documentation.
import { chromium, webkit, firefox } from 'playwright-core'
import { readFileSync as read, mkdirSync, writeFileSync as write } from 'node:fs'
import { chapters } from '../web/manual/catalog.mjs'
import assert from 'node:assert/strict'
const driver = process.argv.includes('--webkit')
  ? webkit
  : process.argv.includes('--firefox')
    ? firefox
    : chromium
const base = process.argv.find(s => s.startsWith('http')) || 'http://127.0.0.1:4173/'
const dest = '.tmp/manual/' + driver.name() + '/'
mkdirSync(dest, { recursive: true })
const browser = await driver.launch({ headless: true })
const issues = [],
  results = []
try {
  for (const width of [1440, 390, 320, 900]) {
    const p = await browser.newPage({
      viewport: { width, height: width >= 900 ? 950 : 844 },
      hasTouch: width < 600,
    })
    const $ = s => p.locator(s)
    p.on('pageerror', err => issues.push([width, err.message]))
    p.on('response', resp => {
      if (resp.status() >= 400) issues.push([width, resp.status(), resp.url()])
    })
    await p.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async t => {
            window.lastCopy = t
          },
        },
        configurable: true,
      }),
    )
    p.setDefaultTimeout(7500)
    async function check(id) {
      await p.evaluate(() => document.fonts.ready)
      const result = await p.evaluate(() => ({
        width: document.body.scrollWidth,
        headings: document.querySelectorAll('h1').length,
        taskCount: document.querySelectorAll('.task').length,
        names: [...document.querySelectorAll('.task')].map(
          e => e.querySelector('summary').innerText,
        ),
        missing: [...document.querySelectorAll('a[href^="#"]')]
          .map(a => a.hash.slice(1))
          .filter(s => !document.getElementById(s)),
        images: [...document.images]
          .filter(el => el.complete && !el.naturalWidth)
          .map(el => el.src),
        broken: [...document.querySelectorAll('a')].filter(a => !a.textContent.trim() || !a.href)
          .length,
      }))
      results.push({ id, width, ...result })
      if (
        result.width > width + 1 ||
        result.missing.length ||
        result.broken ||
        result.images.length ||
        result.headings !== 1
      )
        issues.push([width, id, result])
      await p.screenshot({ path: dest + width + '-' + id + '.png' })
    }
    await p.goto(base + 'guide/')
    await check('index')
    assert.equal(await $('.topic').count(), chapters.length)
    await $('#find').fill('zz-unavailable-phrase')
    assert.equal(await $('.topic:visible').count(), 0)
    await $('#reset-filter').click()
    for (const [query, guide] of [
      ['worker', 'offscreen'],
      ['physics', 'wheel'],
      ['collision', 'character'],
      ['controller', 'studio'],
      ['undo', 'island'],
      ['image', 'assets'],
      ['replay', 'playtesting'],
      ['motion', 'motion'],
      ['agent', 'agents'],
      ['ao', 'lighting'],
      ['replay', 'compare'],
    ]) {
      await $('#find').fill(query)
      assert.equal(
        await $('.topic[href="' + guide + '.html"]:visible').count(),
        1,
        query + ' must find ' + guide,
      )
    }
    await $('#find').fill('camera')
    assert.ok((await $('.topic:visible').count()) >= 1)
    for (const { id } of chapters) {
      await p.goto(base + 'guide/' + id + '.html')
      await check(id)
      const task = $('.task').first()
      const expected = await task.locator('p').textContent()
      assert.ok(expected.length > 20)
      assert.equal(await task.evaluate(e => e.open), false)
      await task.locator('summary').click()
      await task.locator('.copy').click()
      assert.equal(await p.evaluate(() => window.lastCopy), expected)
      const code = $('.snippet').first()
      if (await code.count()) {
        await code.locator('.copy').click()
        assert.equal(
          await p.evaluate(() => window.lastCopy),
          await code.locator('code').textContent(),
        )
      }
      if (width === 1440 || width === 390) {
        await p.evaluate(read('node_modules/axe-core/axe.min.js', 'utf8'))
        const errors = await p.evaluate(async () => {
          const result = await axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          })
          return result.violations.map(r => [r.id, r.nodes.slice(0, 3).map(n => n.target)])
        })
        if (errors.length) issues.push([width, id, errors])
      }
    }
    await p.close()
    console.log(width, chapters.length, 'chapters', issues.length, 'issues')
  }
} finally {
  write(dest + 'report.json', JSON.stringify({ results, issues }, null, 2) + '\n')
  await browser.close()
}
assert.deepEqual(issues, [])
