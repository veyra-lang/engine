// Check the exact input set as well as file contents. A new adapter can
// change an exported project even when the pinned Wasm module is unchanged.
import { readFileSync as read, writeFileSync as write, lstatSync, readdirSync } from 'node:fs'
import { resolve, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
const file = 'vendor/veyra.lock.json'
const root = resolve('vendor/veyra')
const json = f => JSON.parse(read(f))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
function listing(dir = root) {
  const files = []
  for (const name of readdirSync(dir).sort()) {
    if (name === 'node_modules' || name === '.DS_Store') continue
    const path = resolve(dir, name)
    const stat = lstatSync(path)
    if (stat.isDirectory()) files.push(...listing(path))
    else {
      assert(stat.isFile(), 'Expected a regular file at ' + path)
      files.push(relative(root, path).split(sep).join('/'))
    }
  }
  return files
}
export function checkCompiler(checkout) {
  const data = json(file)
  assert.match(data.revision, /^[0-9a-f]{40}$/)
  const names = listing()
  assert.deepEqual(
    names.sort(),
    Object.keys(data.files).sort(),
    'Untracked or missing compiler input',
  )
  for (const name of names) {
    const bytes = read(resolve(root, name))
    assert.equal(sha(bytes), data.files[name], name + ' changed in vendor')
    if (checkout && name !== 'package.json')
      assert.equal(sha(read(resolve(checkout, name))), data.files[name], name + ' changed in Labs')
  }
  if (checkout) {
    const pin = json(resolve(checkout, 'language.lock.json'))
    assert.equal(data.revision, pin.revision)
    assert.equal(data.files['compiler/veyrac.wasm'], pin.wasmSha256)
  }
  assert.ok(WebAssembly.validate(read(resolve(root, 'compiler/veyrac.wasm'))))
  const language = json(resolve(root, 'package.json'))
  if (checkout) assert.deepEqual(language.exports, json(resolve(checkout, 'package.json')).exports)
  for (const name of ['engine', 'studio']) {
    const pkg = json('packages/' + name + '/package.json')
    assert.equal(pkg.dependencies[language.name], language.version, name + ' compiler version')
  }
  // Historical platform reports remain tied to the compiler they actually used.
  const current = json('manual/verified-compiler.json')
  assert.equal(current.format, 'veyra.compiler-verification.1')
  assert.equal(new Set(current.games.map(game => game.id)).size, 6)
  for (const game of current.games) {
    assert.ok(game.ticks > 0 && game.checkpointBytes > 0)
    for (const key of ['wasmSHA256', 'projectSHA256', 'executableSHA256', 'previewSHA256'])
      assert.match(game[key], /^[a-f0-9]{64}$/)
  }
  const proof = current.compiler
  assert.equal(proof.revision, data.revision, 'Update the native test report for this compiler')
  assert.equal(
    proof.wasmSHA256,
    data.files['compiler/veyrac.wasm'],
    'Native export tests used another module',
  )
  console.log('Verified compiler', data.revision, names.length, 'inputs')
  return data
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, checkout] = process.argv.slice(2)
  if (mode && (!['--compare', '--refresh'].includes(mode) || !checkout))
    throw Error('Use --compare or --refresh and a local Labs directory')
  if (mode === '--refresh') {
    const previous = checkCompiler()
    const pin = json(resolve(checkout, 'language.lock.json'))
    assert.match(pin.revision, /^[0-9a-f]{40}$/)
    const staged = new Map()
    const files = {}
    // Include the shared file-command resolver alongside both CLI clients.
    const inputs = new Set([
      ...Object.keys(previous.files),
      'src/local-sources.mjs',
      'src/local-sources.d.mts',
    ])
    for (const name of [...inputs].sort()) {
      const path = name === 'package.json' ? resolve(root, name) : resolve(checkout, name)
      assert(lstatSync(path).isFile(), name)
      let bytes = read(path)
      if (name === 'package.json') {
        // Keep the private workspace package, with the same public entry
        // points as the sibling Labs checkout.
        const pkg = JSON.parse(bytes)
        const language = json(resolve(checkout, 'package.json'))
        assert.equal(language.version, pkg.version)
        pkg.exports = language.exports
        for (const value of Object.values(pkg.exports)) {
          for (const part of typeof value === 'string' ? [value] : Object.values(value))
            assert.ok(inputs.has(part.replace(/^\.\//, '')), 'Missing vendor input ' + part)
        }
        bytes = Buffer.from(JSON.stringify(pkg, null, 2) + '\n')
      }
      staged.set(name, bytes)
      files[name] = sha(bytes)
    }
    assert.equal(files['compiler/veyrac.wasm'], pin.wasmSha256)
    assert.ok(WebAssembly.validate(staged.get('compiler/veyrac.wasm')))
    for (const [name, bytes] of staged)
      if (files[name] !== previous.files[name]) write(resolve(root, name), bytes)
    write(file, JSON.stringify({ revision: pin.revision, files }, null, 2) + '\n')
    console.log('Copied checked inputs. Refresh native test evidence before release verification.')
  } else checkCompiler(checkout)
}
