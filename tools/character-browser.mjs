import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync, writeFileSync as write, readFileSync as read } from 'node:fs'
import { pilotPrompts } from '../web/character/prompts.mjs'
import { buildCharacter } from '../web/character/build.mjs'
import { sampleScene } from '../packages/engine/templates.mjs'
import {
  readCharacter,
  readRecording,
  replayCharacter,
} from '../packages/engine/character/index.mjs'
import { load } from '@veyra-lang/veyra'

const root = process.cwd()
const work = resolve('.tmp/character28/acceptance')
const frames = join(work, 'frames')
mkdirSync(frames, { recursive: true })
const { html, bytes, inputs } = await buildCharacter(work, { root, inspect: true })
assert.ok(html.includes('Content-Security-Policy'))
assert.ok(inputs.every(name => !/(?:^|\/)three(?:\/|$)/.test(name)))
assert.ok(inputs.every(name => !name.endsWith('/prompts.mjs')))
for (const { text } of Object.values(pilotPrompts)) assert.ok(!html.includes(text))
const local = pathToFileURL(join(work, 'character/index.html')).href
const log = { issues: [], checks: [], bytes, viewports: [] }
const check = name => {
  log.checks.push(name)
  console.log('Pass', name)
}
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'darwin' ? { channel: 'chromium', args: ['--use-angle=metal'] } : {}),
})
function monitor(page) {
  page.on('pageerror', e => log.issues.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') log.issues.push(m.text().slice(-800))
  })
  page.on('request', req => {
    if (![local, 'data:', 'blob:'].some(s => req.url().startsWith(s)))
      log.issues.push('External resource')
  })
  page.setDefaultTimeout(7500)
}
const inspect = page =>
  page.evaluate(() => {
    const { game, c } = window.kite,
      rig = game.controller,
      s = rig.s
    return {
      mode: c.mode,
      tab: c.tab,
      pose: rig.pose,
      course: c.route,
      selected: c.selected,
      tick: s.tick,
      letter: s.collected,
      done: s.victory,
      fallen: s.deaths,
      foot: rig.point(),
      camera: rig.camera(),
      size: rig.memory,
    }
  })
const waitReady = page =>
  page.waitForFunction(() => window.kite && document.getElementById('flight').width > 100, null, {
    timeout: 16000,
  })
