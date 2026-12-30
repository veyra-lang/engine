// Send players of three skill levels through every level of a game.
//   node tools/game-lab/lab.mjs mimo
//   node tools/game-lab/lab.mjs kitepost --rides=8 --out=report
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { hand, players } from './players.mjs'
import { digest, judge, limits } from './measure.mjs'
import { page } from './page.mjs'

export const games = ['mimo', 'kitepost']
const load = async id => (await import('./' + id + '.mjs')).open()

export function sweep(game, level, rides, names, options) {
  const row = {}
  for (const name of names)
    row[name] = digest(
      Array.from({ length: rides }, (_, i) =>
        game.play(level, hand(name, level * 8191 + i * 131 + name.length, 120), options),
      ),
    )
  return row
}
export async function run(
  id,
  { rides = 6, jobs, levels, names = Object.keys(players), rule } = {},
) {
  if (!games.includes(id)) throw RangeError('Choose a game: ' + games.join(', '))
  const game = await load(id)
  const list = game.levels.filter(l => !levels || levels.includes(l.id))
  const count = Math.max(1, Math.min(jobs ?? availableParallelism() - 1, list.length))
  const rows = new Map()
  await Promise.all(
    Array.from({ length: count }, (_, k) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: {
          id,
          rides,
          names,
          options: rule ? { rule } : {},
          levels: list.filter((_, i) => i % count === k).map(l => l.id),
        },
      })
      return new Promise((done, fail) => {
        worker.on('message', ([level, row]) => rows.set(level, row))
        worker.on('error', fail)
        worker.on('exit', code => (code ? fail(Error('A player left early: ' + code)) : done()))
      })
    }),
  )
  const report = {
    game: id,
    title: game.title,
    chapters: game.chapters,
    rides,
    players: Object.fromEntries(names.map(n => [n, players[n]])),
    limits,
    levels: list.map(l => ({ ...l, players: rows.get(l.id) })),
  }
  return Object.assign(report, judge(report))
}
if (!isMainThread) {
  const game = await load(workerData.id)
  for (const level of workerData.levels)
    parentPort.postMessage([
      level,
      sweep(game, level, workerData.rides, workerData.names, workerData.options),
    ])
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [id, ...rest] = process.argv.slice(2)
  const flag = Object.fromEntries(
    rest.map(a => {
      const [, k, v = '1'] = /^--([a-z]+)(?:=(.*))?$/.exec(a) ?? []
      if (!['rides', 'jobs', 'levels', 'out', 'json', 'rule'].includes(k))
        throw Error('Unknown option ' + a)
      return [k, v]
    }),
  )
  const report = await run(id, {
    rides: +(flag.rides ?? 6),
    jobs: flag.jobs && +flag.jobs,
    rule: +(flag.rule ?? 0),
    levels: flag.levels?.split(',').flatMap(p => {
      const [a, b = a] = p.split('-').map(Number)
      return Array.from({ length: b - a + 1 }, (_, i) => a + i)
    }),
  })
  if (flag.out) {
    mkdirSync(flag.out, { recursive: true })
    writeFileSync(join(flag.out, id + '.json'), JSON.stringify(report, null, 1) + '\n')
    writeFileSync(join(flag.out, id + '.html'), page(report))
  }
  if (flag.json) console.log(JSON.stringify(report))
  else {
    const f = (v, n) => String(v).padStart(n)
    console.log(
      '  # level                 expert        regular              newcomer       beats quiet',
    )
    for (const l of report.levels) {
      const { expert: a, regular: b, newcomer: c } = l.players
      const cell = p =>
        f(Math.round(p.won * 100), 4) +
        '% ' +
        f(p.falls.toFixed(1), 4) +
        'x ' +
        f(p.seconds.toFixed(0), 3) +
        's'
      console.log(
        f(l.id, 3) +
          ' ' +
          l.name.padEnd(20) +
          [a, b, c].map(cell).join('  ') +
          ' ' +
          f(b.beats.toFixed(2), 6) +
          f((b.quiet ?? a.quiet ?? 0).toFixed(1), 6),
      )
    }
    for (const i of report.issues) console.log(`${i.rule.padEnd(7)} ${i.level || 'all'}: ${i.text}`)
    console.log(
      `${report.title}: ${report.issues.length} findings, difficulty curve ${report.curve.toFixed(2)}`,
    )
  }
  if (report.issues.some(i => i.weight > 1)) process.exitCode = 1
}
