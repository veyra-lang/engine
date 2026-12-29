import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileWheel } from '../web/wheel/compile.mjs'
import { machine, hz, controls as K } from '../web/wheel/runtime.mjs'
import { perform, rehearsals, tape } from '../tools/wheel-routes.mjs'

const code = compileWheel()
const routes = rehearsals(machine(code))
const close = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) < tol, 'Expected ' + b + ', saw ' + a)
const spin = (vm, ticks, mask) => {
  for (let k = 0; k < ticks; k++) vm.e.advance(mask)
}
const course = n => {
  const vm = machine(code)
  vm.start(n)
  return vm
}

test('the compiled course, last jump, brake and recovery proofs pass on both optimization settings', () => {
  for (const optimize of [false, true]) {
    const vm = machine(compileWheel({ tests: true, optimize }))
    for (const name of ['tableProof', 'bakeryProof', 'brakeProof', 'recoveryProof']) {
      assert.equal(vm.e[name](), 0, name)
    }
  }
  assert.equal(machine(code).e.bakeryProof, undefined)
})
test('all four ordinary routes and both shortcuts win every stamp on replay', () => {
  assert.equal(routes.length, 6)
  const vm = machine(code)
  assert.equal(hz, 120)
  for (const route of routes) {
    for (const [ticks, buttons] of route.actions) {
      assert.ok(ticks > 0 && Number.isInteger(ticks))
      assert.ok(buttons > 0 && buttons < 128)
      assert.ok(!(buttons & K.retry))
    }
    const replay = perform(vm, JSON.parse(JSON.stringify(route)))
    assert.equal(replay.ticks, route.ticks)
    assert.equal(replay.won, true)
    assert.equal(replay.awards, 7)
    assert.equal(replay.crumbs, 3)
    assert.equal(replay.bumps + replay.falls, 0)
    assert.equal(replay.flags, vm.s.markers - 1)
    assert.equal(replay.shortcut, route.short)
    assert.ok(route.maxLean < 1.09)
    assert.ok(route.maxVertical < 0.075)
    assert.ok(route.maxGap >= 75)
    assert.ok(route.minMargin > 0)
    if (route.short) assert.ok(route.ticks < routes[route.id - 1].ticks)
  }
})
test('ordinary analogue and digital inputs are deterministic across frame batching', () => {
  const direct = machine(code),
    other = machine(code)
  for (const route of routes) {
    perform(direct, route)
    other.start(route.id)
    for (const [count, buttons] of route.actions) {
      for (let i = 0; i < count; i++) {
        other.e.drive(
          buttons & K.forward ? 1 : 0,
          Number(!!(buttons & K.right)) - Number(!!(buttons & K.left)),
          Number(!!(buttons & K.leanRight)) - Number(!!(buttons & K.leanLeft)),
          !!(buttons & K.brake),
          !!(buttons & K.jump),
        )
      }
    }
    for (const name of [
      'cx',
      'cs',
      'cy',
      'rolling',
      'clock',
      'found',
      'flags',
      'result',
      'lean',
      'checkpoint',
      'bumps',
      'falls',
      'speedRecord',
    ]) {
      assert.equal(other.s[name], direct.s[name], name)
    }
  }
})
test('the axle maintains the contact height and angular displacement through real seams', () => {
  const vm = machine(code)
  for (const route of routes) {
    let checks = 0,
      lastAir = 0,
      landed = 0
    perform(vm, route, ({ s, e, a }) => {
      if (!s.grounded) {
        lastAir++
        return
      }
      if (lastAir > 18) landed++
      lastAir = 0
      assert.ok(s.support >= 0)
      assert.ok(
        s.contactS >= a.deck.a[s.support] - 1e-4 && s.contactS <= a.deck.b[s.support] + 1e-4,
      )
      close(s.cy, s.contactY, 0.0003)
      const deckY = e.heightAt(s.support, s.contactX, s.contactS)
      assert.ok(s.cy <= deckY + e.reach(s.lean) + 0.0001)
      assert.ok(s.cy > deckY + 0.13)
      assert.ok(Math.abs(s.spin) < 36)
      checks++
    })
    assert.ok(checks > 1730)
    assert.equal(landed, route.jumps)
  }
  const start = course(1)
  let road = 0
  for (let k = 0; k < 192; k++) {
    const { e, s } = start
    const before = s.cs
    e.advance(K.forward)
    const gradient = e.grade(s.support, s.cs)
    road += (s.cs - before) * Math.hypot(1, gradient)
  }
  close(start.s.rolling * start.s.wheelRadius, start.s.travel, 0.002)
  close(start.s.travel, road, 0.002)
  assert.ok(start.s.travel > start.s.cs + 0.1, 'Rolling up the hill costs distance')
  assert.equal(start.e.startClassic(1), 1)
  spin(start, 192, K.forward)
  close(start.s.travel, start.s.cs, 0.002)
})
test('a late manual leap reaches Cloud Crossing, coasting under its lip does not', () => {
  const vm = machine(code)
  const missed = tape(vm, 4, { jump: [] })
  assert.equal(missed.clean, false)
  assert.equal(missed.faults[0][3], 5)
  const received = []
  perform(vm, routes[3], ({ e, s }) => {
    if (s.cs >= 28 && s.cs <= 35.5) received.push(e.takeoff())
  })
  assert.ok(received.includes(1))
  assert.ok(received.includes(2))
  assert.equal(vm.s.launched, 3)
  assert.equal(vm.s.falls, 0)
})
test('charging has no automatic takeoff and a single release gives one jump', () => {
  const { e, s } = course(1)
  for (let tick = 0; tick < 240; tick++) {
    e.advance(K.jump)
    assert.equal(s.launched, 0)
    assert.ok(s.grounded)
    close(s.charge, Math.min(1, (tick + 1) / 72))
  }
  assert.ok(s.anticipation > 0.99 && s.crouch > 0.99)
  e.advance(0)
  assert.equal(s.launched, 1)
  assert.equal(s.grounded, false)
  assert.equal(s.charge, 0)
  close(s.releasedPower, 1)
  for (let i = 0; i < 215; i++) e.advance(0)
  assert.ok(s.grounded)
  assert.equal(s.rebounds, 1)
  e.advance(K.jump)
  e.advance(0)
  assert.equal(s.launched, 2)
  assert.ok(s.releasedPower < 0.02)
})

