// All audio is rendered into memory. No speakers, permission prompts,
// device selection or global autoplay changes are needed.
import { build } from 'esbuild'
import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
const {
  values: { out },
} = parseArgs({ options: { out: { type: 'string' } } })
const { outputFiles } = await build({
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  platform: 'browser',
  stdin: {
    resolveDir: process.cwd(),
    contents: `import {createSpatialAudio,positionCue} from '@veyra-lang/engine/spatial'
import {sampleRate,renderPCM} from '@veyra-lang/engine/audio'
import {Group,Perspective} from '@veyra-lang/engine/render'
const test=(ok,message)=>{if(!ok)throw Error(message)}
function rms(buffer,start,end){
  return [0,1].map(k=>{
    let power=0
    const a=buffer.getChannelData(k)
    for(let i=start;i<end;i++)power+=a[i]*a[i]
    return Math.sqrt(power/(end-start))
  })
}
window.checkSpatial=async()=>{
 const camera=new Perspective()
 const spot={x:1,y:0,z:0}
 const frames=9600
 const cue={frame:0,serial:1,tick:0,event:'HIT',effect:'gate',left:32768,right:0}
 let staticPeak=0,poses=0
 for(let k=0;k<18;k++){
    const a=k*Math.PI/9
    const source={x:Math.cos(a)*2,y:k%3-1,z:Math.sin(a)*2}
    const context=new OfflineAudioContext(2,frames,sampleRate)
    const audio=createSpatialAudio(camera,{context})
    const pcm=renderPCM([positionCue(cue,camera,source)],frames)
    test(await audio.resume(),'offline output failed')
    audio.play('gate',source)
    const b=await context.startRendering()
    for(let c=0;c<2;c++){
      const values=b.getChannelData(c)
      for(let i=0;i<frames;i++)
        staticPeak=Math.max(staticPeak,Math.abs(32768*values[i]-pcm[i*2+c]))
    }
    await audio.dispose()
    poses++
 }
 const interval=4096
 const context=new OfflineAudioContext(2,interval*7,sampleRate)
 const audio=createSpatialAudio(camera,{context,groups:['a','b'],limit:2,smoothing:0})
 audio.setVolume('b',.25)
 test(await audio.resume(),'offline moving')
 const noise=new Float32Array(256)
 let seed=81
 for(let i=0;i<noise.length;i++){seed=(1664525*seed+1013904223)>>>0;noise[i]=((seed/4294967296)*2-1)*.25}
 const data={samples:noise,rate:sampleRate}
 const a=audio.play(data,spot,{loop:true})
 const hidden=audio.play('spark',spot,{volume:0})
 const reverse=new Group()
 reverse.position.x=-1
 // Failures must leave old voices untouched
 let rejected=0
 for (const invalid of [()=>audio.play({samples:new Float32Array([NaN]),rate:24000},spot),
  ()=>audio.play('click',spot,{rate:0}),()=>audio.play('unknown',spot),()=>audio.play(data,spot,{group:'missing'})]){
   try{invalid()}catch{rejected++}
 }
 test(rejected===4 && a.active && hidden.active,'invalid command evicted an active voice')
 hidden.stop()
 const b=audio.play(data,reverse,{group:'b',loop:true,volume:0})
 b.rate=1
 const pauses=Array.from({length:6},(_,i)=>context.suspend(((i+1)*interval+.25)/sampleRate))
 const rendered=context.startRendering()
 for(let i=0;i<pauses.length;i++){
   await pauses[i]
   if(i===0)camera.rotation.y=Math.PI
   if(i===1)spot.x=4
   if(i===2)audio.setVolume('a',.5)
   if(i===3)b.volume=1
   if(i===4)a.stop()
   if(i===5)audio.clear()
   audio.update()
   await context.resume()
 }
 const buffer=await rendered
 const base=rms(buffer,512,interval-512)[1]
 const segments=Array.from({length:7},(_,i)=>rms(buffer,i*interval+512,(i+1)*interval-512).map(v=>+(v/base).toFixed(7)))
 await audio.dispose()
 test(!a.active&&!b.active&&!audio.active,'clear retained voices')
 const binaural=new OfflineAudioContext(2,24000,48000)
 const surround=createSpatialAudio(new Perspective(),{model:'HRTF',context:binaural,limit:1})
 test(await surround.resume(),'HRTF unavailable')
 const old=surround.play('gate',spot)
 const next=surround.play(data,spot,{loop:true})
 test(!old.active&&next.active,'voice limit did not retire the oldest')
 const output=await binaural.startRendering()
 const hrtf=rms(output,12000,24000)
 await surround.dispose()
 const natural=new OfflineAudioContext(2,frames,sampleRate)
 const self=createSpatialAudio(new Perspective(),{context:natural})
 await self.resume()
 self.play('click',spot)
 await natural.startRendering()
 await new Promise(resolve=>setTimeout(resolve,30))
 const ended=self.active
 await self.dispose()
 return {poses,staticPeak,segments,hrtf,ended,rejected}
}`,
  },
})
const results = []
for (const type of [chromium, webkit]) {
  const browser = await type.launch(type === chromium ? { channel: 'chromium' } : {})
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('request', () => errors.push('unexpected request'))
    page.on('pageerror', e => errors.push(e.message))
    await page.addScriptTag({ content: outputFiles[0].text })
    const result = await page.evaluate(() =>
      Promise.race([
        window.checkSpatial(),
        new Promise((_, bad) => setTimeout(() => bad(Error('Audio graph stalled')), 16000)),
      ]),
    )
    console.log(type.name(), JSON.stringify(result))
    assert.deepEqual(errors, [])
    assert.ok(result.staticPeak < 2.1)
    const eps = 0.00005
    const expected = [
      [0, 1],
      [1, 0],
      [0.25, 0],
      [0.125, 0],
      [0.125, 0.25],
      [0, 0.25],
      [0, 0],
    ]
    for (let i = 0; i < expected.length; i++)
      for (let channel = 0; channel < 2; channel++)
        assert.ok(
          Math.abs(result.segments[i][channel] - expected[i][channel]) < eps,
          JSON.stringify([i, channel, result.segments[i]]),
        )
    assert.ok(result.hrtf[1] > result.hrtf[0] && result.hrtf[0] > 0)
    assert.equal(result.ended, 0)
    results.push({ browser: type.name(), version: browser.version(), ...result })
  } finally {
    await browser.close()
  }
}
if (out) writeFileSync(out, JSON.stringify(results, null, 2) + '\n')
