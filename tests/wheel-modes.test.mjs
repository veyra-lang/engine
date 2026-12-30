import test from 'node:test'
import assert from 'node:assert/strict'
import { compileWheel } from '../web/wheel/compile.mjs'
import { machine, controls as K } from '../web/wheel/runtime.mjs'
import { delivery, tape as playPlan, survey as scout } from '../tools/wheel-routes.mjs'
import {
  analog,
  decode,
  encode,
  feed,
  fromMasks,
  player,
  recorder,
  survey,
  RELEASE,
  RETRY,
} from '../web/wheel/tape.mjs'
import { draw, errandBook, chestFor } from '../web/wheel/quests.mjs'
import { offers, perks, plan, rules, shiftBook, stops } from '../web/wheel/shift.mjs'
import { ledger, postcards, rankOf } from '../web/wheel/ledger.mjs'
import { arrange } from '../web/wheel/tune.mjs'

const program = new WebAssembly.Module(compileWheel())
const vm = machine(program)
const shelf = (seed = {}) => {
  const data = new Map(Object.entries(seed))
  return () => ({
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    data,
  })
}
const fields = ['result', 'flair', 'flowBest', 'crumbs', 'pocket', 'falls', 'bumps', 'cs', 'cx']
const snapshot = v => fields.map(k => v.s[k])

test('every built-in line survives a trip through a link', () => {
  const second = machine(program)
  for (let id = 1; id <= 50; id++) {
    const run = delivery(vm, id)
    const ride = fromMasks(id, run.actions, vm.s.result)
    const link = encode(ride)
    assert.ok(link.length < 1200, 'link length on ' + id)
    const copy = decode(link)
    assert.deepEqual(copy, { ...ride, ticks: copy.ticks })
    const check = survey(second, copy)
    assert.ok(check.valid, 'course ' + id)
    assert.equal(check.result, ride.result)
  }
})

test('analog hands, pauses and retries replay to the same bit', () => {
  const tape = recorder()
  vm.start(7)
  vm.e.equip(2)
  const give = code => {
    feed(vm.e, code)
    tape.push(code)
  }
  for (let i = 0; i < 1900; i++) {
    const wave = Math.sin(i * 0.031)
    if (i === 260) give(RELEASE)
    if (i === 700 || i === 1310) give(RETRY)
    give(
      i % 5 === 0
        ? K.forward | (wave > 0 ? K.leanLeft : K.leanRight)
        : analog(0.9, wave * 0.24, -vm.s.lean * 0.9, 0, i % 340 > 290),
    )
  }
  const before = snapshot(vm)
  const ride = decode(
    encode({ ...fromMasks(7, [], 1), gear: 2, runs: tape.runs, result: Math.max(1, vm.s.result) }),
  )
  const other = machine(program)
  const reel = player(other, ride)
  while (!reel.done) reel.step()
  assert.deepEqual(snapshot(other), before)
  assert.ok(vm.s.falls >= 2)
})

test('a damaged or invented link never becomes a rival', () => {
  delivery(vm, 1)
  const ride = fromMasks(1, delivery(vm, 1).actions, vm.s.result)
  const link = encode(ride)
  for (const bad of [
    '',
    'x',
    link.slice(0, -9),
    link + 'AAAA',
    '!' + link,
    'A'.repeat(60000),
    null,
  ])
    assert.equal(decode(bad), null)
  assert.equal(survey(vm, { ...ride, result: ride.result - 60 }).valid, false)
  assert.equal(survey(vm, { ...ride, result: 0 }).done, true)
})

test('neutral rules leave an old recording untouched', () => {
  const route = delivery(vm, 22)
  const first = snapshot(vm)
  vm.start(22)
  assert.ok(vm.e.houseRules(0, 0))
  for (const [n, mask] of route.actions) for (let i = 0; i < n; i++) vm.e.advance(mask)
  assert.deepEqual(snapshot(vm), first)
  assert.ok(!vm.e.houseRules(1, 0), 'a rolling wheel keeps its rules')
  vm.start(22)
  assert.ok(!vm.e.houseRules(6, 0))
  assert.ok(!vm.e.houseRules(1, 256))
})

