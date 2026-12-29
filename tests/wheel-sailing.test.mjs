import test from 'node:test'
import assert from 'node:assert/strict'
import { format } from '@veyra-lang/veyra'
import { readFileSync as file } from 'node:fs'
import { motor, delivery, perform } from '../tools/wheel-routes.mjs'
import { records } from '../web/wheel/records.mjs'

const key = 'moonwheel.v2'
function disk(data = null, legacy = false) {
  const files = new Map()
  if (data) files.set(legacy ? 'moonwheel.v1' : key, JSON.stringify(data))
  return () => ({
    getItem: k => files.get(k) ?? null,
    setItem: (k, v) => files.set(k, v),
  })
}
const vm = motor()
const opts = { day: () => -1, cost: t => vm.e.itemCost(t) }
const play = id => {
  const result = perform(vm, delivery(vm, id))
  assert.ok(result.won)
  return result.ticks
}

test('changing destination or viewing a locked route cannot count as a delivery', () => {
  const storage = disk({
    version: 2,
    last: 40,
    coins: 93,
    earned: 149,
    unlocked: { baker: [4], cheese: [4] },
    rows: [
      { best: -1, rides: 1.75, times: [-1], stamps: 7 },
      { rides: 0, tricks: 3, perfect: true, shortcut: true, purse: 108 },
    ],
  })
  const book = records(storage, opts)
  assert.equal(book.last, 1)
  assert.equal(book.frontier, 1)
  for (const id of [0, 2, 40, '1', NaN, -1, 1.3, Infinity]) {
    assert.equal(book.canRide(id), false)
    book.travel(id)
    assert.equal(book.last, 1)
  }
  play(40)
  const before = storage().getItem(key)
  assert.equal(book.win(vm), false)
  assert.equal(storage().getItem(key), before)
  assert.equal(book.receipt, null)
  assert.equal(book.wallet.coins, 93)
  assert.ok(book.has('baker', 4) && book.has('cheese', 4))
  assert.equal(book.rows[39].rides, 0)
})

test('old deliveries survive migration while coins, saved pairs and individual bests stay intact', () => {
  const best = play(8)
  for (const record of [{ best }, { rides: 1 }, { times: [0, 0, best] }, { rush: best }]) {
    const rows = []
    rows[7] = record
    const store = disk({ last: 40, rows, baker: 1, cheese: 2, favorites: [6] }, true)
    const legacy = records(store, opts)
    assert.equal(legacy.frontier, 9)
    assert.equal(legacy.last, 9)
    assert.equal(legacy.canRide(8), true)
    assert.equal(legacy.canRide(10), false)
    legacy.save()
    assert.equal(records(store, opts).frontier, 9)
  }
  const wallet = { coins: 1337, earned: 2257, lastDaily: 18031 }
  const store = disk({
    version: 2,
    rows: [{ best: play(1), rides: 5 }, {}, { best: play(3), rides: 1 }],
    ...wallet,
    last: 3,
    baker: 14,
    cheese: 32,
    favorites: [592, 0],
    unlocked: { baker: [14], cheese: [32] },
  })
  const book = records(store, opts)
  assert.equal(book.frontier, 4)
  const rows = structuredClone(book.rows)
  book.travel(31)
  book.settings.chat = false
  book.save()
  const fresh = records(store, opts)
  assert.equal(fresh.last, 3)
  assert.deepEqual(fresh.rows, rows)
  assert.deepEqual(fresh.wallet, wallet)
  assert.deepEqual(fresh.style, { baker: 14, cheese: 32 })
  assert.deepEqual([...fresh.favorites], [592, 0])
})

test('forty real finishes open the next island once per first clear across reloads', () => {
  const store = disk()
  let book = records(store, opts)
  for (let id = 1; id <= 40; id++) {
    assert.ok(book.canRide(id))
    assert.equal(book.frontier, id)
    assert.ok(!book.canRide(id + 1))
    const result = play(id)
    assert.ok(book.win(vm))
    const expected = Math.min(id + 1, 40)
    assert.equal(book.frontier, expected)
    assert.equal(book.receipt.opened, id === 40 ? 0 : expected)
    assert.equal(book.rows[id - 1].best, result)
    const coins = book.wallet.coins
    assert.ok(!book.win(vm))
    assert.equal(book.wallet.coins, coins)
    book = records(store, opts)
    assert.equal(book.frontier, expected)
    assert.equal(book.wallet.coins, coins)
  }
  play(1)
  book.win(vm)
  assert.equal(book.receipt.opened, 0)
  assert.equal(book.frontier, 40)
})

test('a session without storage can still reach and ride a second island', () => {
  const book = records(() => {
    throw Error('Storage disabled')
  }, opts)
  play(1)
  assert.ok(book.win(vm))
  assert.equal(book.stored, false)
  assert.equal(book.frontier, 2)
  play(2)
  assert.ok(book.win(vm))
  assert.equal(book.frontier, 3)
})

test('Veyra travel keeps the race axis, score, gear and replay inputs intact', () => {
  const f = 'web/wheel/sailing.vey'
  const source = file(new URL('../' + f, import.meta.url), 'utf8')
  assert.equal(format(source, { file: f }), source)
  const { s, e } = vm
  const route = delivery(vm, 1)
  vm.start(1)
  const position = () => [
    s.cx,
    s.cy,
    s.cs,
    s.travel,
    s.time,
    s.pace,
    s.lean,
    s.clock,
    s.lap,
    s.rolling,
    s.pocket,
    s.attachment,
  ]
  const before = position()
  for (let tick = 0; tick <= 60; tick++) {
    const t = tick / 60
    const distance = e.sailProgress(0, 1, t) * 15
    const spin = e.sailSpin(distance, 1.57)
    assert.ok(Math.abs(spin * 1.57 * s.wheelRadius - distance) < 0.00001)
    assert.ok(Math.abs(e.sailProgress(9, 0, 1 - t) - e.sailProgress(0, 9, t)) < 0.000005)
    e.sailPose(t, spin, e.sailEffort(t), 0)
    if (tick === 28) assert.ok(s.gait > 0 && s.bodyPitch > 0.08)
    assert.deepEqual(position(), before)
  }
  for (const [ticks, buttons] of route.actions) for (let k = 0; k < ticks; k++) e.advance(buttons)
  assert.equal(s.phase, 2)
  assert.equal(s.result, route.ticks)
  assert.equal(e.awards(), 7)
})
