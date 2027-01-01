import './ports-source.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync as save, readFileSync as read } from 'node:fs'
import { resolve, join } from 'node:path'
import { cards, colors } from '../tests/sprite-fixture.mjs'
import { artwork, nativeCode } from '../packages/studio/ports/desktop.mjs'
import { decodePNG } from '../packages/engine/assets/png.mjs'
import { executablePath } from '../tests/native-file.mjs'

mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/sprites-'))
const project = cards()
const item = { stage: false, build: project, project, name: project.name }
const code = nativeCode(item)
const art = artwork(item, code)
for (const [name, source] of Object.entries(code.sources)) save(join(folder, name), source)
// The same declarations are consumed by C, Objective-C and the C++ host.
execFileSync('c++', ['-std=c++17', '-fsyntax-only', '-x', 'c++', '-'], {
  cwd: folder,
  input: '#include "board.h"\n',
})
save(join(folder, 'art.h'), art.source)
const run = (program, args) =>
  execFileSync(program, args, { cwd: folder, encoding: 'utf8', timeout: 60000 })
const flags = [
  '-std=c11',
  '-ffp-contract=off',
  '-O2',
  '-I',
  resolve('packages/studio/ports/runtime'),
  '-I',
  folder,
]
const clock = [0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 1, 1, 0]
const common = ['game.o', 'board.o']
run('cc', [...flags, '-c', 'game.c', 'board.c'])
save(
  join(folder, 'sample.c'),
  `
#include "display.h"
#include "board-render.h"
static Pixel pixels[64*48];
static const unsigned char raw[]={${Array.from(art.blob).join(',')}};
int main(void){
    vg_game *g=vg_create();
    if(!g)return 1;
    DrawContext c = {.width=64,.height=48,.total=48,.scale=1,.picture=pixels,.surface=pixels,.art=raw};
    for(int i=0;i<13;i++){
        const vg_frame *f=vg_read(g);
        if(!f||f->tick!=i)return 2;
        paint(&c,f);
        printf("%u %u %u %u\\n",pixels[12*64+16],pixels[24*64+32],pixels[12*64+17],pixels[35*64+47]==pixels[35*64+48]?1u:0u);
        if(vg_step(g,0))return 3;
    }
    vg_free(g);
    return 0;
}`,
)
const executable = executablePath(folder, 'atlas')
run('cc', [...flags, ...common, 'sample.c', '-o', executable, '-lm'])
const actual = run(executable, [])
  .trim()
  .split('\n')
  .map(s => s.split(' ').map(Number))
assert.deepEqual(
  actual,
  clock.map(frame => [0xffff00, colors[frame], colors[frame], 1]),
)
console.log('C11 atlas pixels and transparent corners verified at 13 ticks')
if (process.platform === 'darwin') {
  save(
    join(folder, 'sample.m'),
    `
#import "drawing.h"
int main(void){
 @autoreleasepool {
   vg_game *g=vg_create();
   if(!g)return 1;
   for(int i=0;i<13;i++){
     const vg_frame *f=vg_read(g);
     if(!f||!VGSnapshot(f,[NSString stringWithFormat:@"tick-%d.png",i]))return 2;
     if(vg_step(g,0))return 3;
   }
   vg_free(g);
 }
 return 0;
}`,
  )
  const target = join(folder, 'quartz')
  run('cc', [
    '-O2',
    '-fobjc-arc',
    '-I',
    resolve('packages/studio/desktop'),
    ...common,
    'sample.m',
    resolve('packages/studio/desktop/drawing.m'),
    ...['AppKit', 'CoreGraphics', 'CoreText', 'QuartzCore', 'ImageIO'].flatMap(x => [
      '-framework',
      x,
    ]),
    '-o',
    target,
  ])
  run(target, [])
  for (const [tick, id] of clock.entries()) {
    const { pixels, width } = decodePNG(read(join(folder, 'tick-' + tick + '.png')))
    const color = (x, y) => {
      const i = 4 * (y * width + x)
      return pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]
    }
    assert.equal(color(16, 12), 0xffff00)
    assert.equal(color(17, 12), colors[id])
    assert.equal(color(32, 24), colors[id])
    assert.notEqual(color(47, 35), colors[id])
  }
  console.log('Quartz frames and static cache boundary verified at 13 ticks')
}
