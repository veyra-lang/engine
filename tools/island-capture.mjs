import { chromium } from 'playwright-core'
import { resolve, join } from 'node:path'
import { mkdirSync, writeFileSync as write } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { buildIsland } from '../web/island/build.mjs'
import { recipes } from '../web/island/recipes.mjs'

// Capture the public bundle exactly as a user would open the local file.
const out = resolve('.tmp/island28/release')
const frames = resolve('.tmp/island28/press')
const { bytes, program, html } = await buildIsland(out)
assert.ok(!html.includes('window.cala='))
assert.ok(html.includes('Content-Security-Policy'))
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'darwin' ? { channel: 'chromium', args: ['--use-angle=metal'] } : {}),
})
const issues = []
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  })
  page.on('console', m => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 200))
  })
  page.on('pageerror', err => issues.push(err.message))
  const source = pathToFileURL(join(out, 'island/index.html')).href
  page.on('request', req => {
    if (![source, 'data:', 'blob:'].some(s => req.url().startsWith(s)))
      issues.push('External resource')
  })
  mkdirSync(frames, { recursive: true })
  const shots = []
  const open = async query => {
    await page.goto(source + '?' + query)
    await page.waitForFunction(
      () => document.body.dataset.mode && document.getElementById('cala').width > 800,
      null,
      { timeout: 16000 },
    )
    // The element id also creates a named browser property.
    assert.ok(await page.evaluate(() => window.cala === document.getElementById('cala')))
    await page.evaluate(() => document.fonts.ready)
  }
  const capture = async (id, wait = 230) => {
    await page.waitForTimeout(wait)
    const file = id + '.jpg'
    await page.screenshot({ path: join(frames, file), quality: 95 })
    shots.push({
      file,
      query: new URL(page.url()).search,
      mode: await page.locator('body').getAttribute('data-mode'),
    })
    console.log(id)
  }
  const click = s =>
    page
      .locator('[data-action="' + s + '"]')
      .first()
      .click({ timeout: 3000 })
  await open('quality=sharp')
  await capture('edit')
  await click('walk')
  await capture('walk')
  await page.keyboard.press('KeyE')
  await capture('pet', 515)
  await click('edit')
  await page.locator('#hours').fill('21.1')
  await capture('night')
  await open('cover=1&quality=sharp')
  await capture('cover')
  for (const { id } of recipes) {
    await open('detail=1&quality=sharp&recipe=' + id)
    await capture(id)
  }
  await open('recipe=garden&quality=sharp')
  await capture('garden-edit')
  await click('walk')
  await page.keyboard.press('KeyE')
  await capture('garden-pet', 515)
  assert.deepEqual(issues, [])
  write(
    join(frames, 'sources.json'),
    JSON.stringify(
      { bytes, program: program.length, viewport: [1920, 1080], shots, issues },
      null,
      2,
    ),
  )
} finally {
  await browser.close()
}
