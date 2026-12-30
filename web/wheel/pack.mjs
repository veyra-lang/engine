// The game is one page that also works from a disk. Pass this plugin to
// esbuild to write everything in the files folder into the script.
import { readFileSync, readdirSync } from 'node:fs'
const folder = new URL('files/', import.meta.url)

function collect(at = '') {
  return readdirSync(new URL(at, folder), { withFileTypes: true })
    .filter(entry => !entry.name.startsWith('.'))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap(entry => (entry.isDirectory() ? collect(at + entry.name + '/') : [at + entry.name]))
}

const module = files => `const files = ${JSON.stringify(files)}
export const file = path =>
  Uint8Array.fromBase64?.(files[path]) ?? Uint8Array.from(atob(files[path]), c => c.charCodeAt(0))
export const portrait = (type, n) =>
  'data:image/webp;base64,' + files['portraits/' + type + '-' + String(n).padStart(2, '0') + '.webp']
`

export const wheelFiles = {
  name: 'wheel-files',
  setup(build) {
    build.onLoad({ filter: /[\\/]web[\\/]wheel[\\/]files\.mjs$/ }, () => ({
      contents: module(
        Object.fromEntries(
          collect().map(path => [path, readFileSync(new URL(path, folder)).toString('base64')]),
        ),
      ),
      loader: 'js',
    }))
  },
}
