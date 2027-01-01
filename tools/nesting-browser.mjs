import { chromium, webkit } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { capture, readProject, readPrefab, inspect } from '@veyra-lang/engine/prefabs'
import { buildStage } from '../web/studio/build.mjs'
import { make } from '../tests/prefabs-fixture.mjs'
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/nest-'))
const file = join(dir, 'index.html')
writeFileSync(file, await buildStage({ emit: false }))
console.log(dir)
const results = []
for (const type of [chromium, webkit]) {
  const browser = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    for (const [width, height, mode] of [
      [1360, 810, '3d'],
      [320, 568, '2d'],
    ]) {
      const mobile = width <= 400
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: 'reduce',
      })
      const errors = []
      const tag = type.name() + width
      p.setDefaultTimeout(6000)
      p.on('pageerror', e => errors.push(e.message))
      p.on('request', r => {
        if (!/^(file:|blob:|data:)/.test(r.url())) errors.push('Unexpected request')
      })
      const el = id => p.locator(id)
      const hit = id => (mobile ? el(id).tap() : el(id).click())
      const shot = name => p.screenshot({ path: join(dir, tag + '-' + name + '.png') })
      const showTree = async () => {
        if (mobile && !(await el('#tree').isVisible())) await hit('[data-pane=tree]:visible')
      }
      const open = async () => {
        if (mobile) {
          await showTree()
          await hit('#prefabs')
        } else await p.keyboard.press('g')
        await el('#components').waitFor()
      }
      const fetch = async id => {
        const [file] = await Promise.all([p.waitForEvent('download'), hit(id)])
        return JSON.parse(readFileSync(await file.path(), 'utf8'))
      }
      const project = async () => {
        await hit('#export')
        return readProject(await fetch('#saveLinked'))
      }
      const apply = async () => {
        await hit('#pfApply')
        await el('#modal').waitFor({ state: 'hidden' })
      }
      const edit = async (id, value) => {
        await showTree()
        await hit('[data-node="' + id + '"]')
        const field = el('#prop-height')
        await field.fill(String(value))
        await field.blur()
      }
      try {
        await p.goto(pathToFileURL(file).href + '#orchard')
        await el('#canvas canvas').waitFor()
        const source = capture(capture(make(mode), 'tree', 'Oak'), 'outer', 'Fence')
        await hit('#projects')
        const [chooser] = await Promise.all([p.waitForEvent('filechooser'), hit('#load')])
        await chooser.setFiles({
          name: 'garden.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(source)),
        })
        await p.waitForFunction(
          () => document.getElementById('projectName').textContent === 'Round trip',
        )
        await p.waitForTimeout(180)
        await open()
        await hit('#pfNest')
        await el('#pfGroupName').fill('Garden')
        await el('#pfBase').selectOption('component2')
        await el('#pfChild').selectOption('component1')
        await el('#pfOffsetX').fill('2.5')
        await shot('compose')
        assert.ok(await el('#modal').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
        await hit('#pfCombine')
        await el('.pf-outcome').filter({ hasText: 'Created' }).waitFor()
        const copy = readPrefab(await fetch('[data-save-component="component3"]'))
        assert.ok(!copy.template.members)
        assert.equal(copy.template.nodes.length, 3)
        await hit('[data-place="component3"]')
        await el('#pfCount').fill('2')
        await el('#pfX').fill('3')
        await el('#pfDX').fill('4')
        await hit('#pfReview')
        await el('#pfScene canvas').waitFor()
        await apply()
        const before = await project()
        assert.equal(before.templates[2].members.length, 2)
        const first = new Map(before.instances[2].parts).get('b_part1')
        const second = new Map(before.instances[3].parts).get('b_part1')
        const value = (snapshot, id) => snapshot.level.nodes.find(n => n.id === id).height
        await edit(first, 3.7)
        await edit('tree', 2.8)
        await open()
        await hit('#pfPublish')
        await el('#pfScene canvas').waitFor()
        await shot('review')
        await apply()
        const after = await project()
        assert.equal(value(after, first), 3.7)
        assert.equal(value(after, second), 2.8)
        assert.equal(inspect(after, first).overrides.length, 1)
        assert.equal(after.templates[2].version, 2)
        if (mobile) {
          await showTree()
          await hit('#mUndo')
        } else await p.keyboard.press('Control+z')
        const old = await project()
        assert.equal(value(old, first), 3.7)
        assert.equal(value(old, second), value(before, second))
        assert.equal(old.templates[2].version, 1)
        assert.deepEqual(errors, [])
        results.push({
          browser: type.name(),
          version: browser.version(),
          width,
          mode,
          components: 3,
          placed: 2,
          local: value(after, first),
          inherited: value(after, second),
          undo: true,
        })
        console.log(tag, mode, 'OK')
      } catch (err) {
        await shot('error')
        console.log((await p.locator('body').innerText()).slice(-490), errors)
        throw err
      } finally {
        await p.close()
      }
    }
  } finally {
    await browser.close()
  }
}
const index = process.argv.indexOf('--out')
if (index > 0) writeFileSync(process.argv[index + 1], JSON.stringify(results, null, 2) + '\n')
