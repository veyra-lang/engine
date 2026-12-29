import test from 'node:test'
import assert from 'node:assert/strict'
import { compileWheel } from '../web/wheel/compile.mjs'
import { controls as key, hz, machine } from '../web/wheel/runtime.mjs'
import { records } from '../web/wheel/records.mjs'
import { tools } from '../web/wheel/gear.mjs'
import { tour } from '../tools/wheel-routes.mjs'

const bytes = compileWheel()
function equip(id, code = bytes) {
  const vm = machine(code)
  vm.start(1)
  assert.ok(vm.e.equip(id))
  return vm
}
function hold(vm, n, mask = 0) {
  for (let i = 0; i < n; i++) vm.e.advance(mask)
}

function jump(id, input, brake, code = bytes) {
  const vm = equip(id, code),
    { e, s } = vm
  const rest = s.cy
  hold(vm, input, key.jump)
  assert.equal(s.launched, 0)
  assert.equal(s.charge, Math.fround(Math.min(1, input / 72)))
  let top = 0,
    glide = 0,
    frames = 0
  do {
    e.advance(brake ? key.brake : 0)
    top = Math.max(top, s.cy - rest)
    if (s.gearActive && !s.grounded) {
      assert.ok(s.vy < 0 && id === 1 && brake)
      glide++
    }
    frames++
  } while (!s.grounded && frames < 300)
  assert.ok(s.grounded && s.launched === 1 && s.clean)
  return { top, glide, frames, landed: s.glideBest }
}

test('A launch belongs to the release. Brake opens a parasol on descent without changing the apex.', () => {
  const short = jump(0, 1, false)
  const middle = jump(0, 36, false)
  const full = jump(0, 72, false)
  assert.ok(short.top < middle.top && middle.top < full.top)
  assert.deepEqual(full, jump(0, 125, false))
  assert.deepEqual(full, jump(1, 72, false))
  const flight = jump(1, 72, true)
  assert.ok(flight.frames > full.frames + 15)
  assert.ok(Math.abs(full.top - flight.top) < 1e-4)
  assert.ok(flight.glide >= 30 && flight.glide <= flight.landed && flight.frames < 2 * hz)
  assert.deepEqual(flight, jump(1, 72, true, compileWheel({ optimize: false })))
})

test('Attaching is legal only before the ride. Falls and retries preserve the choice.', () => {
  assert.equal(tools.length, 4)
  const vm = equip(1)
  assert.equal(vm.e.equip(-1), 0)
  assert.equal(vm.e.equip(tools.length), 0)
  hold(vm, 30, key.jump)
  assert.equal(vm.e.equip(3), 0)
  vm.e.cancelJump()
  hold(vm, 20)
  assert.equal(vm.s.launched, 0)
  vm.e.retry()
  assert.equal(vm.s.attachment, 1)
  assert.equal(vm.s.gearActive, false)
  vm.start(3)
  assert.equal(vm.s.attachment, 0)
})

function slide(id, button, tap = false) {
  const vm = equip(id),
    { e, s } = vm
  for (let t = 0; t < 270 && !s.onFace; t++) e.advance(button | key.brake)
  assert.ok(s.onFace && Math.abs(s.lean) > 1.51)
  assert.equal(s.tips, 1)
  assert.equal(s.held, false)
  let ticks = 0,
    sum = 0
  while (s.side && ticks < 240) {
    e.advance(tap && !ticks ? key.jump : 0)
    if (s.gearActive) sum++
    ticks++
  }
  assert.equal(s.phase, 0)
  assert.equal(s.side, 0)
  assert.equal(s.launched, 0)
  assert.equal(s.penalty + s.falls + s.bumps, 0)
  assert.equal(s.checkpoint, 0)
  assert.equal(s.rescues, Number(id === 3))
  assert.equal(sum > 0, id === 3)
  return ticks
}
test('Both faces are playable. A tap during rebound is remembered. The hub helps even earlier.', () => {
  for (const keycode of [key.leanLeft, key.leanRight]) {
    const automatic = slide(0, keycode)
    const pressed = slide(0, keycode, true)
    const gyro = slide(3, keycode)
    assert.ok(gyro < pressed && pressed < automatic && automatic < 180)
  }
})

test('A magnet animates the pickup before retiring it and keeps collected coins on a retry.', () => {
  const vm = equip(2),
    { s, e } = vm
  assert.equal(e.pullCoin(-1), 0)
  assert.equal(e.pullCoin(s.moneyCount), 0)
  let peak = 0
  while (!s.pocket && s.lap < 360) {
    e.advance(key.forward)
    if (!s.pocket) peak = Math.max(peak, e.pullCoin(0))
  }
  assert.ok(peak > 0.8 && peak < 1 && s.pocket === 1)
  assert.equal(s.attracted, 1)
  e.retry()
  assert.equal(e.pullCoin(0), 0)
  assert.equal(s.pocket, 1)
  assert.equal(e.gearStamp(), 0)
  vm.start(1)
  assert.equal(s.attracted + s.pocket, 0)
})

test('A trick is awarded once per course and mechanism, including across simultaneous saved games.', () => {
  const vm = equip(2)
  const track = tour(vm).find(t => t.id === 1 && !t.short)
  const files = new Map([
    ['moonwheel.v2', JSON.stringify({ version: 2, rows: [{ best: 1111 }], gear: 2 })],
  ])
  const storage = () => ({ getItem: k => files.get(k), setItem: (k, v) => files.set(k, v) })
  const open = () => records(storage, { day: () => -1, cost: t => vm.e.itemCost(t) })
  const left = open(),
    right = open()
  assert.deepEqual(left.rows[0].times, [1111, 0, 0, 0])
  for (const book of [left, right]) {
    vm.start(1)
    assert.ok(vm.e.equip(2))
    for (const [n, buttons] of track.actions) hold(vm, n, buttons)
    assert.equal(vm.s.phase, 2)
    assert.equal(vm.e.gearStamp(), 2)
    const standard = vm.e.calculatePay(
      book === left,
      book === left ? 0 : vm.e.awards(),
      false,
      false,
    )
    book.win(vm)
    assert.equal(book.receipt.newTrick, book === left)
    assert.equal(book.receipt.pay, standard + (book === left ? 12 : 0))
    assert.equal(book.win(vm), false)
  }
  const current = open()
  assert.equal(current.rows[0].tricks, 2)
  assert.deepEqual(current.rows[0].times, [1111, 0, vm.s.result, 0])
  assert.equal(current.wallet.coins, left.receipt.pay + right.receipt.pay)
  assert.equal(current.settings.gear, 2)
})
