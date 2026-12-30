import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { buildWheel } from '../web/wheel/build.mjs'
import { records, format } from '../web/wheel/records.mjs'
import { bakers, rounds, readLook, lookCode } from '../web/wheel/wardrobe.mjs'
import { portrait } from '../web/wheel/files.mjs'
import { motor, perform, tape, shortcut } from '../tools/wheel-routes.mjs'

test('all pairs have exact portable codes and each kit part has a different in-engine view', () => {
  assert.equal(rounds.length, 40)
  assert.equal(bakers.length, 40)
  const pictures = ['baker', 'cheese'].flatMap(type => bakers.map((_, n) => portrait(type, n)))
  assert.equal(new Set(pictures).size, 80)
  for (const picture of pictures)
    assert.match(picture, /^data:image\/(?:webp|png);base64,[\w+/=]+$/)
  for (let baker = 0; baker < 4; baker++)
    for (let cheese = 0; cheese < 4; cheese++) {
      assert.deepEqual(readLook(lookCode(baker, cheese)), { baker, cheese })
    }
  for (const fragment of [
    '',
    '#look=04',
    '#look=4',
    '#look=011',
    '#look=12&next=3',
    '#look=-1',
    '#look=25',
    '#look=NaN',
    '#look=3.1',
    '#look=%30%32',
  ]) {
    assert.equal(readLook(fragment), null)
  }
  for (const bad of [40, NaN, null, '0', -1, 0.125]) {
    assert.throws(() => lookCode(bad, 0), RangeError)
    assert.throws(() => lookCode(0, bad), RangeError)
  }
})
test('switches and favorite pairs leave the fastest successful ride intact', () => {
  let db = '{}'
  const store = () => ({
    getItem() {
      return db
    },
    setItem(key, value) {
      assert.equal(key, 'moonwheel.v2')
      db = value
    },
  })
  const vm = motor()
  const main = tape(vm, 2),
    knife = shortcut(vm, 2)
  // Legacy saves may contain a best time before ride counts existed.
  const before = perform(vm, tape(vm, 1))
  assert.ok(before.won)
  db = JSON.stringify({ rows: [{ best: before.ticks }] })
  let book = records(store)
  perform(vm, main)
  assert.equal(book.win(vm), true)
  perform(vm, knife)
  assert.equal(book.win(vm), true)
  book.style.baker = 2
  book.style.cheese = 3
  book.favorites.add(11)
  book.settings.sound = true
  book.save()
  book = records(store)
  assert.deepEqual(book.style, { baker: 2, cheese: 3 })
  assert.deepEqual([...book.favorites], [11])
  assert.equal(book.settings.sound, true)
  perform(vm, main)
  assert.equal(book.win(vm), false)
  const again = records(store)
  const { best, stamps, shortcut: short, rides } = again.rows[1]
  assert.deepEqual(
    { best, stamps, short, rides },
    { best: knife.ticks, stamps: 7, short: true, rides: 3 },
  )
  assert.equal(format(best), (Math.floor((knife.ticks * 100) / 120) / 100).toFixed(2))
  vm.start(1)
  assert.equal(book.win(vm), false)
  assert.equal(book.rows[0].rides, 0)
  assert.equal(book.rows[0].best, before.ticks)
})
test('blocked storage, truncated JSON and out-of-range options have safe defaults', () => {
  const values = [
    '{',
    'null',
    '[1,2,3]',
    '{"rows":[{"best":-1,"stamps":19,"rides":0.2}],"favorites":[-1,16,true],"baker":-7,"cheese":4,"quality":"other"}',
  ]
  for (const data of values) {
    const book = records(() => ({ getItem: () => data }))
    assert.deepEqual(book.style, { baker: 0, cheese: 0 })
    assert.equal(book.settings.quality, 'auto')
    assert.equal(book.favorites.size, 0)
    assert.ok(book.rows.every(row => !row.best && !row.stamps && !row.rides))
  }
  const book = records(() => {
    throw Error('Unavailable')
  })
  assert.equal(book.save(), false)
  const vm = motor()
  perform(vm, tape(vm, 1))
  assert.equal(book.win(vm), true)
  assert.equal(book.rows[0].stamps, 7)
})
test('the Pages build is a single policy-protected page with no production inspector', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'wheel-'))
  try {
    const release = await buildWheel(dir)
    const html = await readFile(join(dir, 'wheel/index.html'), 'utf8')
    assert.equal(html, release.html)
    assert.ok(release.wasm > 0)
    assert.match(html, /default-src 'none'/)
    assert.match(html, /script-src-attr 'none'/)
    assert.match(html, /lang="en"/)
    assert.ok(!html.includes('__moonwheelInspect'))
    assert.doesNotMatch(
      html,
      /<script[^>]+\bsrc=|<link[^>]+href=|\bfetch\(|\bgetDisplayMedia\(|\bgetUserMedia\(/i,
    )
    assert.doesNotMatch(html, /copy agent|prompt for|ask an agent/i)
    assert.ok(
      !release.inputs.some(id => /node_modules\/three\/|veyrac\.wasm|\/compiler\.mjs/.test(id)),
    )
    assert.ok(release.inputs.some(id => id.endsWith('/render/renderer.mjs')))
    let active = 0
    for (const [, attributes, script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (attributes.includes('text/plain')) continue
      const hash = createHash('sha256').update(script).digest('base64')
      assert.ok(html.includes("'sha256-" + hash + "'"))
      active++
    }
    assert.equal(active, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
