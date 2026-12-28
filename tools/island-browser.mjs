import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { writeFileSync as write, mkdirSync, readFileSync as read } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { islandPrompts } from '../web/island/prompts.mjs'
import { buildIsland } from '../web/island/build.mjs'
const work = resolve('.tmp/island28/acceptance')
const frames = join(work, 'frames')
mkdirSync(frames, { recursive: true })
const { html, inputs } = await buildIsland(work, { inspect: true })
assert.ok(inputs.every(name => !/(?:^|\/)three(?:\/|$)/.test(name)))
assert.ok(inputs.every(name => !name.endsWith('/prompts.mjs')))
for (const { text } of islandPrompts) assert.ok(!html.includes(text))
const log = { issues: [], checks: [] }
const parent =
  '<!doctype html><meta charset="utf-8"><style>body{margin:0}iframe{display:block;width:100vw;height:100vh;border:0}</style><script>window.messages=[];addEventListener("message",e=>messages.push(e.data))</script><iframe src="/island/?cover=1"></iframe>'
const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
  res.end(req.url.startsWith('/embed') ? parent : html)
})
await new Promise((ok, fail) => {
  server.once('error', fail)
  server.listen(0, '127.0.0.1', ok)
})
const origin = 'http://127.0.0.1:' + server.address().port
const local = pathToFileURL(join(work, 'island', 'index.html')).href
let browser
function listen(page) {
  page.on('pageerror', err => log.issues.push(err.message))
  page.on('console', m => {
    if (m.type() === 'error') log.issues.push(m.text().slice(0, 320))
  })
  page.on('request', req => {
    if (!['data:', 'blob:', origin, local].some(s => req.url().startsWith(s)))
      log.issues.push('External request ' + new URL(req.url()).origin)
  })
}
const check = name => {
  log.checks.push(name)
  console.log('Pass', name)
}
async function capture(p, name, ms = 160) {
  await p.waitForTimeout(ms)
  await p.screenshot({ path: join(frames, name + '.jpg'), quality: 95 })
}
const click = (p, s) =>
  p
    .locator('[data-action="' + s + '"]')
    .first()
    .click({ timeout: 3500 })
const waitReady = p => p.waitForFunction(() => window.cala?.frame >= 2, null, { timeout: 16000 })
const village = p =>
  p.evaluate(() => {
    const {
      vm: { s, a },
      view,
    } = cala
    return {
      mode: cala.c.mode,
      recipe: cala.c.recipe,
      hour: s.sunHour,
      homes: s.homes,
      spans: s.spans,
      selected: s.selected,
      revision: s.revision,
      wall: s.selected >= 0 ? a.house.wall[s.selected] : 0,
      roof: s.selected >= 0 ? a.house.roof[s.selected] : 0,
      width: s.selected >= 0 ? a.house.w[s.selected] : 0,
      depth: s.selected >= 0 ? a.house.d[s.selected] : 0,
      style: s.selected >= 0 ? a.house.style[s.selected] : -1,
      player: [s.playerX, s.playerY, s.playerZ],
      cat: [s.catX, s.catY, s.catZ],
      greet: s.greet,
      lit: s.lit,
      mission: s.mission,
      ink: [1, 2, 3, 4].map(t => a.ink.filter(x => x === t).length),
      pose: view.getView(),
      frames: cala.frame,
    }
  })
