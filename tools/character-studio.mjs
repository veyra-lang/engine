import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'
import { harbourTern } from '../web/studio/artwork-tern.mjs'
import { boat, sprite } from '../tools/studio-assets-fixtures.mjs'
import { importAsset } from '../packages/engine/assets/index.mjs'
const out = resolve('.tmp/character28/native-stage')
mkdirSync(out, { recursive: true })
const assets = [
  importAsset(harbourTern(), { id: 'pilot' }),
  importAsset(boat(), { id: 'boat' }),
  importAsset(sprite(), { id: 'ring' }),
]
const code = `
import { Stage, sampleScene, StageView } from '@veyra-lang/engine'
const holder=document.getElementById('viewport')
const view=new StageView(holder)
let stage
globalThis.boot=(name,artwork=false,sky='classic')=>{
    if(stage)stage.dispose()
    const level=sampleScene(name)
    level.appearance={backdrop:sky}
    if(artwork){
       level.assets=ART
       Object.assign(level.nodes[0],{asset:'pilot',clip:{index:0,moving:1,airborne:2,face:true}})
       const tree=level.nodes.find(n=>n.kind==='tree')
       if(tree)Object.assign(tree,{asset:'boat'})
       const decor=level.nodes.find(n=>n.kind==='decor')
       if(decor)Object.assign(decor,{asset:'ring'})
    }
    stage=new Stage(level)
    view.setup(stage)
    globalThis.current=stage
    globalThis.preview=view
    view.render({editing:true,selection:0,grid:true})
    const point=view.project(stage.state.playerX,stage.state.playerY+.57,stage.state.playerZ)
    return {path:view.path,point,pick:view.pick(point.x,point.y),at:view.point(point.x,point.y,stage.state.playerY+.57),start:stage.state.playerX}
}
globalThis.move=(frames,buttons)=>{
  for(let n=0;n<frames;n++)stage.step(buttons)
  view.render({follow:true})
  const width=view.canvas.width,height=view.canvas.height
  const gl=view.canvas.getContext('webgl2')
  return {x:stage.state.playerX,width,height,err:gl?.getError()??0}
}
globalThis.shutdown=()=>{stage?.dispose();view.dispose()}
`
const result = await build({
  stdin: { contents: code, resolveDir: process.cwd() },
  define: { ART: JSON.stringify(assets) },
  format: 'iife',
  bundle: true,
  target: 'es2022',
  platform: 'browser',
  write: false,
  metafile: true,
})
assert.ok(!Object.keys(result.metafile.inputs).some(path => path.includes('node_modules/three/')))
const file = join(out, 'index.html')
write(
  file,
  '<!doctype html><meta charset="utf-8"><style>body{margin:0}#viewport{width:100vw;height:100vh}</style><main id="viewport"></main><script>' +
    result.outputFiles[0].text.replaceAll('</script', '<\\/script') +
    '</script>',
)
const browser = await chromium.launch({
  channel: 'chromium',
  headless: true,
  args: ['--use-angle=metal'],
})
const issues = [],
  checks = []
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('pageerror', e => issues.push(e.stack?.slice(0, 600)))
page.on('console', m => {
  if (m.type() === 'error') issues.push(m.text().slice(-800))
})
try {
  await page.goto(pathToFileURL(file).href)
  for (const [scene, art, sky] of [
    ['orchard', false, 'classic'],
    ['orchard', true, 'city'],
    ['crossing', false, 'draft'],
    ['empty', false, 'plain'],
    ['orchard', true, 'transparent'],
    ['midnight', false, 'classic'],
  ]) {
    const before = await page.evaluate(a => boot(...a), [scene, art, sky])
    await page.screenshot({ path: join(out, scene + '-' + sky + '.jpg'), quality: 95 })
    if (scene !== 'midnight') {
      assert.equal(before.path, 'WebGL 2')
      assert.ok(Math.abs(before.at.x - before.start) < 0.003)
      assert.equal(before.pick, 0)
    }
    const after = await page.evaluate(() => move(20, 2))
    assert.equal(after.err, 0)
    assert.ok(after.x > before.start)
    if (art) {
      await page.evaluate(() => preview.setClip('pilot', { index: 2, mode: 'pose', offset: 0.17 }))
      await page.evaluate(() => move(13, 2 | 16))
    }
    const shot = await page.evaluate(async () => {
      const pic = await preview.snapshot()
      return pic.size
    })
    assert.ok(shot > 3500)
    checks.push({ scene, art, sky, before, after, shot })
    console.log(scene, sky, shot)
  }
  await page.evaluate(() => shutdown())
  assert.deepEqual(issues, [])
} finally {
  write(join(out, 'runs.json'), JSON.stringify({ checks, issues }, null, 2))
  console.log(issues)
  await browser.close()
}