const button = (page, id) => page.locator('[data-do="' + id + '"]').first()
const click = (page, id) => button(page, id).click()
async function snap(page, id, wait = 170) {
  await page.waitForTimeout(wait)
  await page.screenshot({ path: join(frames, id + '.jpg'), quality: 95 })
}
async function setValue(page, key, value) {
  await page.locator('[data-key="' + key + '"]').evaluate((el, n) => {
    el.value = String(n)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}
async function fetchFile(page, action, filename) {
  const wait = page.waitForEvent('download')
  await click(page, action)
  const download = await wait
  const path = join(work, filename)
  await download.saveAs(path)
  return read(path, 'utf8')
}
async function open(page, suffix = '?quality=auto') {
  await page.goto(local + suffix)
  await waitReady(page)
}
async function imageStats(page) {
  return page.evaluate(() => {
    const { game } = window.kite
    game.redraw()
    const canvas = document.getElementById('flight')
    const pic = document.createElement('canvas')
    pic.width = 96
    pic.height = 64
    const c = pic.getContext('2d')
    c.drawImage(canvas, 0, 0, 96, 64)
    const p = c.getImageData(0, 0, 96, 64).data
    let colors = new Set(),
      opaque = 0
    for (let i = 0; i < p.length; i += 4) {
      colors.add((p[i] >> 3) * 1024 + (p[i + 1] >> 3) * 32 + (p[i + 2] >> 3))
      if (p[i + 3] === 255) opaque++
    }
    return {
      colors: colors.size,
      opaque,
      width: canvas.width,
      height: canvas.height,
      css: [canvas.clientWidth, canvas.clientHeight],
      pixelRatio: devicePixelRatio,
    }
  })
}
async function course(page) {
  await open(page)
  await snap(page, 'start')
  log.start = await imageStats(page)
  assert.ok(log.start.colors > 90 && log.start.opaque > 5000)
  await page.locator('#flight').focus()
  await page.keyboard.down('w')
  await page.waitForFunction(() => kite.game.controller.s.pz < 2.46)
  await page.keyboard.down('c')
  await page.waitForFunction(() => kite.game.controller.s.squeezed)
  await snap(page, 'crouch', 40)
  await page.waitForFunction(() => kite.game.controller.s.pz < -0.55)
  await page.keyboard.up('c')
  await page.waitForFunction(() => kite.game.controller.s.pz < -8.17)
  await page.keyboard.down('Space')
  await page.waitForFunction(() => kite.game.controller.s.wingOpen)
  await snap(page, 'glide', 370)
  await page.waitForFunction(() => kite.game.controller.s.victory > 0, null, { timeout: 13000 })
  await page.keyboard.up('Space')
  await page.keyboard.up('w')
  log.delivery = await inspect(page)
  assert.equal(log.delivery.letter, 3)
  assert.equal(log.delivery.fallen, 0)
  await snap(page, 'delivered')
  check('keyboard delivery through the low gate and across the gorge')
  await click(page, 'menu')
  await click(page, 'files')
  const take = readRecording(JSON.parse(await fetchFile(page, 'take', 'delivery.take.json')))
  const again = replayCharacter(take)
  assert.deepEqual(again.point(), log.delivery.foot)
  assert.equal(again.s.victory, log.delivery.done)
  await click(page, 'menu')
  await click(page, 'files')
  const source = await fetchFile(page, 'takecode', 'delivery.vey')
  const vm = load(source)
  assert.equal(vm.call('performTake'), log.delivery.done)
  assert.equal(vm.exports.victory.value, log.delivery.done)
  check('exported command sequence and standalone Veyra replay')
}
async function edit(page) {
  await open(page, '?quality=sharp&tab=pilot')
  await snap(page, 'pilot')
  await click(page, 'palette-1')
  const changed = await page.evaluate(() => kite.c.project.look.coat)
  assert.equal(changed, '#d55239')
  await click(page, 'undo')
  assert.notEqual(await page.evaluate(() => kite.c.project.look.coat), changed)
  await click(page, 'redo')
  assert.equal(await page.evaluate(() => kite.c.project.look.coat), changed)
  await setValue(page, 'height', 1.62)
  await click(page, 'pose-run')
  assert.equal((await inspect(page)).pose, 'run')
  await click(page, 'pose-glide')
  await snap(page, 'wing')
  assert.equal((await inspect(page)).pose, 'glide')
  await click(page, 'tab-motion')
  await setValue(page, 'jump', 9.4)
  assert.ok(Math.abs((await page.evaluate(() => kite.game.controller.s.jumpSpeed)) - 9.4) < 0.001)
  await snap(page, 'motion')
  await click(page, 'tab-camera')
  await click(page, 'obstacle')
  const obstacle = await inspect(page)
  assert.ok(obstacle.camera.obstacle)
  await page.locator('#avoid').uncheck()
  const blocked = await inspect(page)
  assert.ok(blocked.camera.distance < obstacle.camera.distance)
  log.wall = [obstacle.camera, blocked.camera]
  await snap(page, 'camera')
  await click(page, 'undo')
  await click(page, 'undo')
  check('outfit, motion, pose, wall-aware camera and branching edits')
  await click(page, 'tab-route')
  await snap(page, 'map')
  const location = await page.evaluate(() => {
    const { view, controller: r } = kite.game,
      p = r.a.item
    for (const [i, n] of r.nodes.entries()) {
      if (!['light', 'wall', 'portal'].includes(n.kind)) continue
      const q = view.project(p.x[i], p.y[i] + n.height * 0.6, p.z[i])
      if (q.x < window.innerWidth * 0.32 || q.y < 140 || q.y > innerHeight - 120) continue
      if (view.pick(q.x, q.y) === i) return { x: q.x, y: q.y, id: n.id, before: n.x }
    }
    return null
  })
  assert.ok(location, 'visible movable object')
  await page.mouse.move(location.x, location.y)
  await page.mouse.down()
  await page.mouse.move(location.x + 35, location.y + 3, { steps: 5 })
  await page.mouse.up()
  const moved = await page.evaluate(
    id => kite.c.project.scene.nodes.find(n => n.id === id).x,
    location.id,
  )
  assert.notEqual(moved, location.before)
  await click(page, 'undo')
  assert.equal(
    await page.evaluate(id => kite.c.project.scene.nodes.find(n => n.id === id).x, location.id),
    location.before,
  )
  await click(page, 'files')
  const saved = readCharacter(await fetchFile(page, 'project', 'pilot.json'))
  assert.equal(saved.look.coat, changed)
  assert.equal(saved.controls.height, 1.62)
  check('drag a scene object and reopen the saved character project')
  await click(page, 'tab-code')
  await page.locator('#logic').fill('fn onControl() { impulse = }')
  await click(page, 'apply')
  await page.waitForFunction(() => document.getElementById('diagnostic')?.textContent.length)
  assert.equal((await inspect(page)).mode, 'edit')
  await page.locator('#example').selectOption('boost')
  await snap(page, 'code')
  await click(page, 'apply')
  await page.waitForFunction(() => kite.c.mode === 'play')
  await page.keyboard.press('Space')
  await page.waitForFunction(() => kite.game.controller.s.py > 1.6)
  check('edit Veyra controls, show a compiler error and apply a higher jump')
  await page
    .locator('#open')
    .setInputFiles({
      name: 'orchard.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...sampleScene('orchard'), script: 'do not execute' })),
    })
  await page.waitForFunction(() => kite.c.route === 'file' && kite.c.tab === 'route')
  await snap(page, 'studio-import')
  assert.equal(await page.evaluate(() => kite.game.controller.s.goalCount), 3)
  await click(page, 'play')
  await snap(page, 'studio-play')
  check('import and run a checked 3D Studio layout without invoking its script')
}
async function mobile() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  monitor(page)
  await open(page, '?quality=sharp')
  log.retina = await imageStats(page)
  assert.equal(log.retina.width, log.retina.css[0] * 2)
  assert.equal(log.retina.height, log.retina.css[1] * 2)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [600, 900],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await snap(page, 'mobile-' + width)
    for (const tab of ['play', 'pilot', 'motion', 'camera', 'route', 'code']) {
      if (tab === 'pilot') await button(page, 'edit').tap()
      else if (tab !== 'play') await button(page, 'tab-' + tab).tap()
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll('#bar button,#tools nav button,#hud button,#touch button')]
          .filter(el => {
            const r = el.getBoundingClientRect()
            return (
              r.width > 0 &&
              (r.left < -0.51 ||
                r.top < -0.51 ||
                r.right > innerWidth + 0.51 ||
                r.bottom > innerHeight + 0.51)
            )
          })
          .map(el => el.dataset.do ?? el.dataset.hold),
      )
      log.viewports.push({ width, height, tab, overflow })
      if (tab === 'pilot' || tab === 'route') await snap(page, 'mobile-' + width + '-' + tab)
    }
    await button(page, 'play').tap()
  }
  assert.deepEqual(
    log.viewports.flatMap(v => v.overflow),
    [],
  )
  await page.locator('[data-hold="jump"]').tap()
  await page.waitForFunction(() => kite.game.controller.s.jumps > 0)
  await page.close()
  check('touch jump, full device resolution and six views on four screen sizes')
}
async function lesson(page) {
  for (const quality of ['auto', 'sharp']) {
    await open(page, '?lesson=camera&quality=' + quality)
    await page.waitForFunction(
      () => kite.game.controller.s.tick % 744 > 250 && kite.game.controller.s.tick % 744 < 340,
    )
    await click(page, 'pause')
    const near = await inspect(page)
    assert.ok(near.camera.distance < 1.8)
    assert.equal(near.camera.obstacle, 'screen')
    await snap(page, 'camera-lesson-' + quality)
    await click(page, 'follow')
    await snap(page, 'camera-behind-' + quality)
    await click(page, 'lensCode')
    assert.ok((await page.locator('.snippet').textContent()).includes('cameraInput'))
    await snap(page, 'camera-code-' + quality)
    await click(page, 'close')
    await click(page, 'pause')
    await page.waitForFunction(() => kite.game.controller.s.lensTravel > 5.18)
    await click(page, 'lesson')
    assert.ok((await inspect(page)).tick < 120)
    await click(page, 'takeover')
    const before = await inspect(page)
    await page.keyboard.down('s')
    await page.waitForFunction(z => kite.game.controller.s.pz > z + 0.3, before.foot.z)
    await page.keyboard.up('s')
    assert.equal((await inspect(page)).mode, 'play')
  }
  check('two camera quality profiles, close and far views, code, restart and takeover')
}
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
monitor(page)
try {
  await course(page)
  await lesson(page)
  await edit(page)
  await page.close()
  await mobile()
  assert.deepEqual(log.issues, [])
  console.log('Accepted', log.checks.length)
} catch (error) {
  if (!page.isClosed()) {
    await snap(page, 'blocked')
    log.blocked = await inspect(page).catch(() => null)
  }
  console.log(log.issues)
  throw error
} finally {
  write(join(work, 'evidence.json'), JSON.stringify(log, null, 2))
  await browser.close()
}
