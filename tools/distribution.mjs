// Produce local, reproducible files. No publishing or network access.
import { readFileSync as read, writeFileSync as write, mkdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { zipSync, unzipSync } from 'fflate'
import { checkSite } from './check-site.mjs'
import { checkCompiler } from './compiler.mjs'
const [name, ...rest] = process.argv.slice(2)
if (!name || rest.length || existsSync(name))
  throw Error('Use node tools/distribution.mjs NEW_FOLDER')
const output = resolve(name)
const version = JSON.parse(read('package.json')).version
assert.match(version, /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const source = checkCompiler()
const site = checkSite()
const records = []
const sums = []
function archive(type, files) {
  const paths = Object.keys(files).sort()
  for (const path of paths)
    assert.ok(!path.startsWith('/') && !path.includes('\\') && !path.split('/').includes('..'))
  const stream = zipSync(
    Object.fromEntries(paths.map(path => [path, new Uint8Array(files[path])])),
    { level: 6, mtime: new Date(2020, 0, 1) },
  )
  const copy = unzipSync(stream)
  assert.deepEqual(Object.keys(copy).sort(), paths)
  for (const path of paths) assert.equal(sha(files[path]), sha(copy[path]), path)
  const filename = 'veyra-' + type + '-' + version + '.zip'
  records.push({
    name: filename,
    sha256: sha(stream),
    size: stream.length,
    files: paths.map(path => ({ path, bytes: files[path].length, sha256: sha(files[path]) })),
  })
  return [filename, stream]
}
const builds = [
  archive('engine', Object.fromEntries(site.map(file => [file, read('docs/' + file)]))),
  archive('games', {
    'Cala Luma.html': read('docs/island/index.html'),
    'Kite Post.html': read('docs/character/index.html'),
    'Murmuration.html': read('docs/murmuration/index.html'),
    'Mimo and the Moonwheel.html': read('docs/wheel/index.html'),
    'The Sun Room.html': read('docs/lighting/index.html'),
    'LICENSE.txt': read('LICENSE'),
    'README.txt': Buffer.from(
      'Open a game in a WebGL 2 browser. Each HTML file works on its own.\n\n' +
        'For Mimo, hold W to roll, steer with A and D, lean with Q and E, brake with S and hold Space to charge. Release to jump. Press G before riding to choose gear. On a phone, choose Roll out. Pick a numbered island or open the shirt button for the shop. Complete a delivery to open the next island.\n\n' +
        'For Kite Post, open Campaign for 50 deliveries. Hold Space to glide and press C to duck. Read the next seal before takeoff.\n\n' +
        'For Murmuration, drag through the sky to guide the flock or choose Scatter. Press Space to pause.\n\n' +
        'Controls, source and export instructions\nhttps://veyra-lang.github.io/engine/guide/\n',
    ),
  }),
]
builds.push([
  'manifest.json',
  Buffer.from(
    JSON.stringify(
      {
        version,
        compiler: source.revision,
        wasm: source.files['compiler/veyrac.wasm'],
        archives: records,
      },
      null,
      2,
    ) + '\n',
  ),
])
mkdirSync(dirname(output), { recursive: true })
mkdirSync(output)
for (const [file, bytes] of builds) {
  write(join(output, file), bytes, { flag: 'wx' })
  const sum = sha(bytes)
  assert.equal(sha(read(join(output, file))), sum)
  sums.push(sum + '  ' + file)
}
write(join(output, 'SHA256SUMS'), sums.join('\n') + '\n', { flag: 'wx' })
console.log(sums.join('\n'))
