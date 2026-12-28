// Run the integration example exactly as written. Check both ownership
// boundaries by reusing the host and then disposing it completely.
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'

const manual = read('manual/lighting.md', 'utf8')
const source = manual.split('```js\n')[1]?.split('\n```')[0]
assert.ok(source?.includes('const light = createLighting('))
const code = await build({
  alias: {
    '@veyra-lang/engine/render': resolve('packages/engine/render/index.mjs'),
    '@veyra-lang/engine/lighting': resolve('packages/engine/lighting/index.mjs'),
  },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  target: 'es2022',
  stdin: {
    resolveDir: process.cwd(),
    contents:
      source +
      `
  const gl=renderer.getContext()
  function disposeExample(){
    light.dispose()
    light.dispose()
    for(const obj of [sphere,floor]){
      obj.material.dispose()
      obj.geometry.dispose()
    }
    for(const tex of Object.values(maps))tex.dispose()
    return {...renderer.info.memory}
  }
  window.verifyResources=()=>{
    // The host may discard the default framebuffer between browser tasks.
    light.render(0.5)
    const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    const colours=new Set()
    for(let i=0;i<pixels.length;i+=4)colours.add((pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2])
    const baseline=disposeExample()
    const samples=[]
    for(let n=0;n<3;n++){
      const room=sunRoom(renderer.domElement,{renderer,quality:'balanced'})
      room.size(640,380,1)
      for(const preset of ['honey','blue','storm']){
        room.api.apply({preset})
        room.api.compare('scattering',0.61)
        room.api.render(0.5)
        room.api.compare(null)
        room.api.render(0.8)
        room.api.apply({quality:'economy'})
        room.api.render(0.5)
        room.api.apply({quality:'balanced'})
        room.api.render(0.8)
      }
      const peak={...renderer.info.memory}
      const saved=room.api.stats()
      room.dispose()
      samples.push({peak,after:{...renderer.info.memory},bytes:saved.memory.estimatedBytes})
    }
    renderer.dispose()
    return {colours:colours.size,baseline,samples,end:{...renderer.info.memory},error:gl.getError()}
  }
  import {sunRoom} from './web/lighting/sun-room.mjs'
  `,
  },
})
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'darwin' ? { channel: 'chromium', args: ['--use-angle=metal'] } : {}),
})
try {
  const errors = []
  const page = await browser.newPage()
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', message => {
    if (message.type() === 'error' || /INVALID_(?:OPERATION|ENUM|VALUE)/.test(message.text()))
      errors.push(message.text().slice(-300))
  })
  await page.route(/^https?:/, route => {
    errors.push('External request.')
    return route.abort()
  })
  await page.setContent('<canvas width="480" height="300"></canvas>')
  await page.addScriptTag({ content: code.outputFiles[0].text })
  assert.deepEqual(errors, [])
  const proof = await page.evaluate(() => window.verifyResources())
  assert.deepEqual(errors, [])
  console.log(JSON.stringify(proof))
  assert.equal(proof.error, 0)
  assert.ok(proof.colours > 1200)
  const zero = { buffers: 0, programs: 0, textures: 0, targets: 0, workspace: 0 }
  assert.deepEqual(proof.end, zero)
  for (const sample of [proof.baseline, ...proof.samples.map(s => s.after)]) {
    assert.ok(sample.workspace > 0)
    assert.deepEqual({ ...sample, workspace: 0 }, zero)
  }
  for (const sample of proof.samples) {
    assert.deepEqual(sample, proof.samples[0])
    assert.ok(
      sample.peak.buffers > 0 &&
        sample.peak.textures > 0 &&
        sample.peak.programs > 0 &&
        sample.peak.targets > 0,
    )
    assert.ok(sample.bytes > 0)
  }
} finally {
  await browser.close()
}
