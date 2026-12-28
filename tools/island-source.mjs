import { readFileSync as read, writeFileSync as write, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const directory = new URL('../packages/engine/island/', import.meta.url)
export const files = ['island', 'history', 'walk', 'forms', 'houses', 'flora', 'village', 'life']
const text =
  files.map(name => read(new URL(name + '.vey', directory), 'utf8').trimEnd()).join('\n\n') + '\n'
const target = new URL('source.mjs', directory)
const generated =
  '// Rebuild from the eight Veyra files with node tools/island-source.mjs\nexport const islandKernel = ' +
  JSON.stringify(text) +
  '\n'
if (process.argv.includes('--check')) {
  if (!existsSync(target) || read(target, 'utf8') !== generated)
    throw Error('Rebuild ' + fileURLToPath(target))
} else write(target, generated)
console.log('Cala Luma source', Buffer.byteLength(text), 'bytes')
