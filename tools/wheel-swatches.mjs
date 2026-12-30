// Regenerate the wardrobe thumbnails directly from the live rig. No display
// capture, network request, installed fonts or outside assets are involved.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { resolve, dirname } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { compileWheel } from '../web/wheel/compile.mjs'
import { wheelFiles } from '../web/wheel/pack.mjs'

const bakersOnly = process.argv.includes('--bakers-only')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = `
import * as R from '@veyra-lang/engine/render'
import {machine} from './web/wheel/runtime.mjs'
import {mouse} from './web/wheel/mouse.mjs'
import {library} from './web/wheel/kit.mjs'
import {bakers,rounds} from './web/wheel/skins.mjs'
const vm=machine(Uint8Array.from(atob(WHEEL),v=>v.charCodeAt(0)))
vm.start(1);vm.e.idle(.72)
const scene=new R.Scene(),kit=library(vm)
const model=mouse(scene,kit,vm)
const light=new R.Sun(0xffefd7,3.54)
const back=new R.Sun(0xffc079,1.307)
light.position.set(-3,4,-3);back.position.set(1,2,1.35)
scene.add(light,back,new R.Hemisphere(0xfff9f4,0xffccb5,1.381))
const canvas=document.createElement('canvas')
const renderer=new R.Renderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
const size=160,icon=document.createElement('canvas')
icon.width=icon.height=size
const ctx=icon.getContext('2d',{willReadFrequently:true})
renderer.setSize(size*2,size*2,false);renderer.setClearColor(0,0)
ctx.imageSmoothingQuality='high'
const camera=new R.Perspective(24,1,.03,32)
let captures=[]
for(const [group,items] of (BAKERS_ONLY ? [bakers] : [bakers,rounds]).entries())for(const index of items.keys()){
 model.style(group?0:index,group?index:0);model.draw(.72,0,2.1)
 model.wheel.visible=group===1;model.actor.visible=group===0
 const r=vm.s.wheelRadius,base=vm.s.cy+r
 if(group===0){
    camera.position.set(-1.57,base+1.24,-3.32)
    camera.lookAt(0,base+.785,0)
    camera.fov=28.8
 }else{
    camera.position.set(-2.086*r,vm.s.cy+.746*r,-2.79*r)
    camera.lookAt(0,vm.s.cy,0)
    camera.fov=37.5
 }
 camera.updateProjectionMatrix();renderer.render(scene,camera)
 if(renderer.getContext().getError()!==0)throw Error('Thumbnail render failed')
 ctx.clearRect(0,0,size,size)
 ctx.drawImage(canvas,0,0,size,size)
 const pixels=ctx.getImageData(0,0,size,size).data
 let solid=0
 for(let i=3;i<pixels.length;i+=4) if(pixels[i]>128){
   solid++
   const x=(i>>2)%size, y=Math.floor((i>>2)/size)
   if(!x||!y||x===size-1||y===size-1)throw Error('Clipped preview for '+items[index].name)
 }
 if(solid<.18*size*size||solid>.92*size*size||pixels[3]!==0)throw Error('Missing transparent portrait '+index)
 captures.push(icon.toDataURL('image/webp',.9))
}
renderer.dispose();model.dispose();kit.dispose()
window.swatches=captures
`
const script = await build({
  stdin: { contents: source, resolveDir: root },
  format: 'iife',
  platform: 'browser',
  bundle: true,
  write: false,
  target: 'es2022',
  plugins: [wheelFiles],
  define: {
    BAKERS_ONLY: String(bakersOnly),
    WHEEL: JSON.stringify(Buffer.from(compileWheel()).toString('base64')),
  },
})
const browser = await chromium.launch({ channel: 'chromium', headless: true })
try {
  const page = await browser.newPage()
  page.on('pageerror', error => console.error(error))
  await page.route('**/*', route => route.abort())
  await page.addScriptTag({ content: script.outputFiles[0].text })
  const turns = await page.evaluate(() => window.swatches)
  const counts = { baker: 40, cheese: bakersOnly ? 0 : 40 }
  if (turns?.length !== counts.baker + counts.cheese || new Set(turns).size !== turns.length)
    throw Error('Expected a distinct thumbnail for every part')
  let size = 0
  for (const [type, count] of Object.entries(counts))
    for (let n = 0; n < count; n++) {
      const [head, data] = turns.shift().split(',')
      if (head !== 'data:image/webp;base64') throw Error('Expected a WebP picture')
      const file = Buffer.from(data, 'base64')
      const name = type + '-' + String(n).padStart(2, '0') + '.webp'
      await writeFile(resolve(root, 'web/wheel/files/portraits', name), file)
      size += file.length
    }
  console.log(counts.baker + counts.cheese + ' independent model views · ' + size + ' bytes')
} finally {
  await browser.close()
}
