// Ship two source copies to reproduce a result without Git history.
// Both kernels use identical limits and the same pinned compiler.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { packModule } from '../../tools/lib/module-blocks.mjs'
import { compile } from '../../vendor/veyra/src/index.mjs'
import { directory } from '../../tools/directory.mjs'
import { assemble } from '../../packages/engine/physics3/layout.mjs'

const here = file => fileURLToPath(new URL(file, import.meta.url))
const base = here('../../packages/engine/physics3')
const hashes = {
  'index.mjs': 'd3e6698f6bf51ade6ef3dc9cc32045e9e256be59ab1f4631edc7be8d48998b89',
  'physics3.vey': 'de93b30481ba0dbc6d6d381bbef666b415a27fc7a98668eb179ec6223fcf45bc',
}
export function reference(file) {
  const raw = gunzipSync(readFileSync(here('../scale/reference/' + file + '.gz')))
  assert.equal(createHash('sha256').update(raw).digest('hex'), hashes[file], file)
  return raw.toString()
}
function bytes(source) {
  const program = assemble(source, '', { bodies: 16384, pairs: 12288, joints: 1, events: 256 })
  const result = compile(program, { simd: false, maxBytes: 64 << 20 })
  return JSON.stringify(packModule(directory(result.bytes, { library: true })))
}
export async function liveProgram() {
  const original = reference('index.mjs')
  const { outputFiles } = await build({
    entryPoints: [here('live-worker.mjs')],
    platform: 'browser',
    write: false,
    bundle: true,
    minify: true,
    charset: 'utf8',
    format: 'iife',
    define: {
      __OLD__: bytes(reference('physics3.vey')),
      __NEW__: bytes(readFileSync(base + '/physics3.vey', 'utf8')),
    },
    plugins: [
      {
        name: 'original-binding',
        setup(tool) {
          tool.onResolve({ filter: /^previous-binding$/ }, () => ({
            path: 'original',
            namespace: 'before',
          }))
          tool.onLoad({ filter: /.*/, namespace: 'before' }, () => ({
            contents: original,
            resolveDir: base,
          }))
        },
      },
    ],
  })
  return outputFiles[0].text
}
