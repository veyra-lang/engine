// Actual browser audio graphs, rendered into memory. No speaker, network
// requests, platform codecs or autoplay policy exceptions are needed.
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import { example } from './ports-fixtures.mjs'
import { stageSounds } from '../packages/engine/audio.mjs'

const tapes = ['orchard', 'sparks'].map(example)
tapes[0].scene.sounds = stageSounds
tapes[1].project.sounds = {
  cues: Object.fromEntries(tapes[1].project.events.map(e => [e.id, 'click'])),
}
const { outputFiles } = await build({
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import {connectAudio, webAudio, renderPCM,sampleAt,sampleRate} from './packages/engine/audio.mjs'
    import {Stage} from './packages/engine/runtime.mjs'
    import {Game} from './packages/engine/play/index.mjs'
    window.verifyMix=async tape=>{
      const game=(tape.scene?Stage:Game).fromReplay(tape)
      const count=sampleAt(game.loop.tick,game.loop.hz)+sampleRate
      const context=new OfflineAudioContext(2,count,sampleRate)
      const cues=[]
      const sink=webAudio(context)
      const sound=connectAudio(game,{output:{...sink,play(c){cues.push(c);sink.play(c)}}})
      await sound.resume()
      game.seek(0)
      while(game.stepRecorded()){}
      const first=JSON.stringify(cues)
      cues.length=0
      game.seek(23)
      game.seek(1)
      game.seek(0)
      if(cues.length)throw Error('Scrubbing emitted events.')
      while(game.stepRecorded()){}
      if(first!==JSON.stringify(cues))throw Error('Event schedule changed.')
      const result=await context.startRendering()
      if(sound.error)throw sound.error
      game.dispose()
      const expected=renderPCM(cues,count)
      let max=0,energy=0,total=0
      for(let channel=0;channel<2;channel++){
        const actual=result.getChannelData(channel)
        for(let i=0;i<actual.length;i++){
          const a=actual[i]*32768
          max=Math.max(max,Math.abs(a-expected[i*2+channel]))
          energy+=a*a
          total+=expected[i*2+channel]**2
        }
      }
      return {events:cues.length,frames:count,max,ratio:energy/total}
    }
  `,
  },
})
const root = process.argv.find(arg => arg.startsWith('http://127.0.0.1:'))
async function inspectPlayer(browser, stage) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 940 },
    acceptDownloads: true,
  })
  const errors = []
  context.setDefaultTimeout(18000)
  try {
    await context.addInitScript(() => {
      window.starts = []
      class SilentGraph extends OfflineAudioContext {
        constructor() {
          super(2, 240000, 24000)
        }
        createBufferSource() {
          const source = super.createBufferSource(),
            start = source.start.bind(source)
          source.start = (at, ...args) => {
            window.starts.push(at)
            return start(at, ...args)
          }
          return source
        }
        close() {}
      }
      Object.defineProperty(globalThis, 'AudioContext', { value: SilentGraph })
    })
    const page = await context.newPage()
    page.on('pageerror', err => errors.push(err.message))
    await page.goto(root + 'studio/' + (stage ? 'index.html#orchard' : 'play.html#sparks'))
    await page.locator(stage ? '#canvas canvas' : '#workspace[data-ready=true]').waitFor()
    if (!stage) await page.locator('button[data-pane="tune"]:visible').click()
    await page.selectOption('#prop-sounds', 'on')
    if (!stage) await page.selectOption('#prop-sound-event-light', 'click')
    await page.fill('#prop-sound-volume', '0.4')
    await page.locator('#prop-sound-volume').blur()
    const file = async selector => {
      await page.click(stage ? '#export' : '#publish')
      const [download] = await Promise.all([page.waitForEvent('download'), page.click(selector)])
      return read(await download.path(), 'utf8')
    }
    const p = JSON.parse(await file(stage ? '#saveScene' : '#editable'))
    assert.equal(p.sounds.volume, 0.4)
    assert.equal(p.sounds.cues[stage ? 'JUMPED' : 'light'], stage ? 'jump' : 'click')
    const html = await file(stage ? '#saveGame' : '#offline')
    await page.click('#play')
    if (!stage) await page.keyboard.press('Space')
    await page.waitForFunction(() => window.starts.length > 0)
    await page.click('#stop')
    const standalone = await context.newPage()
    standalone.on('pageerror', err => errors.push(err.message))
    const path = root + 'sound-test.html',
      requests = []
    await standalone.route('**/*', route => {
      if (route.request().url() === path)
        return route.fulfill({ contentType: 'text/html', body: html })
      requests.push(route.request().url())
      return route.abort()
    })
    await standalone.goto(path)
    await standalone.locator('#mute').waitFor()
    if (stage) await standalone.click('#restart')
    else {
      await standalone.click('#play')
      await standalone.keyboard.press('Space')
    }
    await standalone.waitForFunction(() => window.starts.length > 0)
    await standalone.setViewportSize({ width: 320, height: 568 })
    await standalone.click('#mute')
    assert.equal(await standalone.locator('#mute').textContent(), 'Unmute')
    assert.ok(
      await standalone.evaluate(() => {
        const box = document.getElementById('mute').getBoundingClientRect()
        return (
          box.left >= 0 &&
          box.right <= innerWidth &&
          document.documentElement.scrollWidth <= innerWidth
        )
      }),
    )
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
    console.log(
      browser.browserType().name(),
      stage ? 'stage' : 'board',
      'editor and standalone audio checked',
    )
  } finally {
    await context.close()
  }
}

for (const browserType of [chromium, webkit]) {
  const browser = await browserType.launch({
    headless: true,
    ...(process.platform === 'darwin' && browserType === chromium ? { channel: 'chromium' } : {}),
  })
  try {
    const page = await browser.newPage()
    const requests = []
    page.on('request', req => requests.push(req.url()))
    await page.addScriptTag({ content: outputFiles[0].text })
    for (const tape of tapes) {
      const report = await page.evaluate(t => window.verifyMix(t), tape)
      console.log(browserType.name(), tape.format, report)
      assert.ok(report.events > 1)
      assert.ok(report.max <= 2, 'The device graph shifted or doubled a cue.')
      assert.ok(Math.abs(report.ratio - 1) < 0.005)
    }
    assert.deepEqual(requests, [])
    if (root) for (const stage of [true, false]) await inspectPlayer(browser, stage)
  } finally {
    await browser.close()
  }
}
