// The menu uses a small separate VM, so a chart does not allocate or
// advance the race, change replay inputs, or depend on a compiler at runtime.
import { readFileSync as file, writeFileSync as save } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createCompiler } from '@veyra-lang/veyra/compiler'

const source = new URL('archipelago.vey', import.meta.url)
const output = new URL('files/archipelago.wasm', import.meta.url)
const compiler = createCompiler(file(new URL(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))))
export function bakeArchipelago() {
  return compiler.compile(file(source, 'utf8'), { metadata: true, simd: false }).bytes
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const generated = bakeArchipelago()
  if (process.argv.includes('--check')) {
    if (!file(output).equals(generated)) throw Error('Run node web/wheel/archipelago-bake.mjs')
  } else save(output, generated)
}
