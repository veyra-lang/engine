import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { bundleGame } from '@veyra-lang/engine/cli'
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/locale-'))
copyFileSync(
  'node_modules/@fontsource/manrope/files/manrope-latin-700-normal.woff2',
  join(dir, 'face.woff2'),
)
writeFileSync(
  join(dir, 'game.json'),
  JSON.stringify({
    format: 'veyra.app.1',
    name: 'Harbour',
    width: 200,
    height: 100,
    hz: 60,
    goal: 'Collect mail',
    instructions: 'Use space',
    actions: [{ id: 'jump', label: 'Hop', keys: ['Space'], touch: 'button' }],
    values: [{ id: 'mail', label: 'Mail', read: 'mail', digits: 1 }],
    graphics: [
      { id: 'panel', kind: 'rect', x: 100, y: 50, width: 180, height: 80, color: '#08cb6c' },
      {
        id: 'title',
        kind: 'text',
        text: 'Mail {value}',
        value: 'mail',
        x: 100,
        y: 50,
        width: 89,
        height: 15,
        color: '#ffffff',
      },
    ],
  }),
)
writeFileSync(
  join(dir, 'rules.vey'),
  'state mail=2.5\nfn start() { mail = 2.5 }\nfn advance(cmd:int){ if playHeld(cmd,ACT_jump) {mail+=1.0} }\n',
)
writeFileSync(
  join(dir, 'main.mjs'),
  `
import game from 'veyra:game'
import {startGame} from '@veyra-lang/engine/app'
import {loadGameFont,createPainter} from '@veyra-lang/engine/paint'
import {createTranslator} from '@veyra-lang/engine/locale'
import bytes from './face.woff2'
const language=createTranslator({en:{},ru:{name:'Почта',goal:'Соберите почту',instructions:'Нажмите пробел','actions.jump':'Прыжок','player.play':'Играть','player.continue':'Продолжить','values.mail':'Письма','graphics.title':'Почта {value}'}})
const disk={kind:'disc',x:100,y:50,radius:34}
async function check(){
 const count=document.fonts.size
 const font=await loadGameFont(bytes)
 const app=startGame(game,{language,font,masks:{panel:disk}})
 const hash=app.sim.hash
 const texts=()=>[document.title,document.querySelector('#card .play').textContent,document.querySelector('#pad button').textContent,document.querySelector('#values dt').textContent,document.querySelector('#values dd').textContent]
 const en=texts()
 app.setLocale('ru-RU')
 const ru=texts()
 app.start();app.sim.step(1);app.pause()
 const paused=app.sim.hash
 app.setLocale('en')
 const after=texts()
 const same=hash!==paused&&paused===app.sim.hash&&app.mode==='paused'
 const canvas=document.body.appendChild(document.createElement('canvas'))
 canvas.style.cssText='width:200px;height:100px;position:absolute;top:0;left:0'
 const painter=createPainter(canvas,game.project,{font,language})
 const frame=app.sim.frame()
 const options={masks:{panel:[disk,{kind:'rect',x:100,y:50,width:42,height:74,angle:Math.PI*.5}]}}
 painter.resize(200,100,1)
 painter.draw(frame,options)
 const pixel=(x,y,g=canvas.getContext('2d'))=>[...g.getImageData(x,y,1,1).data.slice(0,3)]
 const inside=pixel(117,66)
 const external=pixel(143,60)
 const above=pixel(102,23)
 const pick=(x,y)=>{
    const pt=painter.screen(x,y)
    return painter.pick(pt.x,pt.y)?.id??null
 }
 disk.radius=0
 const hit=[pick(117,66),pick(143,60),pick(102,23)]
 const file=await painter.snapshot({scale:1})
 const temp=document.createElement('canvas')
 temp.width=200;temp.height=100
 const image=await createImageBitmap(file)
 const g=temp.getContext('2d')
 g.drawImage(image,0,0)
 const snapshot=[pixel(117,66,g),pixel(143,60,g),pixel(102,23,g)]
 image.close()
 painter.resize(100,200,1)
 painter.draw(frame,{rotate:true,masks:{panel:{kind:'path',x:100,y:50,width:60,height:60,points:[-1,-1,1,-1,0,1]}}})
 const rotated=[pick(101,65),pick(127,71)]
 let malformed=false
 try{painter.draw(frame,{masks:{panel:{kind:'rect',x:0,y:0,width:-1,height:8}}})}catch{malformed=true}
 const face=document.fonts.size===count+1&&document.fonts.check('700 16px '+font.family)
 painter.dispose();app.dispose();font.dispose()
 return {en,ru,after,same,inside,external,above,hit,rotated,snapshot,malformed,face,freed:document.fonts.size===count}
}
window.answer=check()
`,
)
const { html } = await bundleGame(dir)
const file = join(dir, 'index.html')
writeFileSync(file, html)
for (const type of [chromium, webkit]) {
  const b = await type.launch()
  try {
    const p = await b.newPage(),
      errors = []
    p.on('pageerror', e => errors.push(e.message))
    p.on('request', r => {
      if (!/^(file|data|blob):/.test(r.url())) errors.push('network')
    })
    await p.goto(pathToFileURL(file).href)
    const r = await p.evaluate(() => window.answer)
    assert.deepEqual(errors, [])
    assert.deepEqual(r.en, ['Harbour', 'Play', 'Hop', 'Mail', '2.5'])
    assert.deepEqual(r.ru, ['Почта', 'Играть', 'Прыжок', 'Письма', '2,5'])
    assert.deepEqual(r.after, ['Harbour', 'Continue', 'Hop', 'Mail', '3.5'])
    assert.ok(r.same && r.malformed && r.face && r.freed)
    assert.deepEqual(r.inside, [8, 203, 108])
    assert.notDeepEqual(r.external, r.inside)
    assert.notDeepEqual(r.above, r.inside)
    assert.deepEqual(r.hit, ['panel', null, null])
    assert.deepEqual(r.rotated, ['panel', null])
    assert.deepEqual(r.snapshot, [r.inside, r.external, r.above])
    console.log(
      type.name(),
      'compiled UI, language change, bundled font, two clip shapes, rotated pick and PNG agree.',
    )
  } finally {
    await b.close()
  }
}