test('an aborted held jump never fires on resume', () => {
  const vm = course(1)
  spin(vm, 96, K.jump)
  vm.e.cancelJump()
  spin(vm, 96, 0)
  assert.equal(vm.s.launched, 0)
  assert.equal(vm.s.charge, 0)
  assert.ok(vm.s.grounded)
})

test('a tipped wheel stays on the deck and can right itself without a reset', () => {
  for (const id of [1, 4])
    for (const dir of [-1, 1])
      for (const action of ['counter', 'jump', 'rest']) {
        const vm = course(id)
        const { s } = vm
        const bad = dir === -1 ? K.leanLeft : K.leanRight
        const good = dir === 1 ? K.leanLeft : K.leanRight
        spin(vm, 245, K.forward | bad)
        assert.equal(s.phase, 0)
        assert.equal(s.side, dir)
        assert.ok(s.onFace && s.grounded)
        assert.equal(s.tips, 1)
        assert.ok(Math.abs(s.lean) > 1.55)
        assert.ok(Math.abs(s.lean + s.pawTurn) < 0.01)
        assert.equal(vm.e.recovery(), -dir)
        const from = s.cs,
          stamp = s.clock
        const key = action === 'counter' ? good : action === 'jump' ? K.jump : 0
        spin(vm, 25, key)
        spin(vm, 135, 0)
        assert.equal(s.side, 0)
        assert.equal(s.launched, 0)
        assert.ok(Math.abs(s.lean) < 0.15)
        assert.equal(s.clock, stamp + 160)
        assert.ok(Math.abs(s.cs - from) < 0.15)
        assert.ok(s.clean)
        assert.equal(s.penalty + s.falls + s.bumps, 0)
        spin(vm, 72, K.forward)
        assert.ok(s.cs > from + 0.9)
      }
})

test('the opening route teaches a pad, then needs a timed jump', () => {
  const vm = course(1)
  spin(vm, 4500, K.forward)
  assert.ok(vm.s.falls >= 1)
  assert.equal(vm.s.result, 0)
  assert.ok(vm.s.checkpoint > 0)
  for (let i = 0; i < 2500 && vm.s.phase !== 2; i++)
    vm.e.advance(K.forward | (vm.e.takeoff() === 1 ? K.jump : 0))
  assert.equal(vm.s.phase, 2)
  assert.equal(vm.e.awards() & 4, 0)
})

test('the wheel rotates in midair at rest and the camera preserves the jump arc', () => {
  for (const speed of [0, K.forward]) {
    const vm = course(1)
    spin(vm, 206, speed)
    const { s, e } = vm
    const spinStart = s.rolling
    assert.ok(2 * s.wheelRadius > 1.45 && s.halfWidth > 0.29)
    let base,
      cam,
      top = 0,
      bank = 0
    for (let i = 0; i < 168; i++) {
      // Measure from the release. The camera climbs with the hill
      // while the player is still charging on the ground.
      if (i === 32) {
        base = s.cy
        cam = s.cameraY
      }
      e.advance(speed | (i < 32 ? K.jump : 0))
      if (i >= 32 && s.cy > base + top) {
        top = s.cy - base
        assert.ok(s.cameraY - cam < top * 0.18 + 0.001)
      }
      bank = Math.max(bank, Math.abs(s.lean))
      if (i === 73) {
        assert.ok(s.crouch > 0.93)
        assert.ok(s.rolling - spinStart > 0.49)
        assert.ok(!s.grounded)
        for (const x of vm.a.limb.handX)
          assert.ok(Math.abs(Math.abs(x) * s.actorScale - s.halfWidth) < 0.04)
      }
    }
    assert.ok(top > 1.06 && top < 1.19)
    assert.ok(bank > 0.16)
    assert.equal(s.rebounds, 1)
    assert.equal(s.falls, 0)
    assert.ok(s.grounded && Math.abs(s.lean) < 0.15)
    assert.ok(s.landingFlex === 0)
  }
})

