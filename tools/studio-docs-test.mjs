// Check executable examples from the manuals, including the code the
// reader actually copies. Generated projects live in a fresh test folder.
import assert from 'node:assert/strict'
import { execFileSync as exec } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync as read,
  writeFileSync as write,
  existsSync,
  rmSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { load } from '../vendor/veyra/src/index.mjs'
import { sampleScene } from '../packages/engine/templates.mjs'
import { Stage } from '../packages/engine/runtime.mjs'
import { Game, gameSources, readGame, encodeInput } from '../packages/engine/play/index.mjs'
import { expandInputs } from '../packages/engine/scene.mjs'
import { Playtest } from '../packages/engine/playtest/index.mjs'
import { courses } from '../web/studio/courses.mjs'
import { firstProject } from '../web/studio/games/project.mjs'
import { harbourTern } from '../web/studio/artwork-tern.mjs'
import { sprite } from './studio-assets-fixtures.mjs'

const names = [
  'studio',
  'game-editor',
  'game-runtime',
  'game-drawing',
  'assets',
  'prefabs',
  'playtesting',
  'compare',
  'desktop',
  'motion',
  'studio-offline',
]
const start = read('manual/ports.md', 'utf8')
  .match(/\x60{3}sh\n([\s\S]*?)\x60{3}/)?.[1]
  ?.trim()
assert.deepEqual(
  start?.split('\n'),
  [
    'npm ci',
    'npm run build:studio',
    'node tools/ports-fixtures.mjs my-games',
    'node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs build my-games/sparks.json --target web,source --out my-first-game',
    'node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs check my-first-game',
  ],
  'The first web export needs a Studio build in a clean checkout',
)
const docs = {},
  blocks = {}
