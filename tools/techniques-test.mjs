// Check the public UI without private renderer hooks. Start the engine server first.
import {chromium,webkit,firefox} from 'playwright-core'
import {mkdirSync,readFileSync as read} from 'node:fs'
import {strict as assert} from 'node:assert'
import {catalogue} from '../web/field-guide/catalog.mjs'
import {context} from '../web/site/shell.mjs'
const engine=process.argv.includes('--webkit')?webkit:process.argv.includes('--firefox')?firefox:chromium
const base=process.argv.find(arg=>arg.startsWith('http'))||'http://127.0.0.1:4173/'
const out='.tmp/techniques/'+engine.name()
mkdirSync(out,{recursive:true})
const browser=await engine.launch({headless:true})
const issues=[]
try{
for(const width of [1440,390,320,768,1024]){
 const p=await browser.newPage({viewport:{width,height:width>=768?920:816},hasTouch:width<768})
 p.on('pageerror',e=>issues.push(e.message))
 p.on('response',r=>{if(r.status()>=400)issues.push([r.status(),r.url()])})
 p.setDefaultTimeout(7500)
 const list=catalogue(context('techniques'))
 const root=base+'techniques/'
 await p.goto(root+'#grain')
 await p.locator('#topics a').first().waitFor()
 const nearby=list.find(t=>t.id==='grain').related
 assert.deepEqual(await p.locator('#topics a').evaluateAll(nodes=>nodes.map(el=>el.hash.slice(1))),nearby)
 await p.locator('#topics a').first().click()
 await p.waitForFunction(title=>document.querySelector('#selected').textContent===title,list.find(t=>t.id===nearby[0]).name)
 await p.goto(root+'#normal')
 await p.waitForFunction(title=>document.querySelector('#selected').textContent===title,list.find(t=>t.id==='normal').name)
 await p.evaluate(()=>document.fonts.ready)
 assert.equal(await p.locator('#selected').innerText(),list.find(t=>t.id==='normal').name)
 const check=async()=>{
   await p.evaluate(()=>Promise.all([...document.querySelectorAll('#pair:not([hidden]) img')].map(e=>e.decode())))
   const result=await p.evaluate(()=>({
     page:document.documentElement.scrollWidth,
     window:innerWidth,
     images:[...document.querySelectorAll('#pair:not([hidden]) img')].map(e=>[e.complete,e.naturalWidth]),
   }))
   assert.equal(result.page,result.window)
   const awaitedTitle=await p.locator('#selected').textContent()
   const item=list.find(t=>t.name===awaitedTitle)
   assert.ok(item)
   assert.equal(await p.locator('#example').textContent(),item.example)
   assert.equal(await p.locator('#instruction').textContent(),item.prompt)
   assert.equal(await p.locator('#agent').evaluate(e=>e.open),false)
   for(const [done,size] of result.images)assert.ok(done&&size===1200)
 }
 await check()
 const shot=name=>p.screenshot({path:out+'/'+width+'-'+name+'.png'})
 await shot('opening')
 await p.locator('#agent summary').click()
 assert.ok(await p.locator('#instruction').isVisible())
 await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.saved=text}},configurable:true}))
 await p.locator('#copy-instruction').click()
 assert.equal(await p.evaluate(()=>window.saved),list.find(t=>t.id==='normal').prompt)
 await p.locator('#agent summary').click()
 const use=selector=>width<768?p.locator(selector).tap():p.locator(selector).click()
 await p.locator('#divider').focus()
 await p.keyboard.press('ArrowRight')
 assert.equal(await p.locator('#divider').inputValue(),'51')
 await use('[data-pos="100"]')
 assert.equal(await p.locator('#divider').inputValue(),'100')
 await use('[data-pos="0"]')
 assert.equal(await p.locator('#divider').inputValue(),'0')
 await p.locator('#query').fill('roughness')
 assert.ok((await p.locator('#entries a:visible').count())>0||width<768)
 await p.locator('#query').press('Enter')
 assert.ok(p.url().endsWith('#roughness'),p.url())
 await p.locator('#query').fill('no-matching-technique-value')
 assert.ok(await p.locator('.empty').isVisible())
 await use('#empty-reset')
 await p.locator('#filter').selectOption('pair')
 assert.equal(await p.locator('#entries a:not([hidden])').count(),16)
 await p.locator('#group').selectOption('materials')
 assert.ok(await p.locator('.empty').isVisible())
 await use('#empty-reset')
 await p.locator('#query').fill('voxel')
 await p.locator('#query').press('Enter')
 assert.ok(p.url().endsWith('#voxel'))
 assert.equal(await p.locator('#pair').isVisible(),false)
 await shot('text')
 await use('#reset')
 for(const t of list.filter(x=>x.details)){
   await p.goto(root+'#'+t.id)
   await p.waitForFunction(t=>document.querySelector('#selected').textContent===t,t.name)
   await p.evaluate(()=> Promise.all([...document.querySelectorAll('.images img')].map(i=>i.decode())))
   await check()
   const target=new URL(await p.locator('#launch').getAttribute('href'),p.url())
   assert.equal(target.searchParams.get('effect'),t.id)
   assert.ok((await p.locator('#diff').getAttribute('href')).includes('diff=1'))
 }
 if([1440,390].includes(width)){
   for(const t of list.filter(x=>!x.details)){
     await p.evaluate(id=>location.hash=id,t.id)
     await p.waitForFunction(t=>document.querySelector('#selected').textContent===t,t.name)
     await check()
     assert.equal(await p.locator('#launch').isVisible(),!!t.link.path)
   }
   await p.goto(root+'#occlusion')
   await p.waitForFunction(()=>document.querySelector('#pair').hidden===false)
   await p.evaluate(read('node_modules/axe-core/axe.min.js','utf8'))
   const result=await p.evaluate(async()=> {
    const audit=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})
    return audit.violations.map(rule=>[rule.id,rule.nodes.slice(0,3).map(n=>n.target)])
   })
   if(result.length)issues.push({width,result})
 }
 console.log(width,list.length,'topics and 16 image pairs')
 await p.close()
}
}finally{await browser.close()}
assert.deepEqual(issues,[])
