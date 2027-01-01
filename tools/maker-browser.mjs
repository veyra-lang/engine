import { chromium, webkit } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inspectMaterial } from '@veyra-lang/engine/material'
import assert from 'node:assert/strict'

mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/maker-'))
console.log(dir)
const file = join(dir, 'Veyra-Maker.html')
execFileSync(process.execPath, ['tools/maker.mjs', file])
const url = pathToFileURL(file).href
const outcomes = []
for (const t of [chromium, webkit]) {
  const browser = await t.launch(
    t === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  const errors = []
  try {
    async function fresh() {
      const p = await browser.newPage({ viewport: { width: 1360, height: 810 }, hasTouch: true })
      p.setDefaultTimeout(8000)
      p.on('request', r => {
        if (!r.url().startsWith(url) && !/^(blob:|data:)/.test(r.url()))
          errors.push(r.url().slice(0, 50))
      })
      p.on('pageerror', e => errors.push(e.message))
      p.on('console', m => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 180))
      })
      await p.goto(url)
      await p.locator('body[data-ready=true]').waitFor()
      await p.evaluate(() => document.fonts.ready.then(() => true))
      return p
    }
    let p = await fresh()
    const pick = (selector, value) => p.selectOption(selector, String(value))
    const current = () => p.inputValue('#choose')
    const screenshot = name =>
      p.screenshot({ path: join(dir, t.name() + '-' + name + '.png'), fullPage: true })
    const download = async id => {
      const [file] = await Promise.all([p.waitForEvent('download'), p.click('#' + id)])
      return readFileSync(await file.path())
    }
    const center = async selector => {
      const b = await p.locator(selector).boundingBox()
      return [b.x + b.width / 2, b.y + b.height / 2]
    }
    const upload = buffer =>
      p.setInputFiles('#file', { name: 'example.json', mimeType: 'application/json', buffer })
    await screenshot('initial')
    const backend = await p.textContent('#backend')
    const before = await download('snapshot')
    assert.equal(before.subarray(1, 4).toString(), 'PNG')
    assert.ok(before.length > 20000)
    const source = await download('save')
    const parsed = JSON.parse(source)
    assert.equal(inspectMaterial(parsed).active.length, 7)
    assert.equal(await current(), 'mist')
    await p.locator('#props input').first().press('ArrowRight')
    const moved = await download('snapshot')
    assert.notDeepEqual(moved, before)
    await p.click('#undo')
    assert.deepEqual(await download('save'), source)
    await p.click('#redo')
    assert.notDeepEqual(await download('save'), source)
    await p.click('#undo')
    await p.click('#copy')
    assert.equal(await p.locator('.node').count(), 8)
    await p.click('#delete')
    assert.equal(await p.locator('.node').count(), 7)
    await p.click('#fit')
    const dark = '.out[data-id=deep]',
      surface = '.socket[data-id=out][data-port=color]'
    const mouse = p.mouse
    await mouse.move(...(await center(dark)))
    await mouse.down()
    await mouse.move(...(await center(surface)), { steps: 12 })
    await mouse.up()
    assert.equal(await current(), 'out')
    const direct = JSON.parse(await download('save'))
    assert.equal(direct.nodes.find(n => n.id === 'out').inputs.color, 'deep')
    await p.click('#undo')
    await p.click('#fit')
    await p.click('.out[data-id=veins]')
    await p.click('.socket[data-id=grain][data-port=source]')
    assert.match(await p.innerText('#info'), /цикл/)
    assert.deepEqual(await download('save'), source)
    await p.click('.out[data-id=veins]')
    await p.click(surface)
    assert.match(await p.innerText('#info'), /цвет/)
    await p.click('#fit')
    const title = '.node[data-id=mist] .head'
    const [x, y] = await center(title)
    await mouse.move(x, y)
    await mouse.down()
    await mouse.move(x + 45, y + 19, { steps: 7 })
    await mouse.up()
    assert.notDeepEqual(await download('save'), source)
    await p.click('#undo')
    assert.deepEqual(await download('save'), source)
    await pick('#presets', 4)
    await pick('#add', 'gradient')
    const id = await current()
    await pick('#choose', 'out')
    await p.getByLabel('Связь · Металл', { exact: true }).selectOption(id)
    assert.match(await p.innerText('#count'), /3 из 3/)
    const own = await download('save')
    await pick('#presets', 3)
    await p.click('[data-form="2"]')
    await screenshot('ring')
    await p.click('#rotate')
    await p.waitForTimeout(120)
    await p.click('#rotate')
    await p.click('#reset')
    // A fresh context has neither the graph nor the previous undo history.
    await p.close()
    p = await fresh()
    assert.equal(await current(), 'mist')
    await upload(own)
    await p.locator('#name').filter({ hasText: 'Из файла' }).waitFor()
    assert.deepEqual(await download('save'), own)
    const bad = Buffer.from('{"version":1,"nodes":[{"id":"bad","type":"script"}]}')
    await upload(bad)
    await p.locator('#info').filter({ hasText: 'не распознан' }).waitFor()
    assert.deepEqual(await download('save'), own)
    await upload(Buffer.alloc(65537))
    await p.locator('#info').filter({ hasText: '64 КиБ' }).waitFor()
    assert.deepEqual(await download('save'), own)
    await pick('#presets', 0)
    await p.click('[data-form="0"]')
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [768, 1024],
      [844, 390],
      [1024, 640],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(100)
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'overflow at ' + width,
      )
      if (width <= 830) {
        await screenshot('mobile-' + width)
        await p.tap('#viewMap')
        await p.locator('#board').waitFor()
        assert.ok(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'diagram overflow at ' + width,
        )
        await p.tap('#plus')
        await p.tap('#fit')
        await p.tap('#viewMap')
      }
    }
    assert.deepEqual(errors, [])
    outcomes.push({
      browser: t.name(),
      version: browser.version(),
      backend,
      material: 'malachite',
      nodes: parsed.nodes.length,
      invalid: 4,
      roundTrip: true,
      undo: true,
      png: true,
      widths: [1360, 390, 320, 768, 844, 1024],
    })
    console.log(t.name(), backend, 'OK')
  } finally {
    await browser.close()
  }
}
const where = process.argv.indexOf('--out')
if (where >= 0) writeFileSync(process.argv[where + 1], JSON.stringify(outcomes, null, 2) + '\n')
