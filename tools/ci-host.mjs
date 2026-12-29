import './ports-source.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { example } from './ports-fixtures.mjs'

const { exportGame, checkExport } = await import('../packages/studio/ports/index.mjs')
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const mac = process.platform === 'darwin'
const target = mac ? 'macos' : process.platform + '-' + process.arch
const cc = process.env.CC || 'cc'
const options = /(?:^|[\\/])zig(?:\.exe)?$/i.test(cc) ? { zig: cc } : { cc }
const run = (binary, ...args) =>
  execFileSync(binary, args, { encoding: 'utf8', timeout: 180000 }).trim()

// Fail here if the native toolchain is missing. A cross-built archive alone
// cannot tell us whether the player actually starts and verifies a recording.
console.log('Native host', target, process.version)
console.log(run(cc, ...(options.zig ? ['cc'] : []), '--version').split('\n')[0])
mkdirSync('.tmp', { recursive: true })
const root = mkdtempSync(resolve('.tmp/native-host-'))
try {
  for (const id of ['orchard', 'sparks']) {
    const tape = example(id)
    const out = join(root, id)
    const manifest = exportGame(tape, { ...options, target: 'desktop', out })
    assert.deepEqual(manifest.targets, [target])
    assert.equal(checkExport(out).verified, true)
    const binary = join(out, manifest.artifacts[0].entry)
    const result = JSON.parse(run(binary, '--verify'))
    if (mac) assert.deepEqual(result.state, tape.state)
    else {
      assert.equal(result.tick, tape.state.tick)
      assert.equal(result.result, 1)
      assert.ok(tape.scene ? result.nodes > 0 : result.shapes > 0)
      const initial = JSON.parse(run(binary, '--smoke'))
      assert.equal(initial.tick, 0)
      assert.notEqual(initial.frame, result.frame)
    }
    console.log(target, id, 'verified', tape.state.tick, 'recorded ticks')
  }
} finally {
  rmSync(root, { force: true, recursive: true })
}
