import { chromium, webkit } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createEmitter } from '@veyra-lang/engine/particles'
import assert from 'node:assert/strict'
const results = []
mkdirSync('.tmp', { recursive: true })
const root = mkdtempSync(resolve('.tmp/garden-')),
  file = join(root, 'garden.html')
console.log(root)
execFileSync(process.execPath, ['tools/garden.mjs', file])
for (const t of [chromium, webkit]) {
  const browser = await t.launch(
    t === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  const errors = []
  try {
    const p = await browser.newPage({
      viewport: { width: 1360, height: 832 },
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(15000)
    p.on('pageerror', e => {
      console.log(e.message)
      errors.push(e.message)
    })
    p.on('console', m => {
      if (m.type() === 'error' || /validation error/i.test(m.text()))
        errors.push(m.text().slice(0, 143))
    })
    p.on('request', r => {
      if (!/^(data:|file:|blob:)/.test(r.url())) errors.push('Network')
    })
    const wait = () => p.locator('body[data-primed=true][data-ready=true]').waitFor()
    const frame = async name => {
      await wait()
      const dims = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
      assert.equal(dims[0], dims[1])
      await p.screenshot({ path: join(root, t.name() + '-' + name + '.png') })
    }
    const save = async id => {
      const [item] = await Promise.all([p.waitForEvent('download'), p.click('#' + id)])
      return readFileSync(await item.path())
    }
    const choose = async mode => {
      await p.click('[data-mode="' + mode + '"]')
      await wait()
      assert.equal(await p.getAttribute('[data-mode="' + mode + '"]', 'aria-pressed'), 'true')
    }
    const digits = async key => Number((await p.textContent('#' + key)).replace(/\D/g, ''))
    try {
      await p.goto(pathToFileURL(file).href)
      await frame('start')
      const backend = await p.textContent('#backend')
      const pos = () => p.locator('#stage').evaluate(el => [+el.dataset.x, +el.dataset.y])
      assert.deepEqual(await pos(), [0, 0.82])
      const r = await p.locator('#stage').boundingBox()
      await p.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.5)
      await p.mouse.down()
      await p.mouse.move(r.x + r.width * 0.57, r.y + r.height * 0.4, { steps: 3 })
      await p.mouse.up()
      await wait()
      const point = await pos()
      assert.ok(point[0] > 0.3 && point[1] > 2)
      await p.focus('#stage')
      await p.keyboard.press('ArrowLeft')
      assert.ok((await pos())[0] < point[0])
      await p.click('#mode')
      const prev = await pos()
      await p.focus('#stage')
      await p.keyboard.press('ArrowRight')
      assert.deepEqual(await pos(), prev)
      await p.click('#home')
      await p.click('#mode')
      await frame('back')
      await choose('gold')
      await p.focus('#gravity')
      await p.keyboard.press('ArrowRight')
      await p.fill('#low', '#d35126')
      await wait()
      const doc = await save('save'),
        config = JSON.parse(doc)
      assert.equal(config.emitter.gravity[1], -9.4)
      assert.equal(config.emitter.low, '#d35126')
      assert.equal(config.emitter.nozzles, 12)
      const sample = createEmitter(null, config.emitter)
      const tick = await digits('tick')
      sample.step(tick)
      const v = await sample.read(0, 64, ['vx', 'vy', 'vz'])
      const speed = Array.from(v.vx, (x, i) => Math.hypot(x, v.vy[i], v.vz[i]))
      const ref = speed.reduce((s, x) => s + x, 0) / speed.length
      sample.dispose()
      await p.click('#probe')
      await p.locator('#stats').filter({ hasText: 'м/с' }).waitFor()
      const mean = Number(
        (await p.textContent('#stats')).match(/скорость ([\d,]+)/)[1].replace(',', '.'),
      )
      assert.ok(Math.abs(ref - mean) < 0.01)
      const photo = await save('photo')
      assert.equal(photo.readUInt32BE(0), 0x89504e47)
      assert.ok(photo.length > 60000)
      await choose('nova')
      const upload = buffer =>
        p
          .locator('#file')
          .setInputFiles({ name: 'garden.json', mimeType: 'application/json', buffer })
      await upload(Buffer.from('{"format":"veyra.emitter.1","preset":"constructor"}'))
      await p.locator('#message').filter({ hasText: 'Выберите файл' }).waitFor()
      assert.equal(await p.getAttribute('[data-mode="nova"]', 'aria-pressed'), 'true')
      await upload(doc)
      await p.locator('#message').filter({ hasText: 'загружены' }).waitFor()
      await wait()
      assert.deepEqual(JSON.parse(await save('save')), config)
      await p.click('#clear')
      await wait()
      assert.equal(await p.inputValue('#gravity'), '9.3')
      await p.click('#pause')
      await p.waitForFunction(
        t => Number(document.querySelector('#tick').textContent.replace(/\D/g, '')) > t,
        tick + 12,
      )
      await p.click('#pause')
      const stayed = await digits('tick')
      await p.waitForTimeout(200)
      assert.equal(await digits('tick'), stayed)
      await p.selectOption('#total', '262144')
      await wait()
      assert.match(await p.textContent('#memory'), /12.288/)
      await frame('large')
      await p.selectOption('#total', '4096')
      await wait()
      for (const [width, height] of [
        [844, 390],
        [390, 844],
        [320, 568],
      ]) {
        await p.setViewportSize({ width, height })
        await p.evaluate(() => scrollTo(0, 0))
        await p.tap('[data-mode=spring]')
        await frame(width)
        const a = await p.locator('#stage').boundingBox()
        await p.tap('#stage', { position: { x: a.width * 0.42, y: a.height * 0.45 } })
        await wait()
        assert.ok((await pos())[0] < 0)
        if (width < 600) {
          await p.locator('#spread').scrollIntoViewIfNeeded()
          const box = await p.locator('#stage').boundingBox()
          assert.ok(box.y >= 0 && box.y + box.height < height)
        }
      }
      assert.deepEqual(errors, [])
      const summary = {
        browser: t.name(),
        version: browser.version(),
        backend,
        mean,
        ref,
        tick,
        pixels: [photo.readUInt32BE(16), photo.readUInt32BE(20)],
        max: 262144,
        profiles: 3,
        widths: [1360, 844, 390, 320],
        drag: true,
        reload: true,
        errors,
      }
      console.log(summary)
      results.push(summary)
    } catch (e) {
      await p.screenshot({ path: join(root, t.name() + '-error.png'), fullPage: true })
      console.log(errors)
      throw e
    }
  } finally {
    await browser.close()
  }
}
const out = process.argv.indexOf('--out')
if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify(results, null, 2) + '\n')
