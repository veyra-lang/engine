import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { tour, motor, perform, delivery } from '../tools/wheel-routes.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { machine } from '../web/wheel/runtime.mjs'
import { routeAtlas } from '../web/wheel/atlas.mjs'
import { lookCode, readLook } from '../web/wheel/wardrobe.mjs'
import { records, lookId, lookFromId, specialCourse, coursesByName } from '../web/wheel/records.mjs'
import { bakers, rounds } from '../web/wheel/skins.mjs'

const vm = motor()
const paths = tour(vm)
const data = routeAtlas(vm)
const main = paths.filter(p => !p.short)
const discount = () => ({ day: () => -1, cost: t => vm.e.itemCost(t) })
function storage(preload) {
  const files = new Map(Object.entries(preload ?? {}))
  return () => ({
    getItem: key => files.get(key) ?? null,
    setItem: (key, value) => files.set(key, value),
  })
}

test('fifty real paths, five visits per location and a reason to steer or jump', () => {
  assert.equal(new Set(coursesByName).size, 50)
  assert.equal(new Set(data.map(row => row.path)).size, 50)
  assert.equal(main.length, 50)
  assert.equal(paths.length - main.length, 21)
  for (const [k, row] of data.entries()) {
    const n = k + 1
    assert.equal(row.tier, Math.floor(k / 10))
    assert.equal(row.place, k % 10)
    assert.ok(row.length >= 116 && row.length <= (n === 50 ? 340 : 300))
    assert.ok(row.count > 12 && row.count <= 96)
    assert.ok(row.jumps > 0 || n === 3)
    assert.equal(
      row.fork,
      paths.some(p => p.id === n && p.short),
    )
    vm.start(n)
    for (let i = 0; i < 9000 && vm.s.phase !== 2; i++) vm.e.advance(1)
    assert.equal(vm.s.result, 0, 'Holding forward won ' + n)
    assert.equal(vm.e.calculatePay(true, 0, false, false), 0)
  }
})
test('recorded 0.2.1 takeoffs and steering still clear all routes with charged jumps', () => {
  // Older recordings committed to a jump on the ninth tick of a press.
  // Change only the jump bit. Preserve each original takeoff and every
  // steering input. Rebuild the whole tape before starting simulation.
  const source = new URL('./fixtures/wheel-tour.json', import.meta.url)
  const rides = JSON.parse(readFileSync(source, 'utf8'))
  const recorded = createHash('sha256')
    .update(JSON.stringify(rides.map(r => r.actions)))
    .digest('hex')
  assert.equal(recorded, 'd558b829457dcabf5d4fcc06dd932a15c4926c9b2d1fb44ce90679015c5b4736')
  const runs = new Set()
  const replay = machine(compileWheel())
  let frames = 0
  for (const ride of rides) {
    assert.equal(replay.e.startClassic(ride.id), 1)
    runs.add(ride.id + '/' + ride.short)
    const original = ride.actions.flatMap(([ticks, buttons]) => {
      assert.ok(Number.isInteger(ticks) && ticks >= 1 && ticks <= 6000)
      assert.ok(Number.isInteger(buttons) && buttons >= 0 && buttons <= 127)
      return Array(ticks).fill(buttons)
    })
    const adapted = original.map(keys => keys & ~64)
    for (let i = 0; i < original.length; i++) {
      if (!(original[i] & 64) || original[i - 1] & 64) continue
      const release = i + 8
      assert.ok(release >= 40 && release < original.length)
      for (let j = release - 40; j < release; j++) adapted[j] |= 64
    }
    for (const keys of adapted) replay.e.advance(keys)
    frames += adapted.length
    assert.equal(replay.s.phase, 2, 'Course ' + ride.id)
    assert.equal(replay.e.awards(), 7, 'Course ' + ride.id)
    assert.equal(replay.s.skipPath, ride.short, 'Branch on ' + ride.id)
  }
  assert.equal(runs.size, 56)
  assert.equal(frames, 229848)
})

