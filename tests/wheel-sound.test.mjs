import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tracks, rinds } from '../web/wheel/foley-profiles.mjs'
import { rounds } from '../web/wheel/skins.mjs'
import { foley } from '../web/wheel/foley.mjs'
import { motor } from '../tools/wheel-routes.mjs'

const takes = readdirSync('web/wheel/files/foley').map(name => name.replace(/\.bin$/, ''))

test('every deck and rind has a separate contact profile and a valid recording', () => {
  const src = readFileSync('web/wheel/world.vey', 'utf8')
  const ids = Array.from(
    src
      .slice(src.indexOf('const BREAD ='), src.indexOf('const OLIVE ='))
      .matchAll(/^const [A-Z]+ = (\d+)/gm),
    m => Number(m[1]),
  )
  assert.deepEqual(
    ids,
    tracks.map((_, i) => i),
  )
  assert.equal(rounds.length, rinds.length)
  for (const [table, index] of [
    [tracks, 2],
    [rinds, 1],
  ]) {
    assert.equal(new Set(table.map(row => JSON.stringify(row))).size, table.length)
    for (const entry of table) {
      assert.ok(takes.includes(entry[index]), entry[index])
      assert.ok(entry.every((v, n) => n === index || (Number.isFinite(v) && v > 0)))
    }
  }
  for (const name of takes) {
    const bytes = readFileSync('web/wheel/files/foley/' + name + '.bin')
    assert.ok(bytes.length > 0.09 * 22050 && bytes.length < 0.5 * 22050, name)
    assert.equal(bytes[0], 128, name)
    assert.equal(bytes.at(-1), 128, name)
    assert.ok(Math.max(...bytes) > 177, name)
    assert.ok(Math.min(...bytes) < 80, name)
  }
})
test('unavailable audio and disposal do not stop a ride or acquire a new context', () => {
  let attempts = 0
  const f = foley(() => {
    attempts++
    throw new Error('device unavailable')
  })
  f.set(false)
  f.equip(18)
  f.prepare()
  assert.equal(attempts, 0)
  f.set(true)
  f.fire(2)
  f.audition(3)
  f.observe({}, {})
  f.mix()
  f.stop()
  assert.equal(f.ready, false)
  assert.equal(f.voices, 0)
  f.destroy()
  f.destroy()
  f.set(true)
  assert.equal(attempts, 1)
})
test('medallions render in strips without changing geometry colours or growing memory', () => {
  const vm = motor(),
    { e, a } = vm
  vm.start(5)
  const workspace = e.memory.buffer
  const wax = Object.values(a.wax)
  for (let i = 0; i < wax.length; i++) wax[i][0] = 0.143 + i * 0.011
  const original = wax.map(v => v[0])
  const size = e.rindTexels()
  const seen = new Set()
  const tex = a.selvedge.rgba
  for (const [id, y, n] of [
    [-1, 0, 512],
    [40, 0, 512],
    [7, 512, 512],
    [7, -1, 512],
    [8, 1, 710],
    [8, 0, 0],
  ])
    assert.equal(e.waxPrint(id, y, n, 0, 0, 0), 0)
  for (let id = 4; id < 40; id++) {
    let start = 0
    const sum = createHash('sha256')
    while (start < size) {
      const n = e.waxPrint(id, start, size, 0.815, 0.431, 0.252)
      assert.equal(n, Math.min(tex.length / size, size - start))
      if (start === 0) assert.equal(tex[0], 0)
      if (start <= size / 2 && size / 2 < start + n)
        assert.equal(tex[(size / 2 - start) * size + size / 2] >>> 24, 255)
      sum.update(tex.subarray(0, n * size))
      start += n
      assert.deepEqual(
        wax.map(v => v[0]),
        original,
      )
    }
    assert.equal(start, size)
    seen.add(sum.digest('hex'))
    assert.equal(e.memory.buffer, workspace)
  }
  assert.equal(seen.size, 36)
})
