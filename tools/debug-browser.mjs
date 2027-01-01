import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { buildGames } from '../web/studio/games/build.mjs'
import { buildStage } from '../web/studio/build.mjs'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/debug-'))
console.log(folder)
const result = []
for (const [name, build] of [
  ['sparks', buildGames],
  ['orchard', buildStage],
])
  writeFileSync(join(folder, name + '.html'), await build({ emit: false }))
for (const type of [chromium, webkit]) {
  const b = await type.launch(
    type === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    for (const width of [1440, 320]) {
      const phone = width === 320
      for (const stage of [true, false]) {
        const name = stage ? 'orchard' : 'sparks',
          label = type.name() + width + name
        const p = await b.newPage({
          viewport: { width, height: phone ? 690 : 906 },
          isMobile: phone,
          hasTouch: phone,
          reducedMotion: 'reduce',
        })
        p.setDefaultTimeout(12000)
        const errors = []
        p.on('pageerror', err => {
          console.log(err.message.slice(0, 112))
          errors.push(err.message)
        })
        p.on('request', r => {
          if (!/^(file:|data:|blob:)/.test(r.url())) errors.push('network')
        })
        const pic = tag => p.screenshot({ path: join(folder, label + '-' + tag + '.png') })
        const click = q => (phone ? p.tap(q) : p.click(q))
        const panel = p.locator('#watchPanel[open]')
        const read = q => p.locator(q).textContent()
        await p.goto(pathToFileURL(join(folder, name + '.html')).href + '#' + name)
        await p
          .locator(stage ? '#debug' : '#workspace[data-ready=true]')
          .first()
          .waitFor()
        await pic('start')
        const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        assert.ok((await overflow()) <= 1)
        await click('#debug')
        await panel.waitFor()
        assert.equal(await p.inputValue('#watchKey'), 'tick')
        const add = async (field, test, value) => {
          await p.selectOption('#watchKey', field)
          await p.selectOption('#watchOp', test)
          if (value !== undefined) await p.fill('#watchNumber', String(value))
          await click('#watchAdd')
        }
        await add('tick', 'equal', 7)
        await add('tick', 'equal', 7)
        assert.match(await read('#watchNote'), /already/)
        const field = stage ? 'score' : 'lit',
          mark = stage ? 45 : 37,
          end = stage ? 366 : 145
        await add(field, 'minimum', stage ? 50 : 2)
        await add('won', 'on')
        assert.equal(await p.locator('#watchRules li').count(), 3)
        await pic('setup')
        await click('#watchClose')
        await click('#demo')
        const wait = async n => {
          await p.waitForFunction(
            t =>
              document.getElementById('watchPanel').open &&
              document.getElementById('watchNow').textContent === 'Tick ' + t,
            n,
            { timeout: 15000 },
          )
          await p.waitForTimeout(90)
          assert.equal(await read('#watchNow'), 'Tick ' + n)
        }
        await wait(7)
        assert.equal(await read('#watchHeading'), 'Breakpoint reached')
        await click('#watchStep')
        await wait(8)
        assert.equal(await read('#watchHeading'), 'Run inspector')
        await click('#watchPlay')
        await wait(mark)
        await click('#watchFilter')
        assert.equal(await p.locator('#watchValues tr.hit').count(), 1)
        const cols = await p.locator('#watchValues .hit td').allTextContents()
        assert.deepEqual(cols, stage ? ['0', '100'] : ['1', '2'])
        await pic('hit')
        assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
        const [download] = await Promise.all([p.waitForEvent('download'), click('#watchSave')])
        const data = JSON.parse(readFileSync(await download.path()))
        assert.equal(data.source, 'Recording')
        assert.equal(data.hit.tick, mark)
        assert.equal(data.before.tick, mark - 1)
        assert.equal(data.now[field], stage ? 100 : 2)
        assert.equal(data.hit.stops[0].field, field)
        await click('#watchPlay')
        await wait(end)
        assert.equal(await p.isDisabled('#watchStep'), true)
        assert.match(await read('#watchReason'), /won/)
        await click('#watchPlay')
        // Replay an old step a second time. The timeline's future must stay.
        const seek = p.locator('#seek')
        await seek.evaluate((s, t) => {
          s.value = String(t)
          s.dispatchEvent(new Event('input', { bubbles: true }))
        }, mark - 1)
        await click('#play')
        await wait(mark)
        assert.equal(await seek.evaluate(s => s.max), String(end))
        await click('#watchRules li:nth-child(2) button')
        assert.equal(await p.locator('#watchRules li').count(), 2)
        await click('#watchPlay')
        await wait(end)
        await click('#watchClose')
        await click('#stop')
        await click('#debug')
        await click('#watchRules li:last-child button')
        await click('#watchRules li:first-child button')
        assert.equal(await p.locator('#watchRules li').count(), 0)
        await click('#watchClose')
        assert.deepEqual(errors, [])
        const row = {
          browser: type.name(),
          version: b.version(),
          name,
          width,
          mark,
          field,
          change: cols,
          continued: end,
          restored: end,
          conditions: 3,
        }
        result.push(row)
        console.log(label, mark, cols, end)
        await p.close()
      }
    }
  } finally {
    await b.close()
  }
}
if (values.out) writeFileSync(values.out, JSON.stringify(result, null, 2) + '\n')
