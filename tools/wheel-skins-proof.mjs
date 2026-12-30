// Render every combination locally with the shipping model and renderer.
// This checks the dressing room in isolation. Timings include a synchronous
// pixel read so they do not represent gameplay frame rates.
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { fileURLToPath } from 'node:url'
import { compileWheel } from '../web/wheel/compile.mjs'
import { wheelFiles } from '../web/wheel/pack.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = `
import * as R from '@veyra-lang/engine/render'
import {machine} from './web/wheel/runtime.mjs'
import {mouse} from './web/wheel/mouse.mjs'
import {library} from './web/wheel/kit.mjs'
import {bakers,rounds} from './web/wheel/skins.mjs'

const vm=machine(Uint8Array.from(atob(WHEEL),v=>v.charCodeAt(0)))
vm.start(1)
vm.e.idle(.72)
const scene=new R.Scene(),kit=library(vm)
const model=mouse(scene,kit,vm)
const key=new R.Sun(0xffefd7,3.54),back=new R.Sun(0xffc079,1.307)
key.position.set(-3,4,-3)
back.position.set(1,2,1.35)
scene.add(key,back,new R.Hemisphere(0xfff9f4,0xffccb5,1.381))
const canvas=document.createElement('canvas'),size=192
const renderer=new R.Renderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
renderer.setSize(size,size,false)
renderer.setClearColor(0,0)
const gl=renderer.getContext()
const camera=new R.Perspective(33.25,1,.05,30)
camera.position.set(-3.362,vm.s.cy+.979,-5.535)
camera.lookAt(0,vm.s.cy+.751,0)
camera.updateProjectionMatrix()
const pixels=new Uint8Array(size*size*4)
const seen=new Set(), summaries=[], garment=[], round=[], submit=[], readback=[]
const live={buffers:0,programs:0,textures:0}
const range=()=>({min:Infinity,max:0})
const counts=Array.from({length:3},()=>({triangles:range(),calls:range()}))
function check(condition,description){
 if(!condition)throw Error(description)
}
function report(values){
 values.sort((a,b)=>a-b)
 const at=f=>+values[Math.floor((values.length-1)*f)].toFixed(3)
 return {count:values.length,median:at(.5),p95:at(.95),max:at(1)}
}
function draw(pressure){
 model.draw(.72,pressure,3.96)
 renderer.render(scene,camera)
}
function read(){
 gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
 check(gl.getError()===gl.NO_ERROR,'WebGL readback failed')
}
function fingerprint(baker,wheel){
 let upper=0, lower=0, clipped=false, value=2166136261
 const rgba=new Uint32Array(pixels.buffer)
 for(let i=0;i<rgba.length;i++){
    const v=rgba[i]
    value=Math.imul(value^v,16777619)>>>0
    if(pixels[i*4+3]<112)continue
    if(i>rgba.length/2)upper++
    else lower++
    if(i<size||i>=rgba.length-size||i%size===0||i%size===size-1)clipped=true
 }
 const label=bakers[baker].name+' / '+rounds[wheel].name
 check(upper>1200&&lower>1200,'Part missing from '+label)
 check(!clipped,'Frame too tight for '+label)
 check(!seen.has(value),'Repeated image at '+label)
 seen.add(value)
}
model.style(0,0)
draw(0)
read()
window.checkRow=wheel=>{
 const pressure=wheel%3
 for(const baker of bakers.keys()) {
   const t0=performance.now()
   model.style(baker,wheel)
   const t1=performance.now()
   draw(pressure)
   const t2=performance.now()
   read()
   const t3=performance.now()
   if(!baker)round.push(t1-t0)
   else garment.push(t1-t0)
   submit.push(t2-t1)
   readback.push(t3-t2)
   fingerprint(baker,wheel)
   const count=counts[pressure]
   for(const name of Object.keys(count)) {
     const value=renderer.info.render[name]
     count[name].min=Math.min(count[name].min,value)
     count[name].max=Math.max(count[name].max,value)
   }
   for(const name of Object.keys(live))live[name]=Math.max(live[name],renderer.info.memory[name])
 }
 summaries.push({wheel,name:rounds[wheel].name,pressure,images:seen.size})
}
window.finishCheck=()=>{
 check(seen.size===bakers.length*rounds.length,'Pair count mismatch')
 model.dispose()
 kit.dispose()
 const released={...renderer.info.memory}
 renderer.dispose()
 check(released.buffers===0&&released.textures===0,'Renderer retained a costume or wheel')
 return {size,views:seen.size,counts,peak:live,released,
   timingsMs:{changeBaker:report(garment),startRow:report(round),
     poseAndSubmit:report(submit),pixelRead:report(readback)},summaries}
}
`
const script = await build({
  stdin: { contents: source, resolveDir: root },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  target: 'es2022',
  plugins: [wheelFiles],
  define: { WHEEL: JSON.stringify(Buffer.from(compileWheel()).toString('base64')) },
})
const browser = await chromium.launch({ channel: 'chromium', headless: true })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  await page.route('**/*', route => route.abort())
  await page.addScriptTag({ content: script.outputFiles[0].text })
  for (let wheel = 0; wheel < 40; wheel++) {
    if (errors.length) throw Error(errors.join('\n'))
    await page.evaluate(id => window.checkRow(id), wheel)
  }
  const report = await page.evaluate(() => window.finishCheck())
  if (errors.length) throw Error(errors.join('\n'))
  process.stdout.write(JSON.stringify(report, null, 2) + '\n')
} finally {
  await browser.close()
}
