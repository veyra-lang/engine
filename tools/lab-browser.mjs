// Verify the standalone laboratory with local files and real draw calls.
import { chromium, webkit } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
const args = process.argv.slice(2)
const studies = JSON.parse(readFileSync('research/scale/vehicle.json')).samples
mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/lab-'))
const file = join(folder, 'Veyra-Lab.html')
execFileSync(process.execPath, ['tools/lab.mjs', file])
const url = pathToFileURL(file).href
const result = []
for (const type of [chromium, webkit]) {
  const browser = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  const errors = []
  try {
    const p = await browser.newPage({
      viewport: { width: 1290, height: 820 },
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(16000)
    p.on('request', r => {
      if (!r.url().startsWith(url) && !r.url().startsWith('data:'))
        errors.push('Unexpected request')
    })
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 190))
    })
    const button = name => p.getByRole('button', { name, exact: true })
    const photo = async key =>
      p.screenshot({ path: join(folder, type.name() + '-' + key + '.png') })
    const read = async () =>
      p
        .locator('#metrics div')
        .evaluateAll(nodes =>
          Object.fromEntries(nodes.map(n => [n.firstChild.textContent, n.lastChild.textContent])),
        )
    const select = async name => {
      await p.click('a[href="#' + name + '"]')
      await p.locator('body[data-ready=true][data-scene="' + name + '"]').waitFor()
      await p.waitForTimeout(110)
    }
    await p.goto(url)
    await p.locator('body[data-ready=true]').waitFor()
    const before = await read()
    const stats = await p.locator('#stats').textContent()
    assert.equal(before['Гауссианы'].replace(/\s/g, ''), '65536')
    assert.ok(stats.replace(/\s/g, '').startsWith('1выз.·131072'))
    await photo('cloud')
    await p.click('#in')
    await p.waitForTimeout(100)
    assert.equal((await read())['Сортировки'], before['Сортировки'])
    await p.click('#spin')
    await p.waitForFunction(
      () => Number(document.querySelector('#metrics div:last-child dd').textContent) > 3,
    )
    await p.click('#spin')
    const load = async (name, buffer) => {
      await p.locator('#file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer })
    }
    await load('bad.splat', Buffer.alloc(13))
    await p.locator('#message').filter({ hasText: 'не распознан' }).waitFor()
    assert.equal(await p.locator('#title').textContent(), 'Медуза')
    const raw = Buffer.alloc(32)
    for (let j = 3; j < 6; j++) raw.writeFloatLE(0.25, j * 4)
    raw.set([255, 70, 90, 255, 255, 128, 128, 128], 24)
    await load('small.splat', raw)
    await p.locator('#title').filter({ hasText: 'small.splat' }).waitFor()
    assert.equal((await read())['Гауссианы'], '1')
    await p.click('#back')
    await select('cloth')
    assert.equal((await read())['Частицы'], '625')
    await p.focus('#load')
    await p.keyboard.press('End')
    await p.waitForFunction(
      () => +document.querySelector('#metrics div:nth-child(3) dd').textContent > 96,
    )
    await p.click('#release')
    await p.waitForTimeout(650)
    await p.click('#pause')
    assert.equal(await p.locator('#release').textContent(), 'Закрепить заново')
    const cloth = await read()
    await photo('cloth')
    await p.click('#release')
    await select('vehicle')
    await photo('vehicle')
    const stops = []
    for (const [name, friction] of [
      ['Сухо', 1],
      ['Мокро', 0.5],
      ['Лёд', 0.12],
    ]) {
      await button(name).click()
      await p.click('#brake')
      await button('Повторить замер').waitFor({ timeout: 23000 })
      const v = await read()
      const expected = studies.find(t => t.hz === 60 && t.friction === friction)
      const distance = parseFloat(v['Пройдено'].replace(',', '.'))
      assert.ok(Math.abs(expected.distance - distance) < 0.006, friction + ' / ' + distance)
      stops.push({ name, distance })
    }
    await select('impact')
    const hits = []
    await photo('arch')
    for (const [aim, target] of [
      ['Справа', 'Правая стойка'],
      ['Проём', 'Прошёл насквозь'],
      ['Слева', 'Левая стойка'],
    ]) {
      await button(aim).click()
      await p.click('#launch')
      await button('Повторить удар').waitFor({ timeout: 14000 })
      const v = await read()
      assert.equal(v['Первое касание'], target)
      const speed = parseFloat(v['Пик вращения'].replace(',', '.'))
      assert.ok(aim === 'Проём' ? speed === 0 : speed > 2)
      hits.push({ aim, target, speed })
    }
    await select('light')
    // Switch twice during calculation. A stale map must not publish.
    await button('Бирюза').click()
    await button('Коралл').click()
    const done = () =>
      p
        .locator('#metrics dd')
        .filter({ hasText: /^100%$/ })
        .waitFor({ timeout: 40000 })
    await done()
    const settings = await read()
    const full = await photo('indirect')
    await button('Только солнце').click()
    await p.waitForTimeout(180)
    const direct = await photo('direct')
    assert.ok(!full.equals(direct))
    await button('Бирюза').click()
    await button('Отражение').click()
    await done()
    await photo('aqua')
    for (const [width, height] of [
      [320, 735],
      [390, 844],
      [844, 390],
      [768, 950],
    ]) {
      await p.setViewportSize({ width, height })
      for (const name of ['cloud', 'cloth', 'vehicle', 'impact', 'light']) {
        await select(name)
        const layout = await p.evaluate(() => {
          const root = document.documentElement,
            aside = document.querySelector('aside'),
            canvas = document.querySelector('canvas')
          return {
            overflow: Math.max(
              root.scrollWidth - innerWidth,
              aside.scrollWidth - aside.clientWidth,
            ),
            h: canvas.clientHeight,
            w: canvas.clientWidth,
          }
        })
        assert.ok(
          layout.overflow < 2 && layout.h > 190 && layout.w > 190,
          name + ' ' + width + ' ' + JSON.stringify(layout),
        )
        if (width === 390) await photo('mobile-' + name)
      }
    }
    assert.deepEqual(errors, [])
    const summary = {
      browser: type.name(),
      version: browser.version(),
      before,
      stats,
      stops,
      settings,
      cloth,
      hits,
    }
    result.push(summary)
    console.log(type.name(), stops, settings, folder)
  } finally {
    await browser.close()
  }
}
if (args.includes('--out'))
  writeFileSync(args[args.indexOf('--out') + 1], JSON.stringify(result, null, 2) + '\n')
