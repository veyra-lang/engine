// The game is one page that also works from a disk. Pass this plugin to
// esbuild to write everything in the files folder into the script. `extra`
// adds files that exist only during the build, such as the compiled program.
import { readFileSync, readdirSync } from 'node:fs'
const folder = new URL('files/', import.meta.url)

function collect(at = '') {
  return readdirSync(new URL(at, folder), { withFileTypes: true })
    .filter(entry => !entry.name.startsWith('.'))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap(entry => (entry.isDirectory() ? collect(at + entry.name + '/') : [at + entry.name]))
}

const module = files => `const files = ${JSON.stringify(files)}
export function file(path) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(files[path])
  const text = atob(files[path]),
    bytes = new Uint8Array(text.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i)
  return bytes
}
export const portrait = (type, n) =>
  'data:image/webp;base64,' + files['portraits/' + type + '-' + String(n).padStart(2, '0') + '.webp']
`

export const packFiles = (extra = {}) => ({
  name: 'wheel-files',
  setup(build) {
    build.onLoad({ filter: /[\\/]web[\\/]wheel[\\/]files\.mjs$/ }, () => {
      const all = collect().map(path => [path, readFileSync(new URL(path, folder))])
      const text = [...all, ...Object.entries(extra)].map(([path, bytes]) => [
        path,
        Buffer.from(bytes).toString('base64'),
      ])
      return { contents: module(Object.fromEntries(text)), loader: 'js' }
    })
  },
})
export const wheelFiles = packFiles()