async function drag(page, a, b) {
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 7 })
  await page.mouse.up()
  await page.waitForTimeout(140)
}
async function handle(page, key, dx, dy) {
  await page.waitForFunction(
    k => document.querySelector('[data-handle="' + k + '"]')?.style.left,
    key,
  )
  const b = await page.locator('[data-handle="' + key + '"]').boundingBox({ timeout: 2000 })
  assert.ok(b, key)
  await drag(
    page,
    { x: b.x + b.width * 0.5, y: b.y + b.height * 0.5 },
    { x: b.x + b.width * 0.5 + dx, y: b.y + b.height * 0.5 + dy },
  )
}
async function pos(page, u, v, height = null) {
  return page.evaluate(
    ([u, v, y]) => {
      const { api: e } = cala.vm
      const x = e.center(u),
        z = e.middle(v)
      return cala.view.project(x, y ?? e.ground(x, z), z)
    },
    [u, v, height],
  )
}
async function build(page) {
  await page.goto(local + '?quality=sharp')
  await waitReady(page)
  log.baseline = await village(page)
  await capture(page, 'edit')
  const lot = await page.evaluate(() => {
    const { api: e, a } = cala.vm
    const list = []
    for (let v = 5; v < 31; v++)
      for (let u = 4; u < 41; u++) {
        if (!e.lot(u, v, 4, 3, -1)) continue
        const x = e.center(u),
          z = e.middle(v),
          y = e.ground(x, z)
        const first = cala.view.project(x, y, z),
          last = cala.view.project(e.center(u + 3), y, e.middle(v + 2))
        if (first.y < 120 || first.y > 630 || last.y > 630) continue
        const hit = cala.view.locate(first.x, first.y, true)
        if (!hit || hit.house >= 0 || hit.u !== u || hit.v !== v) continue
        list.push({ first, last, u, v })
      }
    return list.sort((a, b) => Math.abs(a.v - 21) - Math.abs(b.v - 21))[0]
  })
  assert.ok(lot, 'visible open plot')
  log.plot = lot
  await drag(page, lot.first, lot.last)
  const placed = await village(page)
  log.placed = placed
  assert.equal(placed.homes, log.baseline.homes + 1)
  assert.equal(placed.width, 4)
  assert.equal(placed.depth, 3)
  check('draw a four-by-three house')
  await click(page, 'style-2')
  assert.equal((await village(page)).style, 2)
  await handle(page, 'wall', 0, -32)
  assert.ok((await village(page)).wall > placed.wall)
  await handle(page, 'roof', 0, -19)
  assert.ok((await village(page)).roof > placed.roof)
  await capture(page, 'roof')
  check('wall, roof and house style')
  const edited = await village(page)
  await click(page, 'undo')
  assert.equal((await village(page)).roof, placed.roof)
  await click(page, 'redo')
  await click(page, 'tool-river')
  const p = await pos(page, 27, 22),
    q = await pos(page, 28, 24)
  await drag(page, p, q)
  const water = await village(page)
  assert.ok(water.ink[1] > edited.ink[1])
  await click(page, 'undo')
  await click(page, 'tool-bridge')
  const bank = await pos(page, 11, 18)
  const height = await page.evaluate(() => {
    const e = cala.vm.api
    return e.ground(e.center(11), e.middle(18))
  })
  await drag(page, bank, await pos(page, 18, 18, height))
  const bridge = await village(page)
  assert.equal(bridge.spans, log.baseline.spans + 1)
  await click(page, 'tool-flowers')
  await drag(page, await pos(page, 27, 22), await pos(page, 30, 23))
  assert.ok((await village(page)).ink[2] > edited.ink[2])
  await click(page, 'tool-path')
  await drag(page, await pos(page, 27, 22), await pos(page, 30, 23))
  assert.ok((await village(page)).ink[0] >= edited.ink[0])
  check('river, undo, bridge, flowers and path')
  await page.locator('#hours').fill('17.22')
  await capture(page, 'late-day')
  await page.locator('#hours').fill('21.6')
  await capture(page, 'night')
  await click(page, 'photo')
  await page.mouse.wheel(0, -195)
  await click(page, 'bookmark')
  await click(page, 'bookmarks')
  assert.equal(await page.locator('.bookmark').count(), 1)
  await capture(page, 'saved-view')
  await click(page, 'visit-0')
  const shot = await village(page)
  assert.ok(shot.pose.distance < 36)
  const downloading = page.waitForEvent('download', { timeout: 5000 })
  await click(page, 'capture')
  const photo = await downloading
  await photo.saveAs(join(frames, 'photo.png'))
  const bytes = read(join(frames, 'photo.png'))
  log.snapshotPixels = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
  assert.ok(log.snapshotPixels[0] >= 1440)
  await click(page, 'link')
  const link = await page.locator('#copyText').inputValue()
  assert.ok(link.includes('#island='))
  log.linkLength = link.length
  await page.goto('about:blank')
  await page.goto(link)
  await waitReady(page)
  const restored = await village(page)
  assert.equal(restored.homes, shot.homes)
  assert.equal(restored.spans, shot.spans)
  assert.equal(restored.mode, 'photo')
  assert.ok(Math.abs(restored.hour - shot.hour) < 0.01)
  for (const key of ['x', 'y', 'z', 'yaw', 'tilt', 'distance', 'lens', 'hour'])
    assert.ok(Math.abs(restored.pose[key] - shot.pose[key]) < 0.001, 'restored camera ' + key)
  check('bookmarks, unadorned PNG and portable link')
  await click(page, 'return')
  const plan = () => page.evaluate(() => Array.from(cala.vm.save()))
  const editedPlan = await plan()
  assert.equal(restored.homes, log.baseline.homes + 1)
  await click(page, 'walk')
  await page.waitForFunction(() => cala.c.mode === 'walk')
  const startHeight = (await village(page)).player[1]
  await page.keyboard.press('Space')
  await page.waitForFunction(y => cala.vm.s.playerY > y + 0.15, startHeight, { timeout: 3000 })
  await click(page, 'edit')
  assert.deepEqual(await plan(), editedPlan, 'walk must preserve the complete edited plan')
  check('walk and return to the edited plan')
  await page.goto(origin + '/island/?quality=auto')
  await waitReady(page)
  await click(page, 'walk')
  await capture(page, 'walk')
  const before = await village(page)
  await page.keyboard.press('Space')
  await page.waitForTimeout(220)
  assert.ok((await village(page)).player[1] > before.player[1] + 0.28)
  await page.waitForTimeout(670)
  await page.keyboard.press('e')
  await capture(page, 'pet', 610)
  assert.ok((await village(page)).greet > 0)
  await page.waitForFunction(() => cala.vm.s.greet === 0)
  // A horizontal camera drag aligns the broad lane, then only ordinary
  // walking keys are used through the village to the lighthouse.
  await drag(page, { x: 720, y: 530 }, { x: 663.33, y: 530 })
  await page.keyboard.down('w')
  await page.waitForFunction(() => cala.vm.s.playerZ < 2.425, null, { timeout: 2200 })
  await page.keyboard.up('w')
  await page.keyboard.down('d')
  await page.waitForFunction(() => cala.vm.s.playerX > 8.38, null, { timeout: 5000 })
  await page.keyboard.up('d')
  await page.keyboard.down('s')
  await page.waitForFunction(() => cala.vm.s.playerZ > 3.64, null, { timeout: 2400 })
  await page.keyboard.up('s')
  await page.keyboard.press('e')
  await capture(page, 'beacon', 290)
  log.finish = await village(page)
  assert.ok(log.finish.lit)
  await click(page, 'edit')
  assert.equal((await village(page)).homes, before.homes)
  check('third-person jump, pet, walk, lighthouse and return')
  check('published script excludes guide-only examples')
  await click(page, 'menu')
  await click(page, 'recipes')
  assert.ok((await page.locator('#source-canal').textContent()).includes('addBridge('))
  await click(page, 'recipe-terrace')
  assert.equal((await village(page)).homes, 12)
  await click(page, 'menu')
  await click(page, 'emptyAsk')
  await click(page, 'empty')
  assert.equal((await village(page)).homes, 0)
  await click(page, 'undo')
  assert.equal((await village(page)).homes, 12)
  await click(page, 'undo')
  assert.equal((await village(page)).homes, 11)
  check('source display and two successive undos across whole-world replacements')
  log.recipes = []
  for (const [id, homes, spans] of [
    ['terrace', 12, 2],
    ['canal', 11, 3],
    ['garden', 10, 2],
  ]) {
    await page.goto(local + '?detail=1&recipe=' + id)
    await waitReady(page)
    const report = await village(page)
    assert.equal(report.recipe, id)
    assert.equal(report.homes, homes)
    assert.equal(report.spans, spans)
    assert.equal(report.mode, 'cover')
    assert.equal(await page.locator('button').count(), 0)
    log.recipes.push(report)
    await capture(page, id)
  }
  await page.goto(local + '?recipe=canal')
  await waitReady(page)
  assert.equal((await village(page)).mode, 'edit')
  await click(page, 'undo')
  assert.equal((await village(page)).spans, 2)
  check('three compiled recipes in the uncluttered close-up and full editor')
}
async function embedding() {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  listen(p)
  await p.goto(origin + '/embed')
  await p.waitForFunction(() => window.messages.some(m => m.type === 'ready'), null, {
    timeout: 13000,
  })
  const f = p.frames().find(x => x !== p.mainFrame())
  const send = (type, version = 1, id) =>
    p.evaluate(
      ([type, version, id]) =>
        document
          .querySelector('iframe')
          .contentWindow.postMessage(
            { channel: 'veyra-island', version, type, id },
            location.origin,
          ),
      [type, version, id],
    )
  await capture(p, 'cover')
  assert.equal((await village(f)).mode, 'cover')
  assert.equal(await f.locator('button').count(), 0)
  await send('edit', 2)
  await p.waitForTimeout(100)
  assert.equal((await village(f)).mode, 'cover')
  await send('pause')
  await p.waitForTimeout(130)
  const n = (await village(f)).frames
  await p.waitForTimeout(200)
  assert.equal((await village(f)).frames, n)
  log.orbit = await f.evaluate(() => {
    const { view } = cala
    const limits = []
    for (let i = 0; i < 36; i++) {
      view.draw(i * 2.7)
      limits.push({ ...view.bounds })
    }
    return Object.fromEntries(
      ['left', 'right', 'top', 'bottom'].map(k => [k, Math.min(...limits.map(r => r[k]))]),
    )
  })
  assert.ok(log.orbit.left >= 503.99 && Object.values(log.orbit).every(d => d >= 22))
  await send('resume')
  await send('edit')
  await f.waitForFunction(() => cala.c.mode === 'edit')
  assert.equal(await f.locator('.tool').count(), 8)
  await send('walk')
  await f.waitForFunction(() => cala.c.mode === 'walk')
  await send('cover')
  await f.waitForFunction(() => cala.c.mode === 'cover')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.waitForTimeout(220)
  const stopped = (await village(f)).frames
  await p.waitForTimeout(260)
  assert.equal((await village(f)).frames, stopped)
  await send('recipe', 1, 'garden')
  await f.waitForFunction(() => cala.vm.s.homes === 10)
  await f.waitForFunction(n => cala.frame > n, stopped)
  const changed = await village(f)
  assert.equal(changed.mode, 'cover')
  await send('recipe', 1, 'village')
  await send('recipe', 1, '__proto__')
  await p.waitForTimeout(140)
  assert.equal((await village(f)).revision, changed.revision)
  check('same-origin controls, cover framing, pause and reduced motion')
  await p.close()
}
async function mobile() {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  })
  listen(p)
  await p.goto(local + '?quality=sharp')
  await waitReady(p)
  log.density = await p.evaluate(() => {
    const canvas = document.getElementById('cala')
    return [canvas.clientWidth, canvas.clientHeight, canvas.width, canvas.height, devicePixelRatio]
  })
  assert.deepEqual(log.density, [390, 844, 780, 1688, 2])
  await p.locator('[data-action="menu"]').tap()
  await p.locator('[data-action="guide"]').tap()
  assert.ok((await p.locator('#modalHeading').textContent()).includes('guide'))
  await p.locator('[data-action="close"]').tap()
  log.mobile = []
  for (const [w, h] of [
    [320, 568],
    [360, 740],
    [390, 844],
    [600, 960],
    [768, 1024],
    [844, 390],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await capture(p, 'mobile-' + w, 160)
    const overflow = await p.evaluate(() =>
      [...document.querySelectorAll('button')]
        .filter(e => {
          const b = e.getBoundingClientRect()
          return (
            b.width > 0 &&
            (b.x < -0.5 || b.right > innerWidth + 0.5 || b.y < -0.5 || b.bottom > innerHeight + 0.5)
          )
        })
        .map(e => e.dataset.action),
    )
    log.mobile.push({ w, h, overflow })
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('[data-action="walk"]').tap()
  await p.locator('[data-action="interact"]').tap()
  await capture(p, 'mobile-pet', 490)
  assert.equal((await village(p)).mission, 1)
  await p.locator('[data-action="edit"]').tap()
  await p.locator('[data-action="tool-path"]').tap()
  const target = await pos(p, 21, 22)
  const n = (await village(p)).revision
  await p.touchscreen.tap(target.x, target.y)
  assert.ok((await village(p)).revision > n)
  const start = await village(p)
  const last = await pos(p, 24, 22)
  const client = await p.context().newCDPSession(p)
  try {
    for (let k = 0; k <= 6; k++) {
      const x = target.x + ((last.x - target.x) * k) / 6
      const y = target.y + ((last.y - target.y) * k) / 6
      await client.send('Input.dispatchTouchEvent', {
        type: k ? 'touchMove' : 'touchStart',
        touchPoints: [{ x, y, id: 1 }],
      })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } finally {
    await client.detach()
  }
  const stroke = await village(p)
  assert.ok(stroke.revision > start.revision, 'touch drag changes the plan')
  assert.deepEqual(stroke.pose, start.pose, 'painting keeps the camera still')
  assert.deepEqual(
    log.mobile.flatMap(r => r.overflow),
    [],
  )
  check('touch paint, six mobile sizes and touch action')
  await p.close()
}
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.platform === 'darwin' ? { channel: 'chromium', args: ['--use-angle=metal'] } : {}),
  })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  })
  listen(page)
  try {
    await build(page)
  } catch (err) {
    await capture(page, 'blocked')
    log.blocked = await village(page)
    throw err
  }
  await page.close()
  await embedding()
  await mobile()
  assert.deepEqual(log.issues, [])
  console.log('Accepted', log.checks.length, log.orbit)
} finally {
  write(join(work, 'evidence.json'), JSON.stringify(log, null, 2))
  await browser?.close()
  server.close()
}
