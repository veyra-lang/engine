// The menu uses a small separate VM, so a chart does not allocate or
// advance the race, change replay inputs, or depend on a compiler at runtime.
import { readFileSync as file, writeFileSync as save } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createCompiler } from '@veyra-lang/veyra/compiler'

const source = new URL('archipelago.vey', import.meta.url)
const output = new URL('archipelago-data.mjs', import.meta.url)
const compiler = createCompiler(file(new URL(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))))
export function bakeArchipelago() {
  const wasm = compiler.compile(file(source, 'utf8'), { metadata: true, simd: false }).bytes
  return (
    "// Compiled from archipelago.vey by archipelago-bake.mjs.\nexport const chart =\n  '" +
    Buffer.from(wasm).toString('base64') +
    "'\n"
  )
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const generated = bakeArchipelago()
  if (process.argv.includes('--check')) {
    if (generated !== file(output, 'utf8')) throw Error('Run node web/wheel/archipelago-bake.mjs')
  } else save(output, generated)
}