test('all main and split runs use ordinary buttons and agree in optimized and scalar builds', () => {
  const scalar = machine(compileWheel({ optimize: false, simd: false }))
  let cash = 0
  for (const route of paths) {
    const { id, short, par, actions } = route
    assert.ok(actions.every(([t, k]) => Number.isSafeInteger(t) && t > 0 && k > 0 && k < 128))
    const fast = perform(vm, route)
    assert.deepEqual(perform(scalar, route), fast)
    assert.equal(fast.awards, 7, 'all goals on ' + id)
    assert.equal(fast.won, true)
    assert.equal(fast.falls + fast.bumps, 0)
    assert.ok(route.minMargin > 0 && route.maxLean < 1.09)
    assert.equal(fast.ticks, route.ticks)
    assert.ok(fast.ticks <= par)
    const s = vm.s
    for (const k of ['pocket', 'combo', 'airPickups', 'cleanLandings', 'found', 'skipPath'])
      assert.equal(s[k], scalar.s[k], k + ' on ' + id)
    assert.ok(s.pocket > 0 && s.pocket <= s.moneyCount)
    const pay = vm.e.calculatePay(true, 0, false, false)
    assert.equal(pay, scalar.e.calculatePay(true, 0, false, false))
    if (short) assert.ok(route.ticks < main.find(p => p.id === id).ticks)
    else cash += pay
  }
  const shop = [...bakers.slice(4), ...rounds.slice(4)].reduce(
    (sum, item) => sum + vm.e.itemCost(item.tier),
    0,
  )
  assert.ok(cash >= shop, 'A full perfect tour can buy the collection without repeating courses')
})
test('a brittle span gives a moving wheel time but will not hold a parked one', () => {
  const line = main.find(r => r.id === 9)
  vm.start(9)
  let reached = false
  outer: for (const [n, k] of line.actions)
    for (let i = 0; i < n; i++) {
      vm.e.advance(k)
      const id = vm.s.support
      if (id >= 0 && vm.a.deck.effect[id] === 1 && vm.s.cs > vm.a.deck.a[id] + 0.68) {
        reached = true
        break outer
      }
    }
  assert.ok(reached)
  for (let i = 0; i < 420 && vm.s.phase === 0; i++) vm.e.advance(2)
  assert.equal(vm.s.fallReason, 4)
  assert.equal(vm.s.phase, 1)
  vm.e.retry()
  assert.equal(vm.s.phase, 0)
  assert.ok(vm.s.grounded)
  for (let i = 0; i < vm.s.pieces; i++) assert.equal(vm.a.deck.elapsed[i], 0)
})
test('no deposit on retry, no duplicate pickup after a flag, no award for a failed one-life run', () => {
  const book = records(storage(), discount())
  vm.start(1)
  for (let i = 0; i < 239; i++) vm.e.advance(1)
  const first = vm.s.pocket
  assert.ok(first > 0)
  vm.e.retry()
  assert.equal(book.win(vm), false)
  for (let i = 0; i < 239; i++) vm.e.advance(1)
  assert.equal(vm.s.pocket, first)
  for (let i = 0; i < 4000 && vm.s.phase !== 2; i++) vm.e.advance(vm.e.takeoff() === 2 ? 65 : 1)
  assert.equal(vm.s.phase, 2)
  assert.equal(book.win(vm, { rush: true }), false)
  assert.equal(book.wallet.coins, 0)
  vm.start(2)
  assert.equal(vm.s.pocket, 0)
})
test('a completed run deposits once, daily and first-visit bonuses do not repeat', () => {
  let day = 21000
  const options = { ...discount(), day: () => day }
  const id = specialCourse(day)
  const prior = main.slice(0, id - 1).map(ride => {
    const finish = perform(vm, ride)
    assert.ok(finish.won)
    return { best: finish.ticks, rides: 1 }
  })
  const disk = storage({ 'moonwheel.v2': JSON.stringify({ version: 2, rows: prior }) })
  const book = records(disk, options)
  assert.equal(book.frontier, id)
  const route = main.find(p => p.id === id)
  perform(vm, route)
  assert.ok(book.win(vm, { rush: true, splits: [61] }))
  const paid = book.wallet.coins
  assert.ok(book.receipt.daily && book.receipt.rush && book.receipt.first)
  assert.equal(book.receipt.fresh, 7)
  assert.equal(book.win(vm), false)
  assert.equal(book.wallet.coins, paid)
  const loaded = records(disk, options)
  assert.equal(loaded.dailyReady, false)
  assert.deepEqual(loaded.rows[id - 1].splits, [61])
  perform(vm, route)
  loaded.win(vm)
  assert.equal(loaded.receipt.pay, paid - 24 - 20 - 24 - 16)
  assert.equal(loaded.receipt.fresh, 0)
  day += 1
  assert.notEqual(loaded.daily, id)
  assert.equal(loaded.dailyReady, true)
  day -= 2
  assert.equal(loaded.dailyReady, false)
})
test('an outfit and wheel can be previewed, bought together, retained and worn independently', () => {
  const disk = storage(),
    book = records(disk, discount())
  const look = { baker: 4, cheese: 4 }
  const price = book.quote(look).total
  assert.ok(price > 0)
  assert.equal(book.wear(look), false)
  assert.equal(book.buyLook(look, price).reason, 'funds')
  assert.equal(book.total, 8)
  const first = delivery(vm, 1)
  perform(vm, first)
  book.win(vm)
  const balance = book.wallet.coins
  const other = records(disk, discount())
  assert.equal(book.buyLook(look, price - 1).reason, 'changed')
  assert.equal(book.wallet.coins, balance)
  assert.ok(book.buyLook(look, price).ok)
  assert.equal(book.total, 10)
  assert.equal(other.buyLook(look, price).reason, 'changed')
  assert.equal(other.wallet.coins, balance - price)
  assert.equal(other.quote(look).total, 0)
  const after = records(disk, discount())
  assert.deepEqual(after.style, look)
  assert.ok(after.wear({ baker: 4, cheese: 1 }))
  assert.equal(after.wallet.coins, balance - price)
  assert.equal(after.wallet.earned, balance)
  assert.equal(after.quote({ baker: 0, cheese: 40 }), null)
})
test('every one of 1,600 links round-trips, legacy IDs map to the same pair and favorites confer no ownership', () => {
  const hashes = new Set()
  for (let baker = 0; baker < 40; baker++)
    for (let cheese = 0; cheese < 40; cheese++) {
      const encoded = lookCode(baker, cheese)
      hashes.add(encoded)
      assert.deepEqual(readLook(encoded), { baker, cheese })
      assert.deepEqual(lookFromId(lookId(baker, cheese)), { baker, cheese })
      if (baker < 4 && cheese < 4) assert.equal(encoded, '#look=' + baker + cheese)
    }
  assert.equal(hashes.size, 1600)
  const old = JSON.stringify({
    rows: [{ best: 3421, stamps: 5, rides: 4 }],
    baker: 3,
    cheese: 2,
    favorites: [1, 6, 9, 15],
    quality: 'fast',
  })
  const db = storage({ 'moonwheel.v1': old })
  const book = records(db, discount())
  assert.deepEqual([...book.favorites], [1, 42, 81, 123])
  assert.equal(book.rows[0].best, 3421)
  assert.equal(book.rows[0].stamps, 5)
  assert.equal(book.rows[0].rides, 4)
  assert.equal(book.settings.quality, 'fast')
  book.favorites.add(1599)
  book.save()
  const after = records(db, discount())
  assert.ok(after.favorites.has(1599))
  assert.equal(after.has('baker', 39), false)
  assert.equal(after.has('cheese', 39), false)
  assert.equal(db().getItem('moonwheel.v1'), old)
})
test('a session without storage can still earn and use the same local coins', () => {
  const book = records(() => {
    throw Error('Storage disabled')
  }, discount())
  perform(vm, delivery(vm, 1))
  assert.ok(book.win(vm))
  assert.equal(book.stored, false)
  const look = { baker: 4, cheese: 0 }
  const price = book.quote(look).total
  const balance = book.wallet.coins
  assert.ok(book.buyLook(look, price).ok)
  assert.equal(book.wallet.coins, balance - price)
  assert.ok(book.has('baker', 4))
  assert.equal(book.stored, false)
})

