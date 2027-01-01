import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { gallery } from '../research/landscape/gallery.mjs'
// Capture actual scenes rather than artwork carrying estimated numbers.
const dest = resolve(process.argv[2] ?? '..'),
  out = resolve(process.argv[3] ?? 'research/landscape/preview')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal'] })
try {
  for (const item of gallery) {
    if (process.argv[4] && item.id !== process.argv[4]) continue
    const [file, hash] = item.target.split('#')
    const p = await browser.newPage({
      viewport: { width: 1000, height: 625 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    })
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('request', r => {
      if (!/^(file:|blob:|data:)/.test(r.url())) errors.push('Nonlocal ' + r.url().slice(0, 60))
    })
    p.setDefaultTimeout(16000)
    await p.goto(pathToFileURL(resolve(dest, file)).href + (hash ? '#' + hash : ''))
    const selector =
      {
        beacon: '#world canvas',
        garden: 'body[data-primed=true]',
        mosaic: 'html[data-ready][data-renderer=webgl2]',
        model: '#canvas canvas',
        island: '#ui button',
        studio: '#workspace[data-ready=true]',
        flight: '#message[data-count]',
      }[item.id] ?? 'body[data-ready=true]'
    await p.locator(selector).first().waitFor()
    if (item.id === 'beacon') await p.locator('#loading').waitFor({ state: 'hidden' })
    if (item.id === 'dispatch') {
      await p.click('#run')
      await p.waitForFunction(() => document.querySelector('#seek').valueAsNumber > 3)
      await p.click('#pause')
      await p.locator('#seek').evaluate(el => {
        el.value = '133'
        el.dispatchEvent(new Event('input'))
      })
    }
    if (item.id === 'flight') await p.waitForTimeout(1250)
    await p.evaluate(() => document.fonts.ready.then(() => true))
    await p.waitForTimeout(430)
    const shot = await p.screenshot({ type: 'jpeg', quality: 84 })
    assert.ok(shot.length > 14000, 'blank ' + item.id)
    assert.deepEqual(errors, [])
    writeFileSync(resolve(out, item.id + '.jpg'), shot)
    console.log(item.id, shot.length)
    await p.close()
  }
} finally {
  await browser.close()
}
