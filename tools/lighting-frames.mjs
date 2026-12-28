// Produce matched stills by rendering the real scene without a DOM overlay.
// No source images, remote requests or browser page are needed.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync as write } from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { parseArgs } from 'node:util'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { channels, looks, qualities } from '../packages/engine/lighting/presets.mjs'
import { effects } from '../web/lighting/catalog.mjs'

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    width: { type: 'string', default: '1200' },
    height: { type: 'string', default: '760' },
    time: { type: 'string', default: '0.5' },
    preset: { type: 'string', default: 'honey' },
    format: { type: 'string', default: 'webp' },
    quality: { type: 'string', default: 'cinema' },
    amount: { type: 'string', default: '1' },
    covers: { type: 'boolean' },
    hero: { type: 'boolean' },
    only: { type: 'string' },
  },
})
assert.ok(values.out, 'Use --out NEW_SCRATCH_DIRECTORY')
const { format, preset, quality } = values
const width = Number(values.width),
  height = Number(values.height),
  time = Number(values.time),
  amount = Number(values.amount)
assert.ok(
  [width, height].every(x => Number.isInteger(x) && x >= 160 && x <= 4096) &&
    width * height <= 3350000,
  'Maximum image area is 3,350,000 pixels.',
)
assert.ok(time >= 0 && time <= 24 && amount > 0 && amount <= 1)
assert.ok(Object.hasOwn(looks, preset) && Object.hasOwn(qualities, quality))
assert.ok(['webp', 'png'].includes(format))
const selection = values.hero ? [] : values.only ? values.only.split(',') : channels
assert.ok(
  selection.every(id => channels.includes(id)) && new Set(selection).size === selection.length,
)
const out = resolve(values.out)
mkdirSync(out)
const options = { width, height, time, amount, preset, format, quality }
const manifest = { ...options, camera: 'Sun Room home camera', effects: [], covers: [] }
const code = await build({
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  target: 'es2022',
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import {sunRoom} from './web/lighting/sun-room.mjs'
    import {lightingSource,compileLighting} from './packages/engine/lighting/index.mjs'
    const {width,height,time,amount,preset,format,quality}=${JSON.stringify(options)}
    const canvas=document.createElement('canvas'),result=document.createElement('canvas')
    result.width=width;result.height=height
    const ctx=result.getContext('2d',{alpha:false,willReadFrequently:true})
    ctx.imageSmoothingEnabled=true
    ctx.imageSmoothingQuality='high'
    const room=sunRoom(canvas,{preset,quality})
    room.size(width,height,2)
    function frame(){
      ctx.drawImage(canvas,0,0,width,height)
      const image=result.toDataURL('image/'+format,.95)
      if(!image.startsWith('data:image/'+format+';'))throw Error('Unsupported output format')
      return image.split(',')[1]
    }
    function configure(name,values={}){
      const program=compileLighting(lightingSource({preset:name,values}))
      room.api.apply({preset:name,program})
    }
    window.capturePair=id=>{
      configure(preset,{[id]:amount})
      room.api.compare(id,0)
      const metrics=room.api.render(time)
      const on=frame(),a=ctx.getImageData(0,0,width,height).data
      room.api.compare(id,1)
      const off=frame(),b=ctx.getImageData(0,0,width,height).data
      room.api.compare(id,0)
      if(frame()!==on)throw Error('Moving the split changed a cached frame')
      let changed=0,peak=0,total=0
      for(let i=0;i<a.length;i+=4){
        const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
        if(d>=5)changed++
        peak=Math.max(peak,d);total+=d
      }
      return {on,off,changed,peak,total,input:[canvas.width,canvas.height]}
    }
    window.captureCover=(name,downsized)=>{
      configure(name)
      room.api.compare(null)
      room.api.render(time)
      return downsized?frame():canvas.toDataURL('image/png').split(',')[1]
    }
    window.done=()=>room.dispose()
  `,
  },
})
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'darwin' ? { channel: 'chromium', args: ['--use-angle=metal'] } : {}),
})
function save(name, base64) {
  const bytes = Buffer.from(base64, 'base64')
  write(join(out, name), bytes)
  return {
    file: name,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    bytes: bytes.length,
  }
}
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/*', r => {
    errors.push('Unexpected request')
    return r.abort()
  })
  await page.addScriptTag({ content: code.outputFiles[0].text })
  for (const id of selection) {
    const { on, off, ...metrics } = await page.evaluate(id => window.capturePair(id), id)
    assert.deepEqual(errors, [])
    assert.ok(on !== off && metrics.changed > 0, id + ' has no visual contribution')
    manifest.effects.push({
      id,
      name: effects[id].name,
      on: save(id + '-on.' + format, on),
      off: save(id + '-off.' + format, off),
      ...metrics,
    })
    console.log(id, metrics.changed, 'visible pixels')
  }
  if (values.hero)
    for (const name of Object.keys(looks)) {
      const pixels = await page.evaluate(name => window.captureCover(name, true), name)
      manifest.covers.push(save(name + '.' + format, pixels))
    }
  if (values.covers)
    for (const name of Object.keys(looks)) {
      const png = await page.evaluate(name => window.captureCover(name), name)
      manifest.covers.push(save(name + '.png', png))
    }
  await page.evaluate(() => window.done())
  assert.deepEqual(errors, [])
  write(join(out, 'index.json'), JSON.stringify(manifest, null, 2) + '\n')
} finally {
  await browser.close()
}
