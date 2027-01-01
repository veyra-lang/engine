// Count the Veyra and JavaScript lines of each part of the repository and
// write the table in manual/languages.md. With --check, only compare them.
import { execFileSync } from 'node:child_process'
import { readFileSync as read, writeFileSync as write, existsSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const page = root + 'manual/languages.md'
const [open, close] = ['<!-- node tools/languages.mjs -->', '<!-- end -->']
const parts = [
  ['Engine', /^packages\/engine\//],
  ['Mimo & the Moonwheel', /^web\/wheel\//],
  ['Studio', /^(web|packages)\/studio\//],
  ['Other games and pages', /^(web|gallery|examples)\//],
  ['Tools and tests', /^(tools|tests)\//],
]
const git = (args, input) =>
  execFileSync('git', args, { cwd: root, input, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0')

// Skip what a tool wrote, by the marks in .gitattributes, and empty lines.
function sources(files) {
  const marks = git(['check-attr', '-z', '--stdin', 'linguist-generated'], files.join('\0'))
  return new Set(marks.filter((_, i) => i % 3 === 0 && marks[i + 2] === 'true'))
}

// A source ZIP has no index. Traverse just the source directories, never
// following links or neighbouring repositories. Its generated patterns
// are anchored file globs from this repository's own attributes file.
function archiveSources() {
  const files = [],
    written = new Set()
  const matchers = read(root + '.gitattributes', 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim().split(/\s+/))
    .filter(
      ([path, ...flags]) => !path.startsWith('#') && flags.includes('linguist-generated=true'),
    )
    .map(([pattern]) => pattern)
  function visit(parent) {
    for (const entry of readdirSync(root + parent, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || ['node_modules', '__pycache__'].includes(entry.name))
        continue
      const path = parent + '/' + entry.name
      if (entry.isDirectory()) visit(path)
      else if (entry.isFile() && /\.(vey|m?js)$/.test(entry.name)) {
        files.push(path)
        if (matchers.some(pattern => posix.matchesGlob(path, pattern))) written.add(path)
      }
    }
  }
  for (const dir of [
    'packages/engine',
    'packages/studio',
    'web',
    'gallery',
    'examples',
    'tools',
    'tests',
  ])
    visit(dir)
  return { files, written }
}

export function count({ archive = !existsSync(root + '.git') } = {}) {
  const filesInGit = archive
    ? null
    : git(['ls-files', '-z']).filter(f => /\.(vey|m?js)$/.test(f) && existsSync(root + f))
  const { files, written } = archive
    ? archiveSources()
    : { files: filesInGit, written: sources(filesInGit) }
  const rows = parts.map(([name]) => ({ name, veyra: 0, script: 0 }))
  for (const file of files) {
    const k = parts.findIndex(([, where]) => where.test(file))
    if (k < 0 || written.has(file)) continue
    const lines = read(root + file, 'utf8').match(/^.*\S.*$/gm)?.length ?? 0
    rows[k][file.endsWith('.vey') ? 'veyra' : 'script'] += lines
  }
  const sum = key => rows.reduce((n, row) => n + row[key], 0)
  return [...rows, { name: 'Together', veyra: sum('veyra'), script: sum('script') }]
}

const share = row => Math.round((100 * row.veyra) / (row.veyra + row.script))
const thousands = n => (Math.round(n / 100) * 100).toLocaleString('en-US')
export const table = rows =>
  [
    '| Part | Veyra lines | JavaScript lines | Veyra share |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      row =>
        `| ${row.name} | ${thousands(row.veyra)} | ${thousands(row.script)} | ${share(row)} % |`,
    ),
  ].join('\n')

const between = text => text.slice(text.indexOf(open) + open.length, text.indexOf(close)).trim()
export function parse(text) {
  const number = cell => Number(cell.replace(/[^\d]/g, ''))
  return between(text)
    .split('\n')
    .slice(2)
    .map(line => line.split('|').map(cell => cell.trim()))
    .map(([, name, veyra, script, part]) => ({
      name,
      veyra: number(veyra),
      script: number(script),
      share: number(part),
    }))
}

// Every commit moves a few lines. The table is out of date when a share is
// off by more than one point, or a count by more than 5 % and 300 lines.
export function stale(written, counted) {
  if (written.map(row => row.name).join() !== counted.map(row => row.name).join())
    return ['The parts differ.']
  const far = (a, b) => Math.abs(a - b) > Math.max(300, 0.05 * b)
  return counted.flatMap((row, i) => {
    const old = written[i]
    return Math.abs(old.share - share(row)) > 1 ||
      far(old.veyra, row.veyra) ||
      far(old.script, row.script)
      ? [`${row.name}: ${old.veyra} and ${old.script} lines, now ${row.veyra} and ${row.script}`]
      : []
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = read(page, 'utf8'),
    rows = count()
  if (process.argv.includes('--check')) {
    const old = stale(parse(text), rows)
    if (old.length) throw Error('Refresh with node tools/languages.mjs\n' + old.join('\n'))
  } else
    write(
      page,
      text.replace(between(text), () => table(rows)),
    )
  console.log(table(rows))
}
