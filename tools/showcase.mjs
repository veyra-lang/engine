// Assemble the offline showcase in one directory. Works in the source ZIP
// without Git or the reference engines. Builds the local Studio players
// before linking the report to avoid accidentally copying stale bundles.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
const { values } = parseArgs({
  options: {
    out: { type: 'string', default: '.tmp/showcase' },
    'use-site': { type: 'boolean' },
  },
})
const root = fileURLToPath(new URL('..', import.meta.url))
const out = resolve(values.out)
mkdirSync(out, { recursive: true })
const run = (...args) => execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' })
if (!values['use-site']) run('tools/site.mjs')
for (const [tool, filename] of Object.entries({
  beacon: 'Beacon',
  lab: 'Lab',
  dispatch: 'Dispatch',
  maker: 'Maker',
  menu: 'Menu',
  rooms: 'Match',
  pair: 'Pair',
  garden: 'Garden',
  mosaic: 'Mosaic',
}))
  run('tools/' + tool + '.mjs', resolve(out, 'Veyra-' + filename + '.html'))
run('research/landscape/report.mjs', out)
console.log('Open', resolve(out, 'Veyra-Engine.html'))