const engines = JSON.parse(read('packages/engine/package.json', 'utf8')).exports
for (const name of names) {
  const doc = read('manual/' + name + '.md', 'utf8')
  docs[name] = doc
  assert.match(doc, /^## [^\n]+with an agent\n\n> .+/m)
  for (const [, target] of doc.matchAll(/\]\(([^)]+\.md)(?:#[^)]+)?\)/g))
    assert.ok(existsSync('manual/' + target), name + ' links to a missing manual ' + target)
  for (const [, spec] of doc.matchAll(/from '@veyra-lang\/engine([^']*)'/g))
    assert.ok(engines['.' + spec], name + ' uses unexported module ' + spec)
  blocks[name] = [...doc.matchAll(/^\x60\x60\x60([^\n]*)\n([\s\S]*?)^\x60\x60\x60$/gm)].map(
    ([, tag, text]) => ({ tag, text }),
  )
}
const code = (name, index) => blocks[name][index].text
const source = program => 'const source = ' + JSON.stringify(program) + '\n'
const check = src => {
  const vm = load(src, { tests: true, fuel: 100000000 })
  assert.ok(vm.manifest.tests.length)
  for (const t of vm.manifest.tests) vm.call(t.name)
}
mkdirSync('.tmp', { recursive: true })
const folder = mkdtempSync(resolve('.tmp/studio-manual-'))
const run = (program, cwd = folder) =>
  exec(process.execPath, ['--input-type=module'], {
    cwd,
    input: program,
    encoding: 'utf8',
    timeout: 45000,
  })
const boardLib =
  "import {Game,encodeInput,readGame} from '@veyra-lang/engine/play'\nimport {glassProject} from '@veyra-lang/engine/paint'\n"
try {
  const orchard = sampleScene('orchard')
  const before = orchard.script
  orchard.script = before.replace(/fn onEvent\([\s\S]*?\n\}/, code('studio', 1).trim())
  assert.notEqual(orchard.script, before)
  const course = expandInputs(courses.orchard)
  const stage = new Stage(orchard)
  try {
    for (const word of course) {
      stage.step(word)
      if (stage.loop.tick === 45) assert.equal(stage.state.score, 137)
    }
    assert.equal(stage.state.score, 537)
    assert.equal(stage.state.won, true)
  } finally {
    stage.dispose()
  }
  const board = firstProject()
  board.objects.push({ ...board.objects[1], id: 'lamp6', label: 'Stud 6', x: 235, y: 305 })
  const game = new Game(board)
  try {
    for (const o of board.objects) {
      game.step(
        encodeInput(board, {
          pointer: { x: o.x / board.width, y: o.y / board.height, down: true },
        }),
      )
      if (!game.state.won) game.step(0)
    }
    assert.equal(game.state.lit, 6)
    assert.equal(game.state.won, true)
    check(game.testSource())
  } finally {
    game.dispose()
  }
  const timing = new Playtest(sampleScene('orchard'), course)
  try {
    const shifted = n => timing.compare({ action: 'jump', index: 0, pressBy: n, releaseBy: n })
    assert.equal(shifted(-30).after.state.won, true)
    assert.equal(shifted(-45).after.state.won, false)
  } finally {
    timing.dispose()
  }
  check(code('studio', 6))
  check(code('game-editor', 0))
  check(code('motion', 0))
  check(code('motion', 1))
  assert.equal(run(code('motion', 3)).trim(), '-1.00 0.50')
  assert.equal(run(source(code('motion', 1)) + code('motion', 2)).trim(), '1 1')
  run(
    "import {sampleScene} from '@veyra-lang/engine/templates'\nconst original=sampleScene('orchard')\n" +
      code('studio', 0),
  )
  run(code('studio', 5))
  assert.equal(run(source(code('studio', 6)) + code('studio', 7)).trim(), '4\n2')
  assert.equal(run(code('game-runtime', 6)).trim(), 'true 48000')
  assert.match(run(code('game-runtime', 0)), /^true 7200 /)
  check(read(join(folder, 'run.vey'), 'utf8'))
  assert.match(run(code('game-runtime', 1)), /boatX/)
  assert.equal(run(code('game-runtime', 2)).trim(), 'won 264\n1 4')
  const machine = "const originalText='fn init() {}\\nfn rotate() {}\\nfn step(dt: real) {}\\n'\n"
  run(
    boardLib +
      machine +
      code('game-runtime', 3) +
      "const g = new Game({format:'veyra.game.1',name:'Lab',width:320,height:320,hz:60,...adapter});g.step(1);g.dispose()",
  )
  run(
    "import {arenaProject,encodeInput} from '@veyra-lang/engine/play'\nconst project=arenaProject()\n" +
      code('game-runtime', 4),
  )
  assert.match(run(code('compare', 1)), /^45\b/)
  const compact = run(code('compare', 1) + '\n' + code('compare', 2))
  assert.match(compact.trim(), /45 \[ 100, 250 \] \[ 500, 950 \]$/)
  assert.match(run(code('prefabs', 0)), /^3 1\b/)
  assert.ok(run(code('playtesting', 0)).trim().length > 0)
  write(join(folder, 'skipper.png'), sprite())
  write(join(folder, 'harbour-tern.glb'), harbourTern())
  assert.match(run(code('assets', 0)), /skipper/)
  assert.match(run(code('assets', 1)), /Signal/)
  const drawing = i => code('game-drawing', i)
  const proof = drawing(0).split('\n').slice(1, -2).join('\n')
  assert.match(run(proof, process.cwd()), /^227 won 270/)
  const sprites =
    "import {importAsset} from '@veyra-lang/engine/assets'\nimport {readFile} from 'node:fs/promises'\nconst file=new File([await readFile('skipper.png')],'skipper.png')\n"
  const custom =
    boardLib + sprites + drawing(3) + drawing(4) + drawing(5) + drawing(7) + 'readGame(custom)\n'
  assert.match(run(custom), /^won 95/)
  const spark = readGame({
    format: 'veyra.game.1',
    width: 568,
    height: 568,
    hz: 60,
    name: 'Spark',
    events: [{ id: 'collect', effect: 'spark' }],
    source: drawing(6),
  })
  check(gameSources(spark))
  console.log(
    'Verified',
    names.length,
    'manuals, Orchard bonus, sixth stud, both timing shifts, imported artwork and Veyra tests.',
  )
  if (process.argv.includes('--browser')) {
    const { build } = await import('esbuild')
    const { chromium, webkit } = await import('playwright-core')
    const bundled = await build({
      bundle: true,
      format: 'iife',
      platform: 'browser',
      write: false,
      target: 'es2022',
      stdin: { contents: drawing(2) + drawing(8), resolveDir: process.cwd() },
    })
    const moves = [...docs['game-drawing'].matchAll(/^\| [1-6] \| ([1-7]) \| ([1-7]) \|$/gm)]
    assert.equal(moves.length, 6)
    for (const driver of [chromium, webkit]) {
      const browser = await driver.launch({ headless: true })
      try {
        const page = await browser.newPage({
          viewport: { width: 960, height: 880 },
          acceptDownloads: true,
        })
        const errors = []
        page.on('pageerror', err => errors.push(err.message))
        await page.route(/^https?:/, route => {
          errors.push('External request')
          return route.abort()
        })
        await page.setContent(drawing(1))
        await page.addScriptTag({ content: bundled.outputFiles[0].text })
        assert.deepEqual(errors, [])
        const canvas = page.locator('#board')
        const box = await canvas.boundingBox()
        for (const [, row, column] of moves)
          await canvas.click({
            position: {
              x: ((92 + 96 * (Number(column) - 1)) * box.width) / 760,
              y: ((92 + 96 * (Number(row) - 1)) * box.height) / 760,
            },
          })
        await page.locator('#score').filter({ hasText: 'won · 270' }).waitFor({ timeout: 10000 })
        const [file] = await Promise.all([
          page.waitForEvent('download'),
          page.locator('#save').click(),
        ])
        assert.equal(file.suggestedFilename(), 'prism.png')
        const image = read(await file.path())
        assert.equal(image.readUInt32BE(), 0x89504e47)
        assert.equal(image.readUInt32BE(16), 1520)
        assert.deepEqual(errors, [])
        console.log(driver.name(), 'six clicks won Prism Foundry and exported the PNG.')
      } finally {
        await browser.close()
      }
    }
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
}
