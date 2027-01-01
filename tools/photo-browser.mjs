import assert from 'node:assert/strict'
import { standalone } from './standalone.mjs'
import { chromium, webkit } from 'playwright-core'
import { parseArgs } from 'node:util'
import { resolve, join } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { values } = parseArgs({ options: { out: { type: 'string' }, file: { type: 'string' } } })
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/photo-'))
const html = values.file ? resolve(values.file) : join(dir, 'bay.html')
if (!values.file) await standalone('examples/beacon/', html)
const url = pathToFileURL(html).href
console.log(dir)
const rows = []
for (const type of [chromium, webkit]) {
  const browser = await type.launch(
    type === chromium && process.platform === 'darwin'
      ? { channel: 'chromium', args: ['--use-angle=metal'] }
      : {},
  )
  const errors = []
  const p = await browser.newPage({
    viewport: { width: 1220, height: 788 },
    reducedMotion: 'reduce',
    hasTouch: true,
  })
  p.setDefaultTimeout(16000)
  p.on('pageerror', e => {
    console.log(e.message)
    errors.push(e.message)
  })
  p.on('request', r => {
    if (r.url() !== url && !/^(data|blob):/.test(r.url())) errors.push(r.url())
  })
  p.on('console', m => {
    if (m.type() === 'error') console.log(m.text().slice(0, 200))
  })
  const el = id => p.locator('#' + id),
    name = type.name()
  const shot = id => p.screenshot({ path: join(dir, name + '-' + id + '.png') })
  const ready = () => p.locator('#darkroom[open] #savePhoto[href]').waitFor()
  const summarize = () =>
    p.evaluate(() => {
      const pixels = id => {
        const c = document.getElementById(id)
        return c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      }
      const a = pixels('sharpFrame'),
        b = pixels('finalFrame')
      let changed = 0,
        n = 0,
        min = 255,
        max = 0
      for (let i = 0; i < a.length; i += 4) {
        n += Math.abs(a[i] - b[i])
        if (Math.abs(a[i] - b[i]) > 3) changed++
        min = Math.min(b[i], min)
        max = Math.max(b[i], max)
      }
      return { changed, total: a.length / 4, min, max, delta: n }
    })
  try {
    await p.goto(url)
    await el('loading').waitFor({ state: 'hidden' })
    const api = (await el('api').innerText()).split('·')[0].trim()
    await p.keyboard.press('p')
    await ready()
    console.log(name, api, 'loaded')
    await shot('opened')
    const first = await summarize()
    const focus = [+(await el('distance').inputValue())]
    const bounds = await el('photograph').boundingBox()
    await p.touchscreen.tap(bounds.x + 0.55 * bounds.width, bounds.y + 0.78 * bounds.height)
    await ready()
    focus.push(+(await el('distance').inputValue()))
    const second = await summarize()
    console.log({ focus, first, second })
    assert.ok(Math.abs(focus[0] - focus[1]) > 1)
    for (const image of [first, second])
      assert.ok(image.changed > image.total * 0.12 && image.max - image.min > 180)
    await shot('focused')
    const data = await el('finalFrame').evaluate(c => {
      const b = c.toDataURL('image/png')
      return b.slice(b.indexOf(',') + 1)
    })
    const wait = p.waitForEvent('download')
    await el('savePhoto').click()
    const download = await wait
    const bytes = readFileSync(await download.path())
    assert.deepEqual(bytes, Buffer.from(data, 'base64'))
    const size = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
    await download.saveAs(join(dir, name + '-download.png'))
    await el('original').click()
    assert.ok(await el('sharpFrame').isVisible())
    const unedited = p.waitForEvent('download')
    await el('savePhoto').click()
    const originalDownload = await unedited
    assert.equal(originalDownload.suggestedFilename(), 'severnaya-buhta-original.png')
    assert.deepEqual(
      readFileSync(await originalDownload.path()),
      Buffer.from(
        await el('sharpFrame').evaluate(c => c.toDataURL('image/png').split(',')[1]),
        'base64',
      ),
    )
    await el('original').click()
    assert.ok(await el('finalFrame').isVisible())
    await p.evaluate(axe)
    const audit = async () =>
      p.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          })
        ).violations.map(e => ({ id: e.id, targets: e.nodes.map(n => n.target) })),
      )
    const issues = [await audit()]
    console.log(name, JSON.stringify(issues))
    await el('frames').selectOption('96')
    await el('stopExposure').click()
    await el('retry').waitFor()
    assert.equal(await el('savePhoto').getAttribute('href'), null)
    await el('retry').click()
    await el('aperture').focus()
    await p.keyboard.press('Home')
    await ready()
    const zero = await summarize()
    assert.equal(zero.delta, 0)
    console.log(name, 'zero', zero)
    await el('frames').selectOption('12')
    await el('aperture').focus()
    await p.keyboard.press('End')
    await p.keyboard.press('ArrowLeft')
    await p.keyboard.press('ArrowLeft')
    await ready()
    assert.equal(await el('aperture').inputValue(), '98')
    await el('photograph').focus()
    await p.keyboard.press('Enter')
    await ready()
    const sizes = [
      [1220, 788],
      [320, 568],
      [390, 844],
      [414, 780],
      [511, 614],
      [711, 646],
      [844, 390],
      [640, 360],
      [568, 320],
      [480, 320],
      [768, 1024],
      [1280, 720],
    ]
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(145)
      const layout = await p.evaluate(() => {
        const dlg = document.getElementById('darkroom')
        const nodes = [...dlg.querySelectorAll('input,button,a,select')].filter(
          e => e.getBoundingClientRect().width,
        )
        const overlaps = [],
          bad = []
        for (const [i, e] of nodes.entries()) {
          const a = e.getBoundingClientRect()
          if (
            a.top < -0.5 ||
            a.left < -0.5 ||
            a.right > innerWidth + 0.5 ||
            a.bottom > innerHeight + 0.5
          )
            bad.push(e.id)
          for (const s of nodes.slice(i + 1)) {
            const b = s.getBoundingClientRect()
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
            )
              overlaps.push([e.id, s.id])
          }
        }
        return {
          overlaps,
          bad,
          scroll: [dlg.scrollWidth - innerWidth, dlg.scrollHeight - innerHeight],
        }
      })
      if ([320, 390, 568, 480, 511].includes(width)) await shot(width)
      assert.ok(
        !layout.bad.length && !layout.overlaps.length && Math.max(...layout.scroll) <= 1,
        JSON.stringify({ width, height, layout }),
      )
    }
    await p.keyboard.press('Escape')
    await el('darkroom').waitFor({ state: 'hidden' })
    await p.setViewportSize({ width: 390, height: 844 })
    await p.waitForTimeout(210)
    await el('photo').tap()
    await el('frames').selectOption('32')
    await el('aperture').evaluate(e => {
      e.value = 38
      e.dispatchEvent(new Event('input'))
    })
    await ready()
    await shot('portrait')
    issues.push(await audit())
    await el('frames').selectOption('96')
    await el('returnToBay').tap()
    await el('darkroom').waitFor({ state: 'hidden' })
    await p.waitForTimeout(200)
    await el('photo').tap()
    await el('frames').selectOption('12')
    await ready()
    await p.keyboard.press('Escape')
    await el('darkroom').waitFor({ state: 'hidden' })
    await p.waitForTimeout(100)
    assert.equal(await el('fps').innerText(), 'Пауза')
    await el('pause').tap()
    await p.waitForFunction(() => /^\d/.test(document.getElementById('fps').innerText))
    assert.deepEqual(errors, [])
    assert.deepEqual(issues, [[], []])
    console.log(
      name,
      'original, processed PNG, cancellation, keyboard, touch and accessibility passed',
    )
    rows.push({
      browser: name,
      version: browser.version(),
      api,
      first,
      second,
      zero,
      focus,
      size,
      bytes: bytes.length,
      sizes,
      issues,
      cancel: true,
      originalPNG: true,
      developedPNG: true,
    })
  } catch (e) {
    console.log(
      name,
      await p
        .locator('body')
        .innerText()
        .catch(() => ''),
    )
    await shot('failed').catch(() => {})
    throw e
  } finally {
    await browser.close()
  }
}
if (values.out) writeFileSync(values.out, JSON.stringify(rows, null, 2) + '\n')