test('charging continuously increases the measured height and travel, then caps', () => {
  for (const forward of [0, K.forward]) {
    const vm = course(1)
    const { e, s } = vm
    let previous = null
    for (const n of [1, 2, 6, 12, 24, 36, 48, 60, 71, 72, 100, 150, 360]) {
      vm.start(1)
      // All trials take off at the same point on the same road. Keep
      // earlier charging still for long holds, then take 108 rolling steps.
      if (n > 108) spin(vm, n - 108, K.jump)
      spin(vm, Math.max(0, 108 - n), forward)
      spin(vm, Math.min(n, 108), forward | K.jump)
      assert.ok(s.grounded)
      assert.equal(s.launched, 0)
      const take = s.cy,
        start = s.cs
      let peak = 0,
        ticks = 0
      do {
        e.advance(forward)
        peak = Math.max(peak, s.cy - take)
        ticks++
      } while (!s.grounded && ticks < 200)
      const distance = s.cs - start
      assert.equal(s.launched, 1)
      assert.equal(s.rebounds, 1)
      assert.ok(peak > 0.45 && peak < 2.26)
      if (n === 1) assert.ok(peak < 0.51)
      if (n >= 72) assert.ok(peak > 2.2)
      if (previous && n <= 72) {
        assert.ok(peak > previous.peak)
        assert.ok(ticks >= previous.ticks)
        if (forward) assert.ok(distance >= previous.distance - 0.001)
      }
      if (n > 72) {
        close(peak, previous.peak)
        assert.equal(ticks, previous.ticks)
      }
      previous = { peak, distance, ticks }
    }
  }
})

test('the flag restart keeps collected crumbs and adds one second exactly once', () => {
  const vm = course(1)
  spin(vm, 906, K.forward)
  const { e, s, a } = vm
  const clock = s.clock,
    mark = s.checkpoint,
    bits = s.found
  assert.equal(mark, 1)
  e.advance(K.retry)
  close(s.cs, a.mark.s[mark])
  assert.equal(s.clock, clock)
  assert.equal(s.found, bits)
  assert.equal(s.falls, 1)
  assert.equal(s.penalty, hz)
  assert.equal(s.clean, false)
  spin(vm, 16, K.retry)
  assert.equal(s.falls, 1)
  for (let i = 0; i < 2500 && s.phase !== 2; i++)
    e.advance(K.forward | (e.takeoff() === 1 ? K.jump : 0))
  assert.equal(s.phase, 2)
  assert.equal(s.result, s.clock + s.penalty)
  assert.equal(e.awards() & 4, 0)
  const result = s.result
  spin(vm, 300, K.forward | K.jump | K.retry)
  assert.equal(s.phase, 2)
  assert.equal(s.result, result)
})
test('the rolling pin imparts a bounded impulse and a cooldown prevents repeated hits', () => {
  const vm = course(3)
  for (let i = 0; i < 390 && !vm.s.bumps; i++) vm.e.advance(K.forward)
  assert.ok(vm.s.cs > 15 && vm.s.cs < 17)
  assert.equal(vm.s.bumps, 1)
  assert.equal(vm.s.clean, false)
  assert.ok(vm.s.stun > 0)
  assert.ok(Math.abs(vm.s.slip) > 1)
  spin(vm, 85, K.forward)
  assert.equal(vm.s.bumps, 1)
  assert.equal(vm.s.stun, 0)
})
test('the moving turner carries a stopped player sideways and preserves support', () => {
  const vm = course(2),
    { s, e, a } = vm
  // Follow the bend of the spoon before parking on the turner.
  toTurner: for (const [ticks, buttons] of routes[1].actions) {
    for (let i = 0; i < ticks; i++) {
      e.advance(buttons)
      if (s.cs >= 49.2) break toTurner
    }
  }
  spin(vm, 78, K.brake)
  assert.equal(s.grounded, true)
  assert.equal(a.deck.kind[s.support], 4)
  const point = s.cx,
    origin = a.deck.x[s.support]
  spin(vm, 62, K.brake)
  const carried = a.deck.x[s.support] - origin
  assert.ok(Math.abs(carried) > 0.09)
  close(s.cx - point, carried, 0.081)
  assert.ok(s.grounded)
})
test('rejects invalid IDs, malformed controls and tapes without mutating a live pose', () => {
  const vm = course(1),
    { e, s } = vm
  for (const id of [0, 51, 1.3, NaN]) assert.throws(() => vm.start(id), RangeError)
  for (const inputs of [
    [2, 0, 0, 0],
    [1, 1.5, 0, 0],
    [1, 0, 2, 0],
    [1, 0, 0, -1],
    [NaN, 0, 0, 0],
  ])
    e.drive(...inputs, 0)
  assert.equal(s.clock, 0)
  assert.equal(s.lap, 0)
  assert.throws(() => perform(vm, { id: 2, actions: [[10, 999]] }), RangeError)
  assert.throws(() => perform(vm, { id: 2, actions: [[6001, 0]] }), RangeError)
})