for (const rule of [1, 2, 3, 4, 5])
  test('a careful line finishes all 50 courses under ' + rules[rule].name.toLowerCase(), () => {
    const base = machine(program)
    const ruled = {
      ...base,
      start(id) {
        base.start(id)
        base.e.houseRules(rule, 0)
      },
    }
    for (let id = 1; id <= 50; id++) {
      let run = delivery(ruled, id)
      // The first line suits the ordinary road. Try others where rules bite.
      for (const lead of [0.33, 0.36, 0.42, 0.5])
        for (const period of [10, 14, 18])
          for (const dodge of [0.24, 0.66]) {
            if (run.won) break
            const line = scout(ruled, id, { lead, period, dodge })
            run = playPlan(ruled, id, { ...line, followFlags: id > 40 })
          }
      assert.ok(run.won, 'course ' + id)
    }
  })

test('style never feeds back into the ride', () => {
  // The score can differ only because of a fall. Position cannot.
  const run = delivery(vm, 31)
  const end = snapshot(vm)
  const again = machine(program)
  again.start(31)
  let top = 0
  for (const [n, mask] of run.actions)
    for (let i = 0; i < n; i++) {
      again.e.advance(mask)
      assert.ok(again.s.flow >= 1 && again.s.flow <= 8)
      assert.ok(again.s.thread >= 0 && again.s.thread <= 1.0001)
      top = Math.max(top, again.s.flow)
    }
  assert.deepEqual(snapshot(again), end)
  assert.equal(again.s.flowBest, top)
  assert.equal(
    again.a.flairCount.slice(1).reduce((a, b) => a + b),
    again.s.flairSerial,
  )
  assert.ok(rankOf(again, again.s.flair) >= 1)
  assert.deepEqual(
    [1, 2, 3, 4].map(i => again.e.flairLine(i)).toSorted((a, b) => a - b),
    [1, 2, 3, 4].map(i => again.e.flairLine(i)),
  )
})

test('a night is the same for everyone and never repeats a course', () => {
  const seen = Array(6).fill(0)
  for (let seed = 0; seed < 400; seed++)
    for (const heat of [0, 3]) {
      const night = plan(seed, heat)
      assert.deepEqual(plan(seed, heat), night)
      assert.equal(night.length, stops)
      assert.equal(new Set(night.map(p => p.level)).size, stops)
      for (const [i, p] of night.entries()) {
        assert.ok(p.level >= 1 && p.level <= 50)
        seen[p.rule]++
        if (i && p.rule) assert.notEqual(p.rule, night[i - 1].rule)
      }
    }
  assert.ok(seen.every(n => n > 300))
})

test('hearts, treats and coins of a shift add up', () => {
  const store = shelf()
  const book = shiftBook(store)
  const run = book.begin(20817)
  assert.equal(run.hearts, 3)
  assert.equal(book.fall(), true)
  let coins = 0
  for (let i = 0; i < stops; i++) {
    const got = book.deliver({ flair: 1000, coins: 10, seconds: 30, par: 34 })
    assert.deepEqual(got, { gain: 1100, time: 100 })
    coins += 16 + 2 * i
    if (i === stops - 1) break
    const choice = book.choices()
    assert.equal(new Set(choice.map(p => p.id)).size, 3)
    assert.equal(book.take('nothing'), false)
    const hearts = run.hearts
    assert.ok(book.take(choice[0].id))
    if (choice[0].id === 'heart') assert.equal(run.hearts, hearts + 1)
    if (choice[0].id === 'purse') coins += 30
  }
  assert.ok(run.won && run.over && run.record)
  assert.equal(run.score, 7700)
  assert.equal(run.coins, coins + 60)
  assert.deepEqual(book.choices(), [])
  assert.equal(book.deliver({ flair: 9e9, coins: 0, seconds: 1, par: 1 }), null)
  book.leave()
  const again = shiftBook(store)
  assert.equal(again.best.score, 7700)
  assert.equal(again.best.heat, 1)
  assert.equal(again.begin(1, 3).heat, 1, 'heat opens one step at a time')
  again.fall()
  again.fall()
  assert.equal(again.fall(), false)
  assert.equal(again.run.won, false)
})

