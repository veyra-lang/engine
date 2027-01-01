import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { prepareGame } from '@veyra-lang/engine/rooms'
import { build } from 'esbuild'
import { checkPlayerBundle } from './engine-files.mjs'
import { standalone } from './standalone.mjs'
export const rules = readFileSync('web/studio/rollback/lantern.vey', 'utf8')
export function preparedRace() {
  return prepareGame(rules, { prediction: 36, inputMask: 3, frames: 1200, hz: 60 })
}
export async function racePage(path = null, game = preparedRace()) {
  const { module, bytes, ...fields } = game
  const worker = await build({
    entryPoints: ['examples/rooms/worker.mjs'],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    write: false,
    minify: true,
    metafile: true,
    legalComments: 'none',
  })
  checkPlayerBundle(worker.metafile)
  return standalone('examples/rooms/', path, {
    define: {
      __ONLINE__: JSON.stringify(path === null),
      __WASM__: JSON.stringify(Buffer.from(bytes).toString('base64')),
      __CONFIG__: JSON.stringify(fields),
      __WORKER__: JSON.stringify(worker.outputFiles[0].text),
    },
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  await racePage(process.argv[2] ?? '.tmp/match.html')
