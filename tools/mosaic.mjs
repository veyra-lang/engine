import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '../vendor/veyra/src/index.mjs'
import { standalone } from './standalone.mjs'

const labels = {
  before: 'Veyra',
  veyra: 'Veyra',
  three: 'Three.js',
  playcanvas: 'PlayCanvas',
  babylon: 'Babylon.js',
}
export const puzzle = compile(readFileSync('examples/mosaic/mosaic.vey', 'utf8')).bytes
export async function mosaic(
  out,
  name = 'veyra',
  reference = '.tmp/scale/reference',
  base = '.tmp/scale/base',
) {
  if (!Object.hasOwn(labels, name)) throw Error('Unknown renderer')
  const deps = resolve(reference, 'node_modules')
  const credits = {
    before: [],
    veyra: [],
    three: ['three/LICENSE'],
    playcanvas: ['playcanvas/LICENSE'],
    babylon: ['@babylonjs/core/license.md', '@babylonjs/core/NOTICE.md'],
  }
  const adapter = resolve('research/scale/peers/' + (name === 'before' ? 'veyra' : name) + '.mjs')
  const plugins =
    name === 'babylon'
      ? [
          {
            name: 'babylon-parts',
            setup(tool) {
              tool.onResolve({ filter: /^@babylonjs\/core$/ }, () => ({
                path: resolve('research/scale/peers/babylon-direct.mjs'),
              }))
            },
          },
        ]
      : []
  const alias = { 'mosaic-renderer': adapter }
  if (name === 'before')
    alias['@veyra-lang/engine/render'] = resolve(base, 'packages/engine/render/index.mjs')
  return standalone('examples/mosaic/', out, {
    alias,
    nodePaths: [deps],
    plugins,
    define: {
      __BACKEND__: JSON.stringify(labels[name]),
      __RULES__: JSON.stringify(Buffer.from(puzzle).toString('base64')),
    },
    notice: credits[name]
      .map(k => readFileSync(resolve(deps, k), 'utf8'))
      .join('\n')
      .replace(/<\/script/gi, '<\\/script'),
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  await mosaic(process.argv[2] ?? '.tmp/mosaic.html')