test('a treat already in the pocket is not offered twice', () => {
  const all = perks.reduce((n, p) => n + (typeof p.id === 'number' ? p.id : 0), 0)
  for (let seed = 0; seed < 200; seed++) {
    for (const p of offers(seed, 2, 0b1011, 3))
      assert.ok(p.id !== 'heart' && !(typeof p.id === 'number' && p.id & 0b1011))
    assert.deepEqual(
      offers(seed, 5, all, 2)
        .map(p => p.id)
        .toSorted(),
      ['heart', 'purse'],
    )
  }
})

test('errands pay once and forgive a single missed day each week', () => {
  let day = 20800
  const store = shelf()
  const book = errandBook(store, { day: () => day })
  const everything = {
    coins: 1e5,
    won: 1e3,
    count: Array(11).fill(1e3),
    crumbs: 1e3,
    flow: 8,
    flair: 1e6,
    clean: true,
    beat: true,
    stop: 7,
  }
  function complete() {
    const pay = book.today().reduce((n, e) => n + e.pay, 0)
    let got = { coins: 0, chest: 0 }
    for (let i = 0; i < 3; i++) {
      const next = book.finish(everything)
      got = { coins: got.coins + next.coins, chest: got.chest + next.chest }
    }
    assert.equal(got.coins, pay + got.chest)
    return got.chest
  }
  assert.equal(complete(), chestFor(1))
  assert.equal(book.finish(everything).coins, 0)
  day++
  assert.equal(complete(), chestFor(2))
  day += 2
  assert.equal(book.streak, 2, 'one rest day')
  assert.equal(complete(), chestFor(3))
  day += 2
  assert.equal(book.streak, 0, 'a second rest day in one week ends the streak')
  assert.equal(complete(), chestFor(1))
  assert.equal(book.longest, 3)
  assert.equal(errandBook(store, { day: () => day }).streak, 1)
})

test('locked players never receive a night errand', () => {
  for (let day = 0; day < 3000; day++) {
    const list = draw(day, false)
    assert.equal(new Set(list.map(e => e.id)).size, 3)
    assert.ok(list.every(e => e.id !== 'night' && e.goal > 0))
  }
})

test('a broken save opens an empty album and keeps the game playable', () => {
  for (const text of [
    '{',
    'null',
    '[]',
    '{"rows":[{"flair":-4,"rank":9,"tape":5}],"cards":["x"]}',
  ]) {
    const store = shelf({ 'moonwheel.style.v1': text })
    const book = ledger(store)
    assert.equal(book.cards, 0)
    assert.equal(book.rows.length, 50)
    assert.deepEqual(book.rows[0], { flair: 0, rank: 0, tape: '' })
  }
  assert.equal(new Set(postcards.map(c => c.id)).size, postcards.length)
  const store = shelf()
  const book = ledger(store)
  const { record, fresh } = book.ride({
    level: 3,
    won: true,
    flair: 900,
    rank: 2,
    count: [0, 3, 1, 0, 0, 0, 0, 3, 0, 0, 0],
    flow: 4,
    beat: true,
    guest: false,
  })
  assert.ok(record)
  assert.deepEqual(
    fresh.map(c => c.id),
    ['first', 'flow4', 'rival'],
  )
  const loaded = ledger(store)
  assert.equal(loaded.rows[2].flair, 900)
  assert.ok(loaded.has('rival') && !loaded.has('guest'))
})

test('the band adds voices with energy and repeats a song exactly', () => {
  const song = { root: 60, bpm: 112, chords: [0, 5, 3, 4], scale: 'day' }
  const count = energy => {
    let n = 0
    for (let step = 0; step < 256; step++) {
      const notes = arrange(song, step, energy, 9)
      assert.deepEqual(arrange(song, step, energy, 9), notes)
      for (const { note, level } of notes) {
        assert.ok(level > 0 && level <= 0.5)
        if (note !== undefined) assert.ok(note > 24 && note < 100)
      }
      n += notes.length
    }
    return n
  }
  const steps = [0, 0.2, 0.5, 0.9].map(count)
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] > steps[i - 1] * 1.2)
})
