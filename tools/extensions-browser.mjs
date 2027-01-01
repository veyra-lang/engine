import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { buildGames } from '../web/studio/games/build.mjs'
import { buildStage } from '../web/studio/build.mjs'
import { positionExamples } from '../web/studio/position-examples.mjs'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/extensions-'))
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
        p.setDefaultTimeout(15000)
        const errors = []
        p.on('pageerror', err => {
          console.log(err.message.slice(0, 125))
          errors.push(err.message)
        })
        p.on('request', r => {
          if (!/^(file:|data:|blob:)/.test(r.url())) errors.push('network')
        })
        const pic = tag => p.screenshot({ path: join(folder, label + '-' + tag + '.png') })
        const click = q => (phone ? p.tap('#' + q) : p.click('#' + q))
        const panel = p.locator('#positionPanel[open]')
        const read = q => p.locator('#' + q).textContent()
        const open = async () => {
          await click('projects')
          await click('positionTools')
          await panel.waitFor()
        }
        const preview = async () => {
          await click('positionPreview')
          await p.waitForFunction(
            () => !document.getElementById('positionPreview').hasAttribute('aria-busy'),
          )
          return read('positionSummary')
        }
        await p.goto(pathToFileURL(join(folder, name + '.html')).href + '#' + name)
        await p.locator(stage ? '#debug' : '#workspace[data-ready=true]').waitFor()
        await open()
        const defaultValue = await p.inputValue('#positionAmount')
        assert.equal(await p.inputValue('#positionCode'), positionExamples[0][1])
        const [download] = await Promise.all([p.waitForEvent('download'), click('positionSave')])
        const raw = readFileSync(await download.path())
        assert.equal(raw.toString(), positionExamples[0][1])
        await p.fill(
          '#positionCode',
          'pub fn arrange(count:int, selected:int, amount:double) {while true {}}',
        )
        assert.match(await preview(), /ran out/)
        assert.equal(await p.isDisabled('#positionApply'), true)
        await p.fill('#positionCode', 'pub fn arrange() {}')
        assert.match(await preview(), /Define/)
        await p.setInputFiles('#positionFile', {
          name: 'move.vey',
          mimeType: 'text/plain',
          buffer: raw,
        })
        await p.waitForFunction(() => document.getElementById('positionExample').value === '4')
        assert.match(await preview(), /1 object/)
        await p.fill('#positionAmount', '1')
        assert.equal(await p.isDisabled('#positionApply'), true)
        await p.selectOption('#positionExample', stage ? '2' : '1')
        const count = await preview()
        console.log(label, count)
        assert.ok(!(await p.isDisabled('#positionApply')))
        const before = await read('positionList')
        await pic('ready')
        assert.ok(await panel.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
        if (stage) {
          assert.ok(await p.isVisible('#positionPages'))
          await click('positionNext')
          assert.match(await read('positionPage'), /2 \/ 2/)
          await click('positionPrevious')
          assert.equal(await read('positionList'), before)
        }
        await click('positionApply')
        await panel.waitFor({ state: 'detached' })
        await open()
        await p.selectOption('#positionExample', stage ? '2' : '1')
        assert.match(await preview(), /No changes/)
        assert.ok(await p.isDisabled('#positionApply'))
        await click('positionCancel')
        await p.keyboard.press('Control+z')
        await open()
        await p.selectOption('#positionExample', stage ? '2' : '1')
        assert.equal(await preview(), count)
        assert.equal(await read('positionList'), before)
        await click('positionCancel')
        assert.deepEqual(errors, [])
        result.push({
          browser: type.name(),
          version: b.version(),
          name,
          width,
          count,
          defaultValue,
          roundtrip: true,
          undo: true,
          failed: 2,
        })
        await p.close()
      }
    }
  } finally {
    await b.close()
  }
}
if (values.out) writeFileSync(values.out, JSON.stringify(result, null, 2) + '\n')
