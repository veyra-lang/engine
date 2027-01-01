import { chromium, webkit } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inspectMenu, menuRoute } from '@veyra-lang/engine/ui'
import assert from 'node:assert/strict'

mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/menu-'))
console.log(dir)
const file = join(dir, 'Veyra-Menu.html')
execFileSync(process.execPath, ['tools/menu.mjs', file])
const url = pathToFileURL(file).href
const outcomes = []
for (const t of [chromium, webkit]) {
  const browser = await t.launch(
    t === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  const errors = []
  try {
    const p = await browser.newPage({ viewport: { width: 1360, height: 810 }, hasTouch: true })
    p.setDefaultTimeout(7000)
    p.on('request', r => {
      if (!/^(file:|blob:|data:)/.test(r.url())) errors.push(r.url().slice(0, 50))
    })
    p.on('pageerror', e => {
      errors.push(e.message)
      console.log('error', e.message)
    })
    p.on('console', m => {
      if (m.type() === 'error') {
        errors.push(m.text().slice(0, 180))
        console.log('console', errors.at(-1))
      }
    })
    const screenshot = name =>
      p.screenshot({ path: join(dir, t.name() + '-' + name + '.png'), fullPage: true })
    const download = async id => {
      const [file] = await Promise.all([p.waitForEvent('download'), p.click('#' + id)])
      return readFileSync(await file.path())
    }
    const upload = buffer =>
      p.setInputFiles('#file', { name: 'example.json', mimeType: 'application/json', buffer })
    const item = id => p.locator('[data-item=' + id + ']')
    const name = p.getByLabel('Надпись', { exact: true })
    await p.goto(url)
    await p.locator('body[data-ready=true]').waitFor()
    await screenshot('desktop')
    const initial = await download('save')
    const base = inspectMenu(JSON.parse(initial.toString()))
    assert.deepEqual(menuRoute(base, ['play']), ['play'])
    await name.fill('Доставить груз')
    await name.press('Tab')
    await p.click('#pick')
    assert.equal(await p.locator('#icons button').count(), 80)
    await p.fill('#query', 'qwertyasdf')
    assert.equal(await p.locator('#icons button').count(), 0)
    await p.fill('#query', 'Самолет')
    assert.equal(await p.locator('#icons button').count(), 1)
    await p.click('#icons [data-icon="airplane-fill"]')
    await p.click('#up')
    const before = await download('save')
    const first = JSON.parse(before.toString()).pages[0].items[2]
    assert.deepEqual(
      [first.id, first.text, first.icon],
      ['play', 'Доставить груз', 'airplane-fill'],
    )
    await p.click('#undo')
    assert.equal(JSON.parse(await download('save')).pages[0].items[2].id, 'line')
    await p.click('#redo')
    assert.deepEqual(await download('save'), before)
    await p.click('#new')
    await p.locator('#page-name').fill('Уровни')
    await p.selectOption('#add', 'text')
    await name.fill('Из порта в город')
    await p.click('#save', { trial: true })
    const three = JSON.parse(await download('save'))
    assert.equal(three.pages[2].name, 'Уровни')
    assert.equal(three.pages[2].items[2].text, 'Из порта в город')
    await upload(Buffer.from('{"bad":"value"}'))
    await p.locator('#notice').filter({ hasText: 'не распознан' }).waitFor()
    assert.deepEqual(JSON.parse(await download('save')), three)
    const trap = structuredClone(base)
    for (const item of trap.pages[0].items) if (item.type === 'button') item.action = 'page:options'
    await upload(Buffer.from(JSON.stringify(trap)))
    await p.locator('#build:disabled').waitFor()
    await upload(before)
    await p.locator('#build:enabled').waitFor()
    assert.deepEqual(await download('save'), before)
    await p.click('#test')
    await item('settings').click()
    await item('bots').click()
    assert.equal(await item('bots').getAttribute('aria-checked'), 'false')
    await p.keyboard.press('Escape')
    assert.ok(await item('settings').evaluate(el => el === el.getRootNode().activeElement))
    await p.click('#test')
    await item('title').click()
    const title = 'Рейс 7 </script><b>Ключ</b>'
    await name.fill(title)
    await name.press('Tab')
    await p.click('#tall')
    await p.click('#wide')
    await p.click('#mode [data-tab=style]')
    await p.getByLabel('Положение', { exact: true }).selectOption('right')
    const game = await download('build')
    assert.ok(game.length > 100000)
    assert.ok(!game.includes(Buffer.from(title)))
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [768, 1024],
      [844, 390],
      [1024, 640],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(80)
      if (width < 855) {
        await p.tap('#tabs [data-tab=props]')
        await p.tap('#tabs [data-tab=list]')
        await p.tap('#tabs [data-tab=style]')
      }
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'overflow at ' + width,
      )
    }
    await upload(initial)
    await p.locator('#notice').filter({ hasText: 'Макет открыт' }).waitFor()
    await p.setViewportSize({ width: 390, height: 844 })
    await item('play').tap()
    await screenshot('mobile')
    const path = join(dir, t.name() + '-game.html')
    writeFileSync(path, game)
    await p.goto(pathToFileURL(path).href)
    await p.locator('#intro').waitFor()
    await screenshot('player')
    assert.equal(await item('title').textContent(), title)
    assert.equal(await item('title').locator('b').count(), 0)
    assert.equal(await item('play').textContent(), 'Доставить груз')
    const at = await p.locator('#view').getAttribute('data-tile')
    await p.keyboard.press('ArrowRight')
    await p.waitForTimeout(150)
    assert.equal(await p.locator('#view').getAttribute('data-tile'), at)
    await item('settings').tap()
    await item('speed').locator('input').press('Home')
    await item('hints').tap()
    await item('bots').tap()
    await item('back').tap()
    await item('play').tap()
    await p.locator('#intro').waitFor({ state: 'detached' })
    assert.ok(await p.locator('body[data-no-bots][data-no-hints]').count())
    await p.keyboard.press('m')
    await item('settings').click()
    assert.equal(await item('speed').locator('input').inputValue(), '25')
    await item('speed').locator('input').press('End')
    await item('back').tap()
    await item('show').tap()
    await p.locator('#view[data-mode=won]').waitFor({ timeout: 26000 })
    const ticks = Number(await p.inputValue('#seek'))
    assert.equal(ticks, 283)
    await p.click('#help')
    await p.click('#game-menu')
    await item('play').waitFor()
    await p.setViewportSize({ width: 844, height: 390 })
    await item('settings').click()
    await item('back').click()
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.deepEqual(errors, [])
    const record = {
      browser: t.name(),
      version: browser.version(),
      icons: 80,
      pages: three.pages.length,
      ticks,
      exportBytes: game.length,
      history: true,
      settings: true,
      keyboard: true,
      touch: true,
      blockedCycle: true,
    }
    outcomes.push(record)
    console.log(record)
  } finally {
    await browser.close()
  }
}
const where = process.argv.indexOf('--out')
if (where >= 0) writeFileSync(process.argv[where + 1], JSON.stringify(outcomes, null, 2) + '\n')
