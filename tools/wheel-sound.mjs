import { chromium, webkit } from 'playwright-core'
import { build } from 'esbuild'
import { buildWheel } from '../web/wheel/build.mjs'
import { wheelFiles } from '../web/wheel/pack.mjs'
import { motor, delivery } from './wheel-routes.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const engine = process.argv.includes('--webkit') ? webkit : chromium
const out = resolve('.tmp/wheel-sound', engine.name())
mkdirSync(out, { recursive: true })
const bundle = await build({
  entryPoints: ['web/wheel/foley.mjs'],
  bundle: true,
  format: 'iife',
  globalName: 'ink',
  write: false,
  plugins: [wheelFiles],
})
const browser = await engine.launch({ headless: true })
try {
  const lab = await browser.newPage()
  await lab.addScriptTag({ content: bundle.outputFiles[0].text })
  const vm = motor()
  const tape = delivery(vm, 1)
  vm.start(1)
  const { s, a, e } = vm
  const frames = []
  for (const [n, key] of tape.actions) {
    for (let i = 0; i < n; i++) {
      e.advance(key)
      frames.push(
        Object.fromEntries(
          [
            'cs',
            'side',
            'support',
            'grounded',
            'phase',
            'touchdown',
            'impact',
            'pace',
            'slip',
            'spin',
            'rolling',
            'charge',
            'brakeTime',
            'signal',
            'sequence',
            'pocket',
            'prizeAge',
            'lastPower',
            'vy',
          ].map(k => [k, s[k]]),
        ),
      )
    }
  }
  assert.ok(frames.some(s => !s.grounded))
  const { report, pcm } = await lab.evaluate(
    async ({ frames, kinds, save }) => {
      const Hz = 24000
      const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext
      function metric(arr) {
        let sum = 0,
          top = 0,
          high = 0,
          hash = 1
        for (let i = 0; i < arr.length; i++) {
          const v = arr[i]
          sum += v * v
          top = Math.max(top, Math.abs(v))
          if (i > 0) high += (v - arr[i - 1]) ** 2
          hash = Math.imul(hash ^ ((v * 16777216) | 0), 16777619) >>> 0
        }
        return {
          peak: top,
          rms: Math.sqrt(sum / arr.length),
          edge: Math.sqrt(high / Math.max(sum, 1e-10)),
          hash,
        }
      }
      function sandbox(sec, wheel) {
        const ctx = new Context(1, Math.ceil(Hz * sec), Hz),
          f = ink.foley(() => ctx)
        f.equip(wheel)
        f.set(true)
        return { ctx, f }
      }
      async function run(wheel, on) {
        const { ctx, f } = sandbox(frames.length / 120 + 0.61, wheel)
        if (!on) f.set(false)
        for (let i = 0; i < frames.length; i++) {
          f.observe(frames[i], { kind: kinds }, i / 120)
          if ((i & 1) === 1 || i === frames.length - 1) f.mix(i / 120)
        }
        const arr = (await ctx.startRendering()).getChannelData(0)
        f.destroy()
        return arr
      }
      async function ride(kind, wheel, mode = 'travel', duration = 0.872) {
        const { ctx, f } = sandbox(duration + 0.17, wheel)
        const board = { kind: [kind] }
        const ticks = Math.round(120 * duration)
        for (let i = 0; i < ticks + 1; i++) {
          const t = i / 120,
            v = mode === 'rest' ? 0 : 5.76
          const grounded = i < ticks && mode !== 'air'
          f.observe(
            {
              support: 0,
              grounded,
              sequence: 0,
              pocket: 0,
              phase: 0,
              cs: v * t,
              spin: v / 0.756,
              rolling: (v * t) / 0.756,
              slip: mode === 'slide' ? 1.9 : 0,
              brakeTime: 0,
              charge: 0,
              pace: v,
              side: mode === 'slide' ? 1 : 0,
              touchdown: i === 0 && mode === 'land' ? 32 : 0,
              impact: 0.861,
            },
            board,
            t,
          )
          if (!(i % 2) || i === ticks) f.mix(t)
        }
        const arr = (await ctx.startRendering()).getChannelData(0)
        f.destroy()
        return arr
      }
      const report = { surfaces: [], wheels: [], motions: {}, tracks: [] }
      for (let k = 0; k < 21; k++) report.surfaces.push(metric(await ride(k, 0)))
      for (let k = 0; k < 40; k++) report.wheels.push(metric(await ride(1, k)))
      for (const m of ['rest', 'air', 'slide', 'land', 'travel'])
        report.motions[m] = metric(await ride(1, 0, m))
      let pcm = ''
      const raw = arr => {
        const bytes = new Uint8Array(
          Int16Array.from(arr, n => Math.max(-32767, Math.min(32767, Math.round(n * 32767))))
            .buffer,
        )
        for (let j = 0; j < bytes.length; j += 8192)
          pcm += String.fromCharCode(...bytes.subarray(j, j + 8192))
      }
      for (const w of [0, 19]) {
        const audio = await run(w, true)
        report.tracks.push(metric(audio))
      }
      report.muted = metric(await run(0, false))
      if (save) {
        for (const [tile, id] of [
          [1, 0],
          [10, 0],
          [19, 0],
          [1, 19],
          [10, 19],
          [19, 19],
          [1, 32],
          [10, 32],
          [19, 32],
        ]) {
          const arr = await ride(tile, id, 'land', 1.415)
          raw(arr)
        }
      }
      return { report, pcm: save ? btoa(pcm) : '' }
    },
    { frames, kinds: [...a.deck.kind], save: process.argv.includes('--listen') },
  )
  writeFileSync(join(out, 'sound.json'), JSON.stringify(report, null, 2))
  if (pcm) writeFileSync(join(out, 'shelf.pcm'), Buffer.from(pcm, 'base64'))
  for (const rows of [report.surfaces, report.wheels, report.tracks]) {
    assert.equal(new Set(rows.map(r => r.hash)).size, rows.length)
    assert.ok(rows.every(v => v.peak < 0.98 && v.rms > 0.00015 && Number.isFinite(v.edge)))
  }
  assert.equal(report.muted.peak, 0)
  assert.equal(report.motions.rest.peak, 0)
  assert.equal(report.motions.air.peak, 0)
  assert.ok(report.motions.slide.rms > report.motions.travel.rms)
  assert.ok(report.motions.land.peak > report.motions.travel.peak)
  console.log(
    engine.name(),
    report.surfaces.length,
    'surfaces',
    report.wheels.length,
    'wheels',
    frames.length,
    'live simulation steps, no clipping or sound when muted',
  )
  await lab.close()
  await buildWheel(out, { inspect: true })
  const page = await browser.newPage({ viewport: { width: 1140, height: 768 } })
  const errors = []
  page.on('pageerror', err => errors.push(String(err)))
  await page.goto(pathToFileURL(join(out, 'wheel/index.html')).href + '?shop=1#look=0-19')
  await page.locator('#testRide').click()
  const snapshot = async n => page.evaluate(n => window.__moonwheelInspect.advance(n).sound, n)
  await page.waitForFunction(() => window.__moonwheelInspect.snapshot().sound.ready, undefined, {
    timeout: 5000,
  })
  const first = await snapshot(85)
  assert.equal(first.cheese, 19)
  assert.ok(first.surface >= 0)
  for (let n = 0; n < 40; n++) assert.ok((await snapshot(22)).voices <= 27)
  await page.locator('#pause').click()
  assert.equal((await snapshot(0)).surface, -1)
  assert.deepEqual(errors, [])
  console.log(
    'Shop test ride, wheel selection, physical contact, bounded playback and pause passed',
  )
} finally {
  await browser.close()
}