test('a later settings write in a stale window preserves the wallet, best time and new inventory', () => {
  const db = storage()
  const old = records(db, discount())
  const live = records(db, discount())
  perform(vm, delivery(vm, 1))
  live.win(vm)
  const before = live.wallet.coins
  const pair = { baker: 4, cheese: 0 }
  const amount = live.quote(pair).total
  assert.ok(live.buyLook(pair, amount).ok)
  old.settings.sound = true
  old.save()
  const now = records(db, discount())
  assert.equal(now.wallet.coins, before - amount)
  assert.ok(now.has('baker', 4))
  assert.equal(now.rows[0].best, live.rows[0].best)
  assert.equal(now.settings.sound, true)
})
test('input against a manual camera stop leaves normal play unmodified and stays inside clear scenery', () => {
  const free = motor()
  const rig = motor()
  for (const angle of [-1.45, 1.45]) {
    for (const id of [14, 24, 33, 40]) {
      const route = main.find(path => path.id === id)
      rig.start(id)
      free.start(id)
      rig.e.viewOffset(angle, 0.0)
      for (const [ticks, buttons] of route.actions)
        for (let k = 0; k < ticks; k++) {
          rig.e.advance(buttons)
          free.e.advance(buttons)
          assert.ok(Math.abs(rig.s.cameraX) < 8.5)
          assert.equal(rig.s.cs, free.s.cs)
          assert.equal(rig.s.cx, free.s.cx)
          assert.equal(rig.s.cy, free.s.cy)
        }
      assert.equal(rig.e.awards(), 7)
    }
  }
})
