import { readFileSync as read } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createCompiler } from '@veyra-lang/veyra/compiler'
export const units = [
  'world',
  'courses',
  'journeys',
  'coins',
  'flair',
  'twists',
  'motor',
  'pose',
  'sculpt',
  'moulds',
  'forms',
  'handwork',
  'dies',
  'stitch',
  'rind',
  'visible',
  'scenery',
  'sailing',
  'sparks',
]
export function wheelSource(extra = '') {
  return (
    units.map(k => read(new URL(k + '.vey', import.meta.url), 'utf8').trimEnd()).join('\n\n') +
    '\n' +
    extra
  )
}
export function compileWheel({ tests = false, ...options } = {}) {
  const compiler = createCompiler(
    read(fileURLToPath(import.meta.resolve('@veyra-lang/veyra/veyrac.wasm'))),
  )
  const src = wheelSource(tests ? read(new URL('checks.vey', import.meta.url), 'utf8') : '')
  try {
    return compiler.compile(src, { metadata: true, simd: false, maxBytes: 8 << 20, ...options })
      .bytes
  } catch (err) {
    console.error(
      src
        .split('\n')
        .slice(err.line - 2, err.line + 1)
        .join('\n'),
    )
    throw err
  }
}
