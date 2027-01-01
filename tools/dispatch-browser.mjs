import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { bundleGame, verifyGame } from '@veyra-lang/engine/cli'

mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/dispatch-'))
const file = join(folder, 'game.html')
const game = await bundleGame('examples/dispatch')
assert.ok((await verifyGame('examples/dispatch')).ok)
writeFileSync(file, game.html)
const url = pathToFileURL(file).href
for (const type of [chromium, webkit]) {
  const b = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    const p = await b.newPage({
      viewport: { width: 1360, height: 866 },
      hasTouch: true,
      deviceScaleFactor: 1,
    })
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('console', m => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 140))
    })
    p.on('request', r => {
      if (!r.url().startsWith(url) && !r.url().startsWith('data:')) errors.push('Network request')
    })
    p.setDefaultTimeout(12000)
    await p.goto(url)
    const view = p.locator('#view')
    const ready = () => p.locator('body[data-ready=true]').waitFor()
    await ready()
    const goal = tile => p.locator('#view[data-goal="' + tile + '"]').waitFor()
    const shot = name => p.screenshot({ path: join(folder, type.name() + '-' + name + '.png') })
    const move = t =>
      p.locator('#seek').evaluate((el, n) => {
        el.value = String(n)
        el.dispatchEvent(new Event('input'))
      }, t)
    const backend = await p.locator('#api').textContent()
    assert.match(backend, /^Web(GPU|GL 2)/)
    await shot('start')
    await p.click('#help')
    await p.locator('dialog[open]').waitFor()
    await p.click('#language')
    assert.equal(await p.title(), 'Night Post')
    assert.equal(await p.locator('#run').textContent(), 'Show route')
    await p.click('#language')
    assert.equal(await p.title(), 'Ночная почта')
    await p.keyboard.press('Escape')
    await p.click('#run')
    await p.waitForFunction(() => document.querySelector('#seek').valueAsNumber > 3)
    await p.click('#pause')
    await move(283)
    await p.locator('#view[data-mode="won"]').waitFor()
    assert.equal(await p.locator('#score').textContent(), '3 / 3')
    assert.equal(await p.locator('#steps').textContent(), '48')
    await move(43)
    assert.equal(await p.locator('#score').textContent(), '1 / 3')
    assert.equal(await view.getAttribute('data-tile'), '0')
    const rect = await view.boundingBox()
    await p.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
    await goal(58)
    assert.ok(+(await p.locator('#seek').getAttribute('max')) < 283)
    await p.click('#reset')
    await p.keyboard.press('ArrowUp')
    await goal(91)
    await p.click('#reset')
    for (const [width, height] of [
      [390, 820],
      [320, 640],
      [844, 390],
      [760, 1024],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(140)
      assert.ok(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
      )
      const box = await view.boundingBox()
      const portrait = box.width / box.height < 0.92
      assert.equal(await view.getAttribute('data-orientation'), portrait ? 'portrait' : 'landscape')
      const half = portrait
        ? Math.max(
            (6.49 * box.height) / Math.max(box.height - 102, 0.8 * box.height),
            (4.95 * box.height) / box.width,
          )
        : Math.max(box.height < 390 ? 4.46 : 4.79, (7.12 * box.height) / box.width)
      const scale = box.height / (2 * half)
      const tilt = portrait ? 28 / Math.hypot(28, 12) : 23 / Math.hypot(23, 15)
      if (width === 390 || width === 844) await shot('dock-' + width)
      for (const tile of [0, 116, 12, 104, 58]) {
        const x = (tile % 13) - 6,
          z = Math.floor(tile / 13) - 4
        const dx = portrait ? z : x,
          dy = portrait ? -x : z
        await p.touchscreen.tap(
          box.x + box.width / 2 + dx * scale,
          box.y + box.height / 2 + dy * scale * tilt,
        )
        await goal(tile)
        await p.click('#reset')
      }
      if (portrait) {
        await p.keyboard.press('ArrowUp')
        await goal(105)
        await p.click('#reset')
      }
    }
    await p.click('#run')
    await move(241)
    assert.equal(await p.locator('#one').textContent(), 'Поиск')
    await move(229)
    assert.equal(await p.locator('#one').textContent(), 'Погоня')
    assert.deepEqual(errors, [])
    console.log(
      type.name(),
      backend,
      'passed delivery, seek, branch, keyboard and 20 touch targets.',
    )
  } finally {
    await b.close()
  }
}
