// Run after ports-test --macos --zig and the optional guest-side replays.
// Inspect headers as well as manifests before joining a result to a build.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { examples } from './ports-fixtures.mjs'

const root = resolve(process.argv[2])
const read = (...where) => readFileSync(resolve(root, ...where))
const data = (...where) => JSON.parse(read(...where))
const run = (path, ...args) =>
  JSON.parse(execFileSync(resolve(root, path), args, { encoding: 'utf8', timeout: 90000 }))
const hashes = data('evidence.json')
const platforms = ['linux-arm64', 'linux-x64', 'win32-arm64', 'win32-x64', 'macos']
const sha = data => createHash('sha256').update(data).digest('hex')
function identify(file, target) {
  if (target.startsWith('linux-')) {
    assert.equal(file.readUInt32BE(), 0x7f454c46)
    assert.equal(file.readUInt16LE(18), target === 'linux-arm64' ? 183 : 62)
    const start = Number(file.readBigUInt64LE(32)),
      stride = file.readUInt16LE(54)
    let zeroFill = 0
    for (let i = 0; i < file.readUInt16LE(56); i++) {
      const p = start + i * stride
      if (file.readUInt32LE(p) !== 1 || file.readBigUInt64LE(p + 32) !== 0n) continue
      zeroFill++
      if (target === 'linux-x64') assert.equal(file.readBigUInt64LE(p + 16) % 4096n, 0n)
    }
    return { format: 'ELF64', zeroFill }
  }
  if (target.startsWith('win32-')) {
    assert.equal(file.readUInt16LE(), 0x5a4d)
    const at = file.readUInt32LE(60)
    assert.equal(file.readUInt32LE(at), 0x4550)
    assert.equal(file.readUInt16LE(at + 4), target === 'win32-arm64' ? 0xaa64 : 0x8664)
    assert.equal(file.readUInt16LE(at + 24), 0x20b)
    return { format: 'PE32+' }
  }
  assert.equal(file.readUInt32LE(), 0xfeedfacf)
  const cpu = file.readUInt32LE(4)
  assert.ok(cpu === 0x100000c || cpu === 0x1000007)
  return { format: 'Mach-O 64', cpu: cpu === 0x100000c ? 'arm64' : 'x64' }
}

const specs = [
  ['arm', 'linux-arm64', 'Linux ARM64'],
  ['x64', 'linux-x64', 'Linux x64 · Rosetta'],
  ['qemu', 'linux-x64', 'Linux x64 · QEMU'],
  ['wx', 'win32-x64', 'PE x64 · Wine + Rosetta'],
  ['warm', 'win32-arm64', 'PE ARM64 · Wine'],
]
const sets = specs.flatMap(([file, target, description]) => {
  if (!existsSync(resolve(root, file + '.json'))) return []
  const result = data(file + '.json')
  assert.equal(result.target, target)
  assert.equal(result.runs.length, hashes.length)
  assert.equal(result.loader, false)
  assert.equal(result.qemu, file === 'qemu')
  assert.equal(result.wine, target.startsWith('win32'))
  return [{ description, target, runs: result.runs }]
})
assert.deepEqual(
  hashes.map(s => s.id),
  examples,
)
const results = hashes.map(record => {
  const { id, ticks, observation, png } = record
  const binaries = {}
  for (const target of platforms) {
    const name =
      target === 'macos'
        ? 'Game.app/Contents/MacOS/Game'
        : target.startsWith('win32-')
          ? 'Game.exe'
          : 'Game'
    const bytes = read(id, target, name)
    const digest = sha(bytes)
    assert.equal(digest, record.binaries[target])
    binaries[target] = { sha256: digest, bytes: bytes.length, ...identify(bytes, target) }
  }
  const reference = run('checks/' + id + '/capture', '--verify')
  assert.equal(reference.tick, ticks)
  assert.equal(reference.result, 1)
  assert.deepEqual(reference.values, observation)
  assert.equal(sha(read('checks', id, 'preview.png')), png)
  const mac = run(id + '/macos/Game.app/Contents/MacOS/Game', '--verify')
  assert.deepEqual(mac.state, data('checks', id, 'input.json').state)
  const verified = sets.map(({ target, description, runs }) => {
    const r = runs.find(s => s.id === id)
    assert.equal(r.binary, binaries[target].sha256)
    assert.deepEqual(r.final, reference)
    assert.equal(r.at30.tick, 30)
    assert.equal(r.png, png)
    return { target, description, values: r.final.values.length, final: r.final.frame, png: r.png }
  })
  return { id, ticks, binaries, mac: mac.state, reference, png, verified }
})
const summary = { platforms, programs: platforms.length * results.length, results }
console.log(
  summary.programs,
  'checked binaries,',
  results.length,
  'macOS replays,',
  results.length * sets.length,
  'cross-platform replays',
)
if (process.argv.includes('--out'))
  writeFileSync(
    process.argv[process.argv.indexOf('--out') + 1],
    JSON.stringify(summary, null, 2) + '\n',
  )
