import { chromium, webkit } from 'playwright-core'
import { standalone } from './standalone.mjs'
import { startDesk } from '../examples/pair/server.mjs'
import { capture, inspect, readProject } from '@veyra-lang/engine/prefabs'
import { sampleScene } from '@veyra-lang/engine/templates'
import { Stage } from '@veyra-lang/engine/runtime'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

mkdirSync('.tmp', { recursive: true })
const root = mkdtempSync(resolve('.tmp/pair-'))
console.log(root)
const file = join(root, 'shared.html')
await standalone('examples/pair/', file)
const url = pathToFileURL(file).href
const errors = [],
  result = [],
  browsers = []
const project = capture(sampleScene(), 'grove')
const host = await startDesk({ project })
function listen(p) {
  p.setDefaultTimeout(10000)
  p.on('pageerror', e => {
    errors.push(e.message)
    console.log('Page', e.message.slice(0, 160))
  })
  p.on('console', ev => {
    if (ev.type() === 'error') {
      errors.push(ev.text().slice(0, 240))
      console.log('Console', errors.at(-1))
    }
  })
  p.on('request', r => {
    if (!/^(file:|data:|blob:)/.test(r.url()) && !r.url().startsWith(host.url))
      errors.push('External request')
  })
  return p
}
async function page(b, src = url) {
  const context = await b.newContext({
    viewport: { width: 1360, height: 840 },
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const p = listen(await context.newPage())
  await p.goto(src)
  await ready(p)
  return p
}
const ready = p => p.locator('body[data-ready=true]').waitFor()
const seen = (p, selector) => p.locator(selector).waitFor()
const count = (p, v) => seen(p, 'body[data-people="' + v + '"]')
const rev = (p, v) => seen(p, 'body[data-revision="' + v + '"]')
const both = (a, b, v) => Promise.all([rev(a, v), rev(b, v)])
const grab = async (p, name) => {
  await p.evaluate(() => document.fonts.ready.then(() => true))
  await p.screenshot({ path: join(root, name + '.png'), fullPage: true })
  const bounds = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
  assert.equal(bounds[0], bounds[1])
}
const save = async p => {
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')])
  return readProject(readFileSync(await d.path(), 'utf8'))
}
const apply = p => p.click('#apply')
const input = (p, key, value) => p.fill('#' + key, String(value))
const expect = async (p, key, value) => assert.equal(await p.inputValue('#' + key), String(value))
async function edits(a, b, name, linked) {
  await count(a, 2)
  await count(b, 2)
  await input(a, 'name', 'Персик')
  await input(b, 'x', -1.25)
  await Promise.all([apply(a), apply(b)])
  await both(a, b, 2)
  for (const p of [a, b]) {
    await expect(p, 'name', 'Персик')
    await expect(p, 'x', -1.25)
  }
  await a.click('#undo')
  await both(a, b, 3)
  await expect(b, 'x', -1.25)
  await expect(b, 'name', linked ? 'Apricot' : 'Абрикос')
  await a.click('#redo')
  await both(a, b, 4)
  await input(b, 'y', 1)
  await input(b, 'height', 5)
  await input(a, 'y', 2)
  await apply(a)
  await both(a, b, 5)
  await seen(b, '#conflict')
  await expect(b, 'y', 1)
  assert.ok(await b.isDisabled('#apply'))
  await grab(b, name + '-collision')
  await b.click('#accept')
  await expect(b, 'y', 2)
  await expect(b, 'height', 5)
  await apply(b)
  await both(a, b, 6)
  await input(a, 'y', 4)
  await input(b, 'y', 3)
  await apply(a)
  await both(a, b, 7)
  await b.click('#overwrite')
  await both(a, b, 8)
  await expect(a, 'y', 3)
  assert.ok(await a.isDisabled('#undo'))
  assert.match(await a.textContent('#protection'), /чужую/)
  await b.click('#undo')
  await both(a, b, 9)
  await expect(a, 'y', 4)
  await a.click('#undo')
  await both(a, b, 10)
  await expect(b, 'y', 2)
  await a.click('#palette button:nth-child(4)')
  await apply(a)
  await both(a, b, 11)
  await expect(b, 'color', '#469c8c')
  const v = await save(a),
    w = await save(b)
  assert.deepEqual(v, w)
  const item = v.level.nodes.find(x => x.id === 'apricot')
  assert.equal(item.y, 2)
  assert.equal(item.height, 5)
  if (linked) {
    assert.deepEqual(v.instances, project.instances)
    assert.deepEqual(v, host.desk.snapshot().project)
    assert.deepEqual(
      inspect(v, 'grove')
        .overrides.map(o => o.field)
        .sort(),
      ['color', 'height', 'name', 'x', 'y'],
    )
  }
  const stage = new Stage(v.level)
  stage.dispose()
  result.push({
    name,
    linked,
    revisions: 11,
    identical: true,
    blockedUndo: true,
    merge: true,
    conflictChoices: 2,
  })
}
try {
  for (const engine of [chromium, webkit]) {
    const name = engine.name()
    const b = await engine.launch(
      engine === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
    )
    browsers.push(b)
    const p = await page(b)
    console.log(name, b.version())
    await grab(p, name + '-start')
    await p.mouse.move(367, 240)
    await p.mouse.down()
    await p.mouse.move(402, 241, { steps: 5 })
    await p.mouse.up()
    await expect(p, 'name', 'Абрикос')
    assert.notEqual(await p.inputValue('#x'), '-2.4')
    assert.ok(await p.isEnabled('#apply'))
    await p.click('#cancel')
    await expect(p, 'x', -2.4)
    await p.focus('#stage')
    await p.keyboard.press('ArrowRight')
    await p.keyboard.press('Home')
    const [q] = await Promise.all([p.waitForEvent('popup'), p.click('#invite')])
    listen(q)
    await ready(q)
    await edits(p, q, name, false)
    await q.close()
    await count(p, 1)
    await p
      .locator('#file')
      .setInputFiles({
        name: 'linked.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(project)),
      })
    await rev(p, 0)
    await expect(p, 'name', 'Apricot')
    await input(p, 'width', '-2')
    await apply(p)
    await rev(p, 0)
    await p.click('#cancel')
    await p.click('#tree [data-id="pilot"]')
    assert.ok(await p.isDisabled('#height'))
    for (const [width, height] of [
      [1000, 625],
      [768, 1024],
      [390, 844],
      [320, 580],
    ]) {
      await p.setViewportSize({ width, height })
      await p.selectOption('#chooser', 'cypress')
      await p.tap('#out')
      await p.tap('#home')
      await p.tap('#grid')
      await grab(p, name + '-' + width)
    }
    await input(p, 'name', 'Кипарис')
    await apply(p)
    await rev(p, 1)
    const changed = await save(p)
    assert.equal(inspect(changed, 'grove').overrides[0].field, 'name')
    const [orphan] = await Promise.all([p.waitForEvent('popup'), p.click('#invite')])
    listen(orphan)
    await ready(orphan)
    await count(orphan, 2)
    await p.close()
    await orphan.locator('#who').filter({ hasText: 'Нет связи' }).waitFor()
    assert.ok(await orphan.isDisabled('#apply'))
    assert.deepEqual(await save(orphan), changed)
    await orphan.close()
  }
  const a = await page(browsers[0], host.url)
  const b = await page(browsers[1], host.url)
  await edits(a, b, 'cross-browser', true)
  await a.close()
  await b.close()
  assert.deepEqual(errors, [])
  const report = {
    browsers: browsers.map(b => b.version()),
    widths: [1360, 1000, 768, 390, 320],
    result,
    drag: true,
    disconnect: true,
    typedProjectReload: true,
    errors,
  }
  console.log(JSON.stringify(report))
  if (process.argv.includes('--out'))
    writeFileSync(
      process.argv[process.argv.indexOf('--out') + 1],
      JSON.stringify(report, null, 2) + '\n',
    )
} finally {
  await Promise.all(browsers.map(b => b.close()))
  await host.close()
}
