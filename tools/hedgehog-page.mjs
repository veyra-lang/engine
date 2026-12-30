// Collects what the home page says about examples/hedgehog from real runs.
//   node tools/hedgehog-page.mjs           plays, checks and builds the game
//   node tools/hedgehog-page.mjs --shots   also takes the pictures (slow)
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const game = join(root, 'examples/hedgehog')
const covers = join(root, 'web/covers/hedgehog')
const RUNS = 20
const EVERY = 15 // ticks between two points of a track

/** A digest of everything that decides how the game plays. */
export function hedgehogDigest() {
  const h = createHash('sha256')
  for (const name of readdirSync(game).sort())
    if (/\.(mjs|vey|json)$/.test(name)) h.update(name).update(readFileSync(join(game, name)))
  return h.digest('hex')
}

if (process.argv[1] === import.meta.filename) {
  mkdirSync(covers, { recursive: true })
  const cli = (...args) =>
    execFileSync(process.execPath, [join(root, 'packages/engine/cli/main.mjs'), ...args], {
      cwd: game,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    })
  const start = performance.now()
  const play = JSON.parse(cli('playtest', '--bot', 'bot.mjs', '--runs', String(RUNS), '--json'))
  const seconds = (performance.now() - start) / 1000
  const nights = play.results.map(({ seed, outcome, ticks, hash, state }) => ({
    seed,
    outcome,
    ticks,
    hash,
    petals: state.petals,
    caught: state.caught,
  }))
  // Two signed bytes per point: tenths of a metre.
  const tracks = nights.map(({ seed, hash }) => {
    const run = JSON.parse(
      cli(
        'playtest',
        '--bot',
        'bot.mjs',
        '--seed',
        String(seed),
        '--trace',
        String(EVERY),
        '--json',
      ),
    )
    if (run.hash !== hash) throw Error('Night ' + seed + ' does not repeat')
    return Buffer.from(
      Int8Array.from(run.timeline.flatMap(p => [p.x * 9, p.z * 9].map(Math.round))).buffer,
    ).toString('base64')
  })
  const verify = cli('verify')
    .split('\n')
    .filter(l => l.startsWith('ok'))
    .map(l => l.slice(2).trim())
  const folder = mkdtempSync(join(tmpdir(), 'hedgehog-'))
  const build = JSON.parse(cli('build', '--out', join(folder, 'index.html'), '--json'))
  const data = {
    digest: hedgehogDigest(),
    seconds: Number(seconds.toFixed(1)),
    every: EVERY,
    scale: 9,
    nights,
    verify,
    size: build.size,
    tracks,
  }
  writeFileSync(join(root, 'web/site/hedgehog-runs.json'), JSON.stringify(data, null, 1) + '\n')
  console.log(play.outcomes, data.seconds + ' s', build.size)
  if (process.argv.includes('--shots') || !existsSync(join(covers, '00000.jpg'))) {
    cli('shot', '--at', '0,900,2100,3420', '--size', '1600x900', '--no-ui', '--out', folder)
    for (const name of readdirSync(folder).filter(n => n.endsWith('.png')))
      execFileSync('ffmpeg', [
        '-v',
        'error',
        '-y',
        '-i',
        join(folder, name),
        '-q:v',
        '3',
        join(covers, name.replace('tick-', '').replace('.png', '.jpg')),
      ])
  }
  rmSync(folder, { recursive: true })
}
