import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright-core'
import { importFBX } from '@veyra-lang/engine/fbx'
import { assetInfo, assetBytes, createPose, decodeAsset } from '@veyra-lang/engine/assets'
import { buildStage } from '../web/studio/build.mjs'
import { plate } from '../tests/fbx-fixture.mjs'

mkdirSync('.tmp', { recursive: true })
const out = mkdtempSync(resolve('.tmp/fbx-')),
  html = join(out, 'studio.html')
writeFileSync(html, await buildStage({ emit: false }))
console.log(out)
const result = []
for (const t of [chromium, webkit]) {
  const browser = await t.launch(
    t === chromium ? { channel: 'chromium', args: ['--use-angle=metal'] } : {},
  )
  try {
    for (const width of [1360, 320]) {
      const mobile = width === 320,
        tag = t.name() + width
      const p = await browser.newPage({
        viewport: { width, height: mobile ? 568 : 820 },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: 'reduce',
      })
      const errors = []
      p.setDefaultTimeout(8500)
      p.on('pageerror', e => errors.push(e.message))
      p.on('request', r => {
        if (!/^(file:|data:|blob:)/.test(r.url())) errors.push('Unexpected network request')
      })
      p.on('console', m => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 132))
      })
      const el = key => p.locator(key)
      const hit = key => (mobile ? el(key).tap() : el(key).click())
      const shot = name => p.screenshot({ path: join(out, tag + '-' + name + '.png') })
      const upload = async (buffer, name) => {
        const [picker] = await Promise.all([p.waitForEvent('filechooser'), hit('#importAsset')])
        await picker.setFiles({
          name,
          buffer: Buffer.from(buffer),
          mimeType: 'application/octet-stream',
        })
      }
      const download = async id => {
        const [dl] = await Promise.all([p.waitForEvent('download'), hit(id)])
        return readFileSync(await dl.path())
      }
      try {
        await p.goto(pathToFileURL(html).href + '#orchard')
        await el('#canvas canvas').waitFor()
        if (mobile && !(await el('#tree').isVisible())) await hit('[data-pane=tree]:visible')
        await hit('#assets')
        await el('#fbxRate').selectOption('120')
        await upload(plate({ bad: true }), 'invalid.fbx')
        await el('#modalError').waitFor()
        assert.equal(await el('#clipEditor').count(), 0)
        await upload(plate(), 'Sail.FBX')
        await el('#clipPreview').waitFor()
        assert.match(await el('#clipEditor').innerText(), /Sail\.glb/)
        assert.match(await el('#clipEditor').innerText(), /Triangles 2/)
        assert.match(await el('#clipSelect option:checked').textContent(), /Crossing/)
        await shot('clip')
        const file = await download('#clipDownload')
        const { asset } = importFBX(plate(), { name: 'Sail.FBX', sampleRate: 120 })
        assert.deepEqual(file, Buffer.from(assetBytes(asset)))
        await hit('#clipApply')
        await el('#modal').waitFor({ state: 'hidden' })
        await hit('#export')
        const level = JSON.parse(await download('#saveScene'))
        const saved = level.assets.find(s => s.name === asset.name)
        assert.equal(saved.kind, 'glb')
        assert.deepEqual(file, Buffer.from(assetBytes(saved)))
        const pose = createPose(decodeAsset(saved))
        pose.seek(0, 0.5)
        assert.ok(Math.abs(pose.bounds.min.x - 1.3) < 1e-5)
        assert.ok(level.nodes.some(n => n.asset === saved.id && n.clip.index === 0))
        assert.deepEqual(errors, [])
        const stats = assetInfo(saved)
        result.push({
          browser: t.name(),
          version: browser.version(),
          width,
          vertices: stats.vertices,
          triangles: stats.triangles,
          clips: stats.clips.length,
          glb: stats.bytes,
          rejected: true,
        })
        console.log(tag, 'OK')
      } catch (e) {
        console.log((await p.locator('body').innerText()).slice(-418), errors)
        await shot('error')
        throw e
      } finally {
        await p.close()
      }
    }
  } finally {
    await browser.close()
  }
}
const index = process.argv.indexOf('--out')
if (index > 0) writeFileSync(process.argv[index + 1], JSON.stringify(result, null, 2) + '\n')
