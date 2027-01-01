import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { buildStage } from '../web/studio/build.mjs'
import { Stage, readScene, controls } from '@veyra-lang/engine'

const {
  values: { out },
} = parseArgs({ options: { out: { type: 'string' } } })
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/composer-'))
const target = join(dir, 'index.html')
console.log(dir)
writeFileSync(target, await buildStage({ emit: false }))
const results = []
for (const driver of [chromium, webkit]) {
  const browser = await driver.launch(
    driver === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    for (const width of [1440, 320]) {
      const mobile = width === 320,
        label = driver.name() + width
      const p = await browser.newPage({
        viewport: { width, height: mobile ? 720 : 906 },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: 'reduce',
        acceptDownloads: true,
      })
      const errors = []
      const observe = tab => {
        tab.on('pageerror', e => {
          console.error(e.message)
          errors.push(e.message)
        })
        tab.on('request', r => {
          if (!/^(file:|data:|blob:)/.test(r.url())) errors.push('not offline')
        })
        tab.setDefaultTimeout(10000)
      }
      observe(p)
      const hit = selector => (mobile ? p.tap(selector) : p.click(selector))
      const by = id => p.locator('#' + id)
      const click = id => hit('#' + id)
      const pane = id => hit('button[data-pane="' + id + '"]:visible')
      const shot = id => p.screenshot({ path: join(dir, label + '-' + id + '.png') })
      async function take(id) {
        await click('export')
        const [file] = await Promise.all([p.waitForEvent('download'), click(id)])
        return readFileSync(await file.path())
      }
      const number = async (id, v) => {
        await by(id).fill(String(v))
        await by(id).blur()
      }
      const choice = (id, v) => by(id).selectOption(v)
      try {
        await p.goto(pathToFileURL(target).href + '#orchard')
        await p.locator('#canvas canvas').waitFor()
        if (!(await by('tree').isVisible())) await pane('tree')
        await hit('[data-node="sign"]')
        if (!(await by('properties').isVisible())) await pane('properties')
        await click('animateKey')
        await click('pathFerry')
        assert.equal(await by('pathDuration').inputValue(), '2.75')
        await click('pathAdd')
        assert.equal(await p.locator('#pathWhich option').count(), 5)
        await number('pathY', 1.125)
        await choice('pathEase', 'easeOut')
        await number('pathDuration', 0.01)
        assert.match(await by('pathProblem').textContent(), /ticks/)
        assert.equal(await by('pathDuration').inputValue(), '2.75')
        await number('pathDuration', 4.5)
        await click('pathUndo')
        assert.equal(await by('pathDuration').inputValue(), '2.75')
        await number('pathDuration', 5.5)
        await click('pathPlay')
        await p.waitForTimeout(100)
        await click('pathPlay')
        await shot('motion')
        await click('pathApply')
        await pane('rules')
        await choice('prop-when', 'JUMPED')
        await choice('prop-when', 'COLLECTED')
        await choice('prop-from', 'first')
        await click('addCondition')
        await click('addCondition')
        await choice('prop-check-1-test', '==')
        await number('prop-check-1-value', 75)
        await choice('prop-match', 'any')
        await choice('prop-match', 'all')
        await choice('prop-do', 'win')
        await choice('prop-do', 'award')
        await choice('prop-do', 'win')
        await click('addRule')
        const rule = n => p.locator('[data-rule="' + n + '"]')
        assert.match(await rule(1).innerText(), /Score == 75/)
        await rule(1).locator('[data-command="edit"]').click()
        assert.equal(await by('prop-from').inputValue(), 'first')
        assert.equal(await by('prop-match').inputValue(), 'all')
        assert.equal(await by('prop-do').inputValue(), 'win')
        await number('prop-check-1-value', 100)
        await shot('conditions')
        await click('addRule')
        await rule(1).locator('[data-command="up"]').click()
        assert.match(await rule(0).innerText(), /Win level/)
        await rule(0).locator('[data-command="down"]').click()
        assert.match(await rule(1).innerText(), /Score == 100/)
        await choice('prop-when', 'FINISHED')
        await choice('prop-do', 'win')
        assert.ok(await by('addRule').isDisabled())
        await choice('prop-when', 'COLLECTED')
        assert.ok(await by('addRule').isEnabled())
        await rule(1).scrollIntoViewIfNeeded()
        await shot('rules')
        assert.deepEqual(
          await p.evaluate(() =>
            ['app', 'workspace', 'right', 'rules', 'ruleEditor']
              .map(id => [id, document.getElementById(id)])
              .filter(([, n]) => n?.clientWidth && n.scrollWidth > n.clientWidth + 1)
              .map(([k]) => k),
          ),
          [],
        )
        const scene = readScene((await take('saveScene')).toString())
        assert.deepEqual(scene.actions[1], {
          when: 'COLLECTED',
          source: 'first',
          target: null,
          do: 'win',
          value: 0,
          match: 'all',
          conditions: [
            { field: 'lights', test: '>=', value: 1 },
            { field: 'score', test: '==', value: 100 },
          ],
        })
        const path = scene.nodes.find(n => n.id === 'sign').track
        assert.deepEqual(
          path.keys.map(k => k.frame),
          [0, 96, 552, 606, 660],
        )
        assert.equal(path.keys[3].ease, 'easeOut')
        assert.equal(path.keys[3].y, 1.125)
        const sim = new Stage(scene)
        while (!sim.won && sim.state.tick < 100) sim.step(controls.right)
        assert.equal(sim.state.score, 300)
        assert.equal(sim.state.tick, 45)
        assert.equal(sim.events.at(-1).kind, 'FINISHED')
        const replay = sim.replay()
        const again = Stage.fromReplay(replay)
        assert.deepEqual(again.state, sim.state)
        again.dispose()
        sim.dispose()
        const file = join(dir, label + '.html')
        writeFileSync(file, await take('saveGame'))
        const game = await browser.newPage()
        observe(game)
        await game.goto(pathToFileURL(file).href)
        await game.locator('#game canvas').waitFor()
        await game.keyboard.down('ArrowRight')
        await game.locator('#finish').waitFor()
        await game.keyboard.up('ArrowRight')
        const result = await game.locator('#result').innerText()
        assert.match(result, /300 points.*0 falls/)
        await game.close()
        console.log(label, result)
        assert.deepEqual(errors, [])
        results.push({
          browser: driver.name(),
          version: browser.version(),
          width,
          tick: 45,
          result,
          score: 300,
          checks: scene.actions[1].conditions,
          frames: path.keys.map(k => k.frame),
          replayed: true,
        })
      } catch (error) {
        await shot('error')
        throw error
      } finally {
        await p.close()
      }
    }
  } finally {
    await browser.close()
  }
}
if (out) writeFileSync(out, JSON.stringify(results, null, 2) + '\n')
