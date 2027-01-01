import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { levels } from '../../examples/mosaic/search.mjs'
import { start, solutions, slide, pack } from '../../tests/mosaic-fixture.mjs'

export async function openMosaic(
  type,
  browser,
  path,
  { width = 1200, height = 800, reduce = true, flat = false } = {},
) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: reduce ? 'reduce' : 'no-preference',
    offline: type === 'chromium',
    deviceScaleFactor: 1,
  })
  const errors = [],
    outside = []
  page.setDefaultTimeout(12000)
  page.on('pageerror', e => errors.push(e.message.slice(0, 220)))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 220))
  })
  page.on('websocket', () => outside.push('ws'))
  await page.route(/^https?:/, route => {
    outside.push('http')
    return route.abort()
  })
  if (flat)
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        if (kind.includes('webgl')) return null
        return get.call(this, kind, ...args)
      }
    })
  await page.goto(pathToFileURL(path).href)
  await page.locator('html[data-ready]').waitFor()
  const data = await page.evaluate(() => {
    const { ready, graphics, renderer } = document.documentElement.dataset
    return { ready: +ready, graphics: +graphics, renderer }
  })
  assert.deepEqual(errors, [])
  assert.equal(data.renderer, flat ? 'flat' : 'webgl2')
  assert.ok(data.ready >= data.graphics)
  return {
    page,
    data,
    async close() {
      await page.close()
      assert.deepEqual(errors, [])
      assert.deepEqual(outside, [])
    },
  }
}

export async function checkFrame(page, board, { flat = false, pixels = true } = {}) {
  const state = String(pack(board) >>> 0)
  await page.waitForFunction(s => {
    const d = document.documentElement.dataset
    return d.idle === '1' && d.state === s
  }, state)
  const frame = await page.evaluate(
    ({ board, linear }) => {
      const pieces = Array.from(document.querySelectorAll('#pieces>div')).map(node =>
        Number(node.className.slice(1)),
      )
      if (!linear) return { pieces, bad: 0 }
      const canvas = document.querySelector('canvas'),
        gl = canvas.getContext('webgl2')
      const rgba = new Uint8Array(512 * 512 * 4)
      gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
      if (gl.getError() || gl.isContextLost()) throw Error('Invalid WebGL state')
      let bad = 0
      for (let y = 0; y < 512; y++)
        for (let x = 0; x < 512; x++) {
          const tile = board[(x >>> 7) + 4 * (3 - (y >>> 7))]
          const lit = (x & 7) > 0 && (x & 7) < 7 && (y & 7) > 0 && (y & 7) < 7
          const rgb = lit ? [1, 2, 4, 7][tile] : 0
          const j = (y * 512 + x) * 4
          if (
            rgba[j] !== (rgb & 1 ? 255 : 0) ||
            rgba[j + 1] !== (rgb & 2 ? 255 : 0) ||
            rgba[j + 2] !== (rgb & 4 ? 255 : 0)
          )
            bad++
        }
      return { pieces, bad }
    },
    { board, linear: pixels && !flat },
  )
  assert.deepEqual(frame.pieces, board)
  assert.equal(frame.bad, 0)
}
export async function playMosaic(page, { all = true, flat = false } = {}) {
  let frames = 0,
    actions = 0
  for (const [i, level] of levels.entries()) {
    let board = start(level)
    await checkFrame(page, board, { flat })
    frames++
    for (const cmd of solutions[i]) {
      await page.locator('[data-move="' + cmd + '"]').click()
      board = slide(board, cmd)
      await checkFrame(page, board, { flat })
      frames++
      actions++
    }
    assert.equal(await page.locator('html').getAttribute('data-won'), 'true')
    if (!all) break
    await page.locator('#next').click()
  }
  return { frames, actions }
}
