// Run against the actual, isolated, CSP-protected page. Screenshots are
// observations. Assertions derive from pixels read from the WebGL framebuffer.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync as read, writeFileSync as write } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { chromium, webkit, firefox } from 'playwright-core'
import { prompts } from '../web/lighting/prompts.mjs'
import { effects, sections } from '../web/lighting/catalog.mjs'
import { channels } from '../packages/engine/lighting/presets.mjs'
const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    engine: { type: 'string', default: 'chromium' },
    captures: { type: 'boolean' },
    screens: { type: 'boolean' },
  },
})
assert.ok(['chromium', 'webkit', 'firefox'].includes(values.engine))
if (!values.out) mkdirSync('.tmp', { recursive: true })
const out = values.out
  ? resolve(values.out)
  : mkdtempSync(resolve('.tmp', 'light-' + values.engine + '-'))
if (values.out) mkdirSync(out)
console.log('Lighting report directory', out)
const source = resolve('docs/lighting/index.html')
const url = pathToFileURL(source).href
const html = read(source, 'utf8')
assert.ok(html.includes('Content-Security-Policy'))
assert.doesNotMatch(html, /'unsafe-eval'/)
assert.doesNotMatch(html, /<script\s+src=/)
for (const value of Object.values(prompts)) assert.equal(html.includes(value), false)
assert.doesNotMatch(html, /copy-prompt|open-prompt|prompt-pane|for your agent|copy prompt/i)
const engine = { chromium, webkit, firefox }[values.engine]
const browser = await engine.launch({
  headless: true,
  ...(engine === chromium && process.platform === 'darwin'
    ? { channel: 'chromium', args: ['--use-angle=metal'] }
    : {}),
})
const evidence = {
  engine: engine.name(),
  version: browser.version(),
  effects: [],
  screens: [],
  levels: {},
  accessibility: {},
}
try {
  const blocked = [],
    errors = []
  const page = await browser.newPage({
    viewport: { width: 1280, height: 840 },
    reducedMotion: 'reduce',
    locale: 'en-US',
    hasTouch: true,
  })
  await page.addInitScript({ path: resolve('node_modules/axe-core/axe.min.js') })
  // Intercept writes in this test page only. A test must never replace a user's clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        async writeText(value) {
          if (window.blockCopy) throw Error('Clipboard disabled')
          window.lastCopied = value
        },
      },
    })
  })
  await page.route(/^https?:/, route => {
    blocked.push(new URL(route.request().url()).origin)
    return route.abort()
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text().slice(-800))
  })
  page.setDefaultTimeout(30000)
  const button = id => page.locator('#' + id)
  const click = id => button(id).click()
  const check = () => {
    assert.deepEqual(errors, [])
    assert.deepEqual(blocked, [])
  }
  const frame = () => button('canvas').evaluate(canvas => Number(canvas.dataset.frames))
  async function advance(run) {
    const before = await frame()
    await run()
    await page.waitForFunction(
      n => Number(document.getElementById('canvas').dataset.frames) > n,
      before,
    )
    check()
  }
  async function settle() {
    await page.evaluate(
      () =>
        new Promise(r =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))),
        ),
    )
  }
  async function range(id, value) {
    await button(id).evaluate((input, value) => {
      input.value = String(value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }, value)
  }
  async function capture(name) {
    if (!values.captures) return
    const png = await button('canvas').evaluate(c => c.toDataURL())
    write(join(out, name + '.png'), Buffer.from(png.split(',')[1], 'base64'))
  }
  async function view(w, h, name, axe = false) {
    await page.setViewportSize({ width: w, height: h })
    await page.evaluate(() => window.scrollTo(0, 0))
    await settle()
    const result = await page.evaluate(() => {
      const body = document.documentElement
      const broken = [...document.querySelectorAll('button,a,select,input')]
        .filter(el => {
          const rect = el.getBoundingClientRect()
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            !el.classList.contains('skip') &&
            (rect.right > innerWidth + 1 || rect.left < -0.5)
          )
        })
        .map(el => el.id || el.textContent)
      const canvas = document.getElementById('canvas')
      return {
        scroll: body.scrollWidth,
        width: innerWidth,
        broken,
        image: [canvas.width, canvas.height],
      }
    })
    assert.deepEqual(result.broken, [])
    assert.ok(result.scroll <= result.width + 1, name + ' overflows')
    assert.ok(result.image.every(n => n > 80))
    evidence.screens.push({ name, w, h, image: result.image })
    if (values.screens)
      await page.screenshot({ path: join(out, name + '.png'), fullPage: name.endsWith('mobile') })
    if (axe) {
      const audit = await page.evaluate(async () => {
        const audit = await window.axe.run(document, {
          runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
        })
        return {
          passes: audit.passes.length,
          violations: audit.violations.map(v => [v.id, v.nodes.map(n => n.target)]),
        }
      })
      assert.deepEqual(audit.violations, [])
      evidence.accessibility[name] = audit
    }
    check()
  }
  await page.goto(url + '?effect=shadow&t=0.5&quality=balanced&compare=1&split=44')
  await page.waitForFunction(() => document.body.dataset.ready)
  check()
  assert.equal(
    await page.locator('body').getAttribute('data-ready'),
    'yes',
    await button('status').textContent(),
  )
  await page.evaluate(() => document.fonts.ready)
  await settle()
  assert.equal(await button('effect-name').textContent(), 'Soft shadows')
  assert.equal(await button('split').inputValue(), '44')
  await view(1440, 940, 'desktop', true)
  await view(1024, 768, 'tablet')
  await view(390, 844, 'mobile', true)
  await view(320, 680, 'narrow')
  await view(852, 393, 'landscape')
  await view(1280, 840, 'test')
  await settle()
  const pixels = mode =>
    page.evaluate(mode => {
      const canvas = document.getElementById('canvas')
      const gl = canvas.getContext('webgl2')
      const w = canvas.width,
        h = canvas.height
      const data = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
      if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL reported a rendering error.')
      if (mode === 'save') {
        window.measuredImage = data
        return
      }
      const base = window.measuredImage
      if (!base || base.length !== data.length)
        throw Error('Frame size changed during measurement.')
      let sum = 0,
        changed = 0,
        visible = 0,
        peak = 0
      for (let i = 0; i < data.length; i += 4) {
        const d = Math.max(
          Math.abs(base[i] - data[i]),
          Math.abs(base[i + 1] - data[i + 1]),
          Math.abs(base[i + 2] - data[i + 2]),
        )
        sum += d
        peak = Math.max(peak, d)
        if (d) changed++
        if (d >= 5) visible++
      }
      return {
        pixels: w * h,
        changed,
        visible,
        peak,
        meanPeak: Number((sum / (w * h)).toFixed(5)),
      }
    }, mode)
  let current = 'shadows'
  for (const id of channels) {
    const section = sections.find(g => g.includes(id))
    if (!section.includes(current)) {
      await advance(() => page.locator('.tabs button').filter({ hasText: section[0] }).click())
      current = section[1]
    }
    if (current !== id)
      await advance(() => page.locator('[data-id="' + id + '"] .selector').click())
    current = id
    assert.equal(await button('effect-name').textContent(), effects[id].name)
    const n = await frame()
    await range('split', 0)
    await pixels('save')
    await range('split', 100)
    const delta = await pixels('compare')
    await range('split', 0)
    const restored = await pixels('compare')
    assert.equal(restored.changed, 0, 'Split must reveal identical pixels after a round trip')
    assert.equal(await frame(), n, 'Moving the divider must reuse the frame pair')
    assert.ok(delta.visible > 25 && delta.peak >= 6, id + ' has no visible contribution')
    if (id === 'particles') {
      // Split 0 shows all effects. Split 100 removes just the dust.
      // Compare both views with a new draw after a change of time.
      for (const split of [0, 100]) {
        await range('split', split)
        await pixels('save')
        await advance(() => range('time', 361))
        assert.ok((await pixels('compare')).changed > 0, 'Animated view must advance')
        await advance(() => range('time', 50))
        assert.equal((await pixels('compare')).changed, 0, 'Particle rewind at split ' + split)
      }
      await range('split', 0)
      evidence.particleRewind = true
    }
    evidence.effects.push({ id, ...delta })
    console.log(id, delta.visible, 'pixels changed by at least 5 levels, peak', delta.peak)
  }
  await pixels('save')
  const pairedFrames = await frame()
  await click('difference')
  assert.ok((await pixels('compare')).changed > 1000)
  assert.equal(await frame(), pairedFrames)
  await click('difference')
  assert.equal((await pixels('compare')).changed, 0)
  await advance(() => click('compare'))
  await pixels('save')
  const toggle = page.locator('[data-id="grain"] .switch')
  await advance(() => toggle.click())
  assert.equal(await toggle.getAttribute('aria-checked'), 'false')
  assert.ok((await pixels('compare')).changed > 100)
  await advance(() => toggle.click())
  assert.ok((await pixels('compare')).changed === 0)
  await advance(() => range('amount', 70))
  assert.equal(await button('percent').textContent(), '70%')
  await advance(() => range('time', 361))
  assert.equal(await button('seconds').textContent(), '3.61 s')
  await button('canvas').focus()
  await pixels('save')
  await advance(() => page.keyboard.press('ArrowLeft'))
  assert.ok((await pixels('compare')).changed > 100)
  await advance(() => page.keyboard.press('r'))
  assert.equal((await pixels('compare')).changed, 0)
  await advance(() => page.keyboard.press('c'))
  assert.equal(await button('compare').getAttribute('aria-pressed'), 'true')
  await advance(() => page.keyboard.press('Escape'))
  await click('about')
  assert.ok(await button('help').isVisible())
  await page.keyboard.press('Escape')
  const valid = await button('source').inputValue()
  // Closing a dialog can enqueue a same-frame redraw. Compare the rendered
  // content itself so the result does not depend on observer scheduling.
  await settle()
  await pixels('save')
  await button('source').fill('state notAProgram')
  await click('apply')
  assert.match(await button('outcome').textContent(), /previous program/i)
  await settle()
  assert.equal((await pixels('compare')).changed, 0)
  await button('source').fill(valid)
  await click('insert')
  assert.match(await button('source').inputValue(), /sin\(seconds/)
  await advance(() => click('apply'))
  assert.match(await button('outcome').textContent(), /Compiled locally/)
  const edited = await button('source').inputValue()
  await click('reset')
  assert.ok(await button('confirm-loss').isVisible())
  await click('keep')
  assert.equal(await button('source').inputValue(), edited)
  await click('reset')
  await advance(() => click('discard'))
  await view(1440, 940, 'restored')
  await advance(() => range('time', 50))
  for (const level of ['economy', 'balanced', 'cinema']) {
    await advance(() => button('quality').selectOption(level))
    await settle()
    await click('play')
    const f = await frame()
    await page.waitForFunction(
      n => Number(document.getElementById('canvas').dataset.frames) >= n + 34,
      f,
    )
    await click('play')
    await settle()
    await click('open-stats')
    const results = await button('numbers').evaluate(node =>
      Object.fromEntries(
        [...node.querySelectorAll('dt')].map(e => [
          e.textContent,
          e.nextElementSibling.textContent,
        ]),
      ),
    )
    assert.ok(Number(results['Draw calls'].replaceAll(',', '')) > 0)
    assert.ok(Number(results['Triangles submitted'].replaceAll(',', '')) > 10000)
    assert.match(results['Frame interval'], /ms$/)
    evidence.levels[level] = results
    await click('close')
  }
  await view(1560, 980, 'cinema')
  await advance(() => range('time', 50))
  for (const name of ['honey', 'blue', 'storm']) {
    await advance(() => page.locator('[data-preset="' + name + '"]').click())
    await settle()
    await capture(name)
  }
  await click('browse')
  assert.equal(await page.locator('#library button').count(), channels.length)
  await page.locator('#library button').filter({ hasText: 'Subsurface' }).click()
  assert.equal(await button('effect-name').textContent(), 'Subsurface scattering')
  check()
  await page.goto(
    url +
      '?effect=scattering&compare=1&amount=100&split=44&t=0.5&quality=balanced&lang=legacy#editor',
  )
  await button('source').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')
  assert.equal(await page.locator('h1').textContent(), 'The Sun Room')
  assert.equal(await button('amount').inputValue(), '100')
  assert.equal(await button('effect-name').textContent(), effects.scattering.name)
  await view(1440, 940, 'code-desktop', true)
  await view(390, 844, 'code-mobile', true)
  await view(320, 680, 'code-narrow')
  await page.waitForFunction(() => document.body.dataset.ready === 'yes')
  await advance(() => range('amount', 66))
  await click('share')
  const shared = new URL(await page.evaluate(() => window.lastCopied))
  assert.equal(shared.searchParams.get('amount'), '66')
  assert.equal(shared.searchParams.has('view'), false)
  assert.equal(shared.searchParams.has('lang'), false)
  assert.equal(shared.hash, '')
  await click('browse')
  for (const id of channels) {
    assert.ok((await button('library').textContent()).includes(effects[id].name))
  }
  await click('close')
  await click('open-stats')
  assert.match(await button('numbers').textContent(), /GPU execution/)
  await click('close')
  for (const id of channels) {
    await button('chosen').selectOption(id)
    assert.equal(await button('effect-name').textContent(), effects[id].name)
    const line = await button('source').evaluate(el =>
      el.value.slice(el.selectionStart, el.selectionEnd),
    )
    assert.ok(line.startsWith('state ' + id + ' ='), line)
  }
  evidence.codeSelections = channels.length
  await page.evaluate(() => (window.blockCopy = true))
  await click('share')
  assert.match(await button('warning').textContent(), /Copy the address/)
  await button('split').waitFor()
  assert.equal(await button('compare').getAttribute('aria-pressed'), 'true')
  await view(1024, 810, 'recovery')
  await click('open-code')
  const draft = (await button('source').inputValue()) + '\n// Quantum field ✧ · 🔭\n'
  await button('source').fill(draft)
  await button('player').scrollIntoViewIfNeeded()
  await button('canvas').focus()
  await advance(() => page.keyboard.press('ArrowRight'))
  await settle()
  await pixels('save')
  const recover = await button('canvas').evaluate(canvas => {
    const gl = canvas.getContext('webgl2')
    const loss = gl.getExtension('WEBGL_lose_context')
    if (!loss) return false
    window.restoreImage = () => loss.restoreContext()
    loss.loseContext()
    return true
  })
  evidence.contextRecovery = { supported: recover }
  if (recover) {
    await page.waitForFunction(() => document.body.dataset.ready === 'lost')
    await settle()
    await page.evaluate(() => window.restoreImage())
    await page.waitForFunction(() => ['yes', 'error'].includes(document.body.dataset.ready))
    assert.equal(
      await page.locator('body').getAttribute('data-ready'),
      'yes',
      await button('status').textContent(),
    )
    await settle()
    const delta = await pixels('compare')
    assert.equal(delta.changed, 0, 'Recovery must restore the exact camera, time and lighting')
    assert.equal(await button('source').inputValue(), draft)
    evidence.contextRecovery = { supported: true, restored: true, draft: true, ...delta }
  }
  check()
  const retina = await browser.newPage({
    viewport: { width: 1280, height: 840 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  })
  retina.on('pageerror', error => errors.push(error.message))
  await retina.route(/^https?:/, route => {
    blocked.push(new URL(route.request().url()).origin)
    return route.abort()
  })
  await retina.goto(url + '?effect=normal&quality=balanced&t=0.5&compare=1')
  await retina.waitForFunction(() => document.body.dataset.ready === 'yes')
  const density = await retina.locator('#canvas').evaluate(el => ({
    dpr: window.devicePixelRatio,
    css: [el.clientWidth, el.clientHeight],
    buffer: [el.width, el.height],
    ratio: el.width / el.clientWidth,
  }))
  assert.ok(density.ratio >= 1.6 && density.ratio <= 2.01, JSON.stringify(density))
  assert.ok(density.buffer[0] * density.buffer[1] <= 2100000)
  evidence.retina = density
  if (values.screens) await retina.screenshot({ path: join(out, 'double-density.png') })
  await retina.close()
  check()
  // Exercise an actual byte render target while emulating a browser that
  // withholds both optional capabilities. Keep native WebGL for all draws.
  const limited = await browser.newPage({
    viewport: { width: 720, height: 740 },
    reducedMotion: 'reduce',
  })
  limited.on('pageerror', error => errors.push(error.message))
  await limited.route(/^https?:/, route => {
    blocked.push(new URL(route.request().url()).origin)
    return route.abort()
  })
  await limited.addInitScript(() => {
    const api = WebGL2RenderingContext.prototype
    const get = api.getExtension
    api.getExtension = function (name) {
      if (
        [
          'EXT_color_buffer_float',
          'EXT_color_buffer_half_float',
          'EXT_disjoint_timer_query_webgl2',
        ].includes(name)
      )
        return null
      return get.call(this, name)
    }
  })
  await limited.goto(url + '?effect=bloom&quality=economy&t=0.5')
  await limited.waitForFunction(() => document.body.dataset.ready)
  assert.equal(
    await limited.locator('body').getAttribute('data-ready'),
    'yes',
    await limited.locator('#status').textContent(),
  )
  assert.match(await limited.locator('#warning').textContent(), /no renderable HDR/)
  await limited.locator('#open-stats').click()
  assert.match(await limited.locator('#device').textContent(), /8-bit colour/)
  assert.match(await limited.locator('#device').textContent(), /does not expose a GPU timer/)
  evidence.byteRender = await limited.locator('#canvas').evaluate(canvas => {
    const gl = canvas.getContext('webgl2')
    const pixels = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    const colours = new Set()
    for (let i = 0; i < pixels.length; i += 4)
      colours.add((pixels[i] << 16) + (pixels[i + 1] << 8) + pixels[i + 2])
    return { colours: colours.size, error: gl.getError() }
  })
  assert.equal(evidence.byteRender.error, 0)
  assert.ok(evidence.byteRender.colours > 1200)
  await limited.close()
  check()
  evidence.externalRequests = blocked.length
  write(join(out, 'verification.json'), JSON.stringify(evidence, null, 2) + '\n')
  console.log(
    engine.name(),
    'passed',
    evidence.effects.length,
    'effects and',
    evidence.screens.length,
    'layouts',
  )
} finally {
  await browser.close()
}
