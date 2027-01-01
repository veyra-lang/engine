// Exercise the real IndexedDB implementation and visible controls in two
// independent, disposable profiles. No user's editor database is opened.
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { build } from 'esbuild'

const params = process.argv.slice(2)
mkdirSync('.tmp', { recursive: true })
const shots = mkdtempSync('.tmp/versions-')
const { outputFiles } = await build({
  entryPoints: ['web/studio/library.mjs'],
  format: 'iife',
  globalName: 'LocalStudio',
  platform: 'browser',
  bundle: true,
  write: false,
})
let base = params.find(k => k.startsWith('http://127.0.0.1:'))
let server
if (!base) {
  server = spawn(process.execPath, ['tools/serve.mjs', '0'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const reader = createInterface({ input: server.stdout })
  base = (await once(reader, 'line'))[0]
  reader.close()
}
try {
  for (const engine of [chromium, webkit]) {
    if (params.includes('--chromium') && engine !== chromium) continue
    if (params.includes('--webkit') && engine !== webkit) continue
    const b = await engine.launch(
      engine === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
    )
    try {
      const raw = await b.newPage()
      await raw.route('**/versions-test', r =>
        r.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><title>Version store</title>',
        }),
      )
      await raw.goto(base + 'versions-test')
      await raw.addScriptTag({ content: outputFiles[0].text })
      const checked = await raw.evaluate(async () => {
        const a = await LocalStudio.library('game'),
          b = await LocalStudio.library('game')
        const save = async (s, i) => {
          s.save(
            { format: 'veyra.game.1', name: 'project ' + i, objects: [{}], source: 'ready ' + i },
            'pending ' + i,
          )
          if (!(await s.flush())) throw Error('write failed')
        }
        async function reject(fn) {
          try {
            await fn()
          } catch {
            return true
          }
          throw Error('Expected failure')
        }
        await save(a, 0)
        const first = a.id
        const v = await a.saveVersion('Original')
        await reject(() => a.saveVersion('duplicate'))
        b.activate((await b.open(a.id)).info)
        await save(a, 1)
        await reject(() => b.saveVersion('stale'))
        await save(b, 2)
        if (b.id === a.id) throw Error('Concurrent write was not separated.')
        await reject(() => b.openVersion(v[0].key))
        for (let i = 1; i < 12; i++) {
          if (i !== 1) await save(a, i)
          await a.saveVersion('Revision ' + i)
        }
        const full = await a.open(first)
        await save(a, 12)
        await reject(() => a.saveVersion('Too many'))
        const copy = await a.openVersion(v[0].key)
        const newer = await a.open(first)
        if (copy.info.id === first || copy.info.id === b.id || copy.info.versions)
          throw Error('bad copy id')
        if (copy.draft !== 'pending 0' || copy.data.source !== 'ready 0')
          throw Error('draft mixed with working code')
        if (newer.data.source !== 'ready 12' || newer.draft !== 'pending 12')
          throw Error('current project overwritten')
        await a.removeVersion(v[0].key)
        await a.saveVersion('Replacement')
        await reject(() => a.openVersion(v[0].key))
        a.activate(copy.info)
        await reject(() => a.remove(newer.info))
        await a.remove((await a.open(first)).info)
        const keys = await new Promise((resolve, reject) => {
          const open = indexedDB.open('veyra-studio', 1)
          open.onsuccess = () => {
            const db = open.result
            const req = db.transaction('projects').objectStore('projects').getAllKeys()
            req.onsuccess = () => {
              resolve(req.result)
              db.close()
            }
            req.onerror = () => reject(req.error)
          }
          open.onerror = () => reject(open.error)
        })
        return [
          full.info.versions.length,
          keys.some(k => Array.isArray(k) && k.includes(first)),
          (await a.list()).length,
        ]
      })
      assert.deepEqual(checked, [12, false, 2])
      await raw.close()
      for (const stage of [true, false])
        for (const width of [1360, 320]) {
          const p = await b.newPage({
            viewport: { width, height: 850 },
            hasTouch: width < 500,
            isMobile: width < 500,
          })
          p.setDefaultTimeout(9000)
          const errors = []
          p.on('pageerror', e => errors.push(e.message))
          const hit = selector =>
            width < 500 ? p.locator(selector).tap() : p.locator(selector).click()
          const field = stage ? '#prop-name' : '#param-pointsPerLens'
          const first = stage ? 'Gold ferry' : '150',
            second = stage ? 'Blue ferry' : '200'
          const ready = () =>
            p.locator(stage ? '#canvas canvas' : '#workspace[data-ready=true]').waitFor()
          const nav = async () => {
            if (!stage) await hit('button[data-pane=tune]:visible')
          }
          const saved = async () => {
            await p.locator((stage ? '#app' : '#workspace') + '[data-storage=saved]').waitFor()
            await p.waitForURL(/#draft\/[a-f0-9]{32}$/)
            return p.url()
          }
          const change = async value => {
            await p.fill(field, value)
            await p.locator(field).press('Tab')
            return saved()
          }
          const versions = async () => {
            await hit('#projects')
            await hit('#versionHistory summary')
          }
          try {
            await p.goto(
              base + (stage ? 'studio/index.html#empty/en' : 'studio/play.html#prism/en'),
            )
            await ready()
            await nav()
            const original = await change(first)
            await versions()
            await p.fill('#versionName', 'Before the storm')
            await hit('#saveVersion')
            await p.locator('[data-version]').waitFor()
            assert.ok(await p.locator('#saveVersion').isDisabled())
            assert.ok(
              (await p.locator('#versionHistory').textContent()).includes('Before the storm'),
            )
            await p.keyboard.press('Escape')
            await change(second)
            await p.reload()
            await ready()
            await nav()
            assert.equal(await p.inputValue(field), second)
            await versions()
            await p.locator('[data-version]').scrollIntoViewIfNeeded()
            const overflow = await p.evaluate(() =>
              ['#versionHistory', '#modal'].some(sel => {
                const el = document.querySelector(sel)
                return el && el.scrollWidth > el.clientWidth + 2
              }),
            )
            assert.equal(overflow, false)
            await p.screenshot({
              path: join(shots, engine.name() + '-' + stage + '-' + width + '.png'),
            })
            await hit('[data-version]')
            await p.waitForURL(url => url.href !== original)
            const copy = await saved()
            assert.notEqual(copy, original)
            await nav()
            assert.equal(await p.inputValue(field), first)
            await p.goto(original)
            await p.reload()
            await ready()
            await nav()
            assert.equal(await p.inputValue(field), second)
            await versions()
            await hit('[data-remove-version]')
            assert.equal(await p.locator('[data-version]').count(), 1)
            await hit('[data-remove-version]')
            await p.locator('[data-version]').waitFor({ state: 'detached' })
            assert.deepEqual(errors, [])
            console.log(
              engine.name(),
              stage ? 'stage' : 'game',
              width,
              'saved, restored independently and removed a local version',
            )
          } catch (err) {
            await p.screenshot({ path: join(shots, 'error.png') })
            console.log(shots, errors)
            throw err
          } finally {
            await p.close()
          }
        }
    } finally {
      await b.close()
    }
  }
} finally {
  server?.kill()
}
