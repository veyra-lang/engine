import { Pad } from '../packages/engine/gamepad/index.mjs'
import { driveWheel } from '../web/wheel/input.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileWheel } from '../web/wheel/compile.mjs'
import { machine, controls as key } from '../web/wheel/runtime.mjs'
import { perform, tour } from '../tools/wheel-routes.mjs'
import { scenicLight } from '../web/wheel/scenic-light.mjs'
import { locations, trips } from '../web/wheel/places.mjs'

const code = compileWheel()
const vm = machine(code)
const routes = tour(vm)
const first = n => routes.find(path => path.id === n && !path.short)
const { a, e, s } = vm
const flags = [10, 11, 12, 13]
const hold = (ticks, mask) => {
  for (let k = 0; k < ticks; k++) e.advance(mask)
}

test('the first hill changes speed on every line and its seams preserve both tangents', () => {
  assert.equal(trips.length + 4, 50)
  assert.equal(locations.length, 10)
  const d = a.deck
  for (const route of routes) {
    vm.start(route.id)
    const heights = new Set()
    const gifts = new Set()
    for (let i = 0; i < s.gates; i++) {
      const kind = a.gate.kind[i]
      if (kind < 10) continue
      assert.ok(flags.includes(kind))
      gifts.add(kind)
      assert.equal(a.gate.taken[i], 0)
      const block = a.gate.block[i]
      assert.ok(e.marginAt(block, e.gateX(i), a.gate.s[i]) > 0.3)
    }
    assert.ok(gifts.size >= 2, 'Choice of powers on ' + route.id)
    for (let i = 0; i < s.pieces; i++) {
      if (!d.rise[i]) continue
      heights.add(d.hc[i])
      const points = [d.h0[i], (d.h0[i] + d.hc[i]) / 2, d.hc[i], (d.hc[i] + d.h1[i]) / 2, d.h1[i]]
      for (const at of points) {
        const h = 0.002
        if (at < d.a[i] + h || at > d.b[i] - h) continue
        const x = e.lane(i, at)
        const y = e.heightAt(i, x, at)
        const up = (y - e.heightAt(i, x, at - h)) / h
        const down = (e.heightAt(i, x, at + h) - y) / h
        const q = e.grade(i, at)
        assert.ok(
          Math.max(Math.abs(up - q), Math.abs(down - q)) < 0.008,
          'Grade mismatch on ' + route.id + ' at ' + at,
        )
      }
    }
    assert.ok(heights.size >= 2, 'Another hill after the first on ' + route.id)
    let up = -1,
      down = -1,
      rise = 0
    outer: for (const [ticks, buttons] of route.actions)
      for (let k = 0; k < ticks; k++) {
        e.advance(buttons)
        if (s.cs > 20) break outer
        if (!s.grounded) continue
        rise = Math.max(rise, s.cy - s.wheelRadius)
        const slope = e.grade(s.support, s.cs)
        if (slope > 0.16 && s.cs > 2) up = Math.max(up, s.vs)
        if (slope < -0.16) down = Math.max(down, s.vs)
      }
    assert.ok(up > 0 && down > up + 0.4 && rise > 1.1, 'Rolling start ' + route.id)
  }
})

test('the last ten races use every visible hold and release cue, including a full charge', () => {
  let total = 0
  let full = 0
  const skies = new Set()
  for (const route of routes.filter(path => path.id > 40)) {
    const light = scenicLight((route.id - 1) % 10, route.id)
    assert.equal(light.phase, 4)
    for (const k of ['sky', 'mist', 'horizon']) assert.ok(Number.isInteger(light[k]))
    skies.add(light.sky)
    let charging = 0
    vm.start(route.id)
    for (const [ticks, keys] of route.actions) {
      for (let k = 0; k < ticks; k++) {
        const cue = e.takeoff()
        assert.equal(!!(keys & key.jump), cue === 1)
        if (charging && !(keys & key.jump)) {
          assert.equal(cue, 2)
          if (charging >= 72) full++
          total++
        }
        charging = keys & key.jump ? charging + 1 : 0
        e.advance(keys)
      }
    }
    assert.equal(e.awards(), 7)
  }
  assert.equal(skies.size, 10)
  assert.ok(total >= 32 && full >= 6)
})

test('a short press misses long gaps and riding straight across the floats sinks them', () => {
  for (const n of [42, 45, 46, 47, 48, 50]) {
    const row = first(n)
    const slow = n === 48 || n === 50
    vm.start(n)
    let held = 0,
      sawLimit = false
    outer: for (const [ticks, buttons] of row.actions) {
      for (let i = 0; i < ticks; i++) {
        let keys = buttons
        if (slow) {
          if (s.nextSlow < 8 && s.speedLimit > 0) sawLimit = true
          if (keys & key.brake) keys = (keys & ~key.brake) | key.forward
        } else {
          held = keys & key.jump ? held + 1 : 0
          if (held > 15) keys &= ~key.jump
        }
        e.advance(keys)
        if (s.phase === 1) break outer
      }
    }
    assert.equal(s.phase, 1)
    assert.equal(s.fallReason, slow ? 5 : 1)
    if (slow) assert.ok(sawLimit)
    assert.equal(e.awards(), 0)
    e.retry()
    assert.ok(s.grounded && s.phase === 0)
    const pontoon = a.deck.effect.indexOf(6)
    if (slow) assert.equal(a.deck.elapsed[pontoon], 0)
    assert.equal(perform(vm, row).awards, 7)
  }
})

test('a bridge rises around the hinge and every powered jump spends exactly one feather', () => {
  vm.start(45)
  const d = a.deck,
    j = d.effect.indexOf(5)
  assert.ok(j >= 0)
  const start = () => e.heightAt(j, d.x0[j], d.a[j])
  const tip = () => e.heightAt(j, d.x1[j], d.b[j])
  const before = [start(), tip()]
  hold(120, 0)
  assert.equal(start(), before[0])
  assert.equal(e.grade(j, d.a[j]), 0)
  assert.ok(tip() > before[1] + 0.72)
  let budget = 0,
    redeemed = 0
  const seen = new Set()
  const ride = first(1)
  let signal = 0
  perform(vm, ride, () => {
    if (s.sequence !== signal && s.signal === 10) {
      const kind = a.gate.kind[s.marker]
      assert.ok(!seen.has(kind) && a.gate.taken[s.marker])
      seen.add(kind)
      assert.ok(e.powerLeft(kind) > 0)
      assert.equal(s.lastPower, kind)
      if (kind === 11) budget++
    }
    if (s.boostedJumps > redeemed) {
      assert.equal(e.powerLeft(11), 0)
      assert.equal(s.boostedJumps, redeemed + 1)
      assert.equal(s.signal, 2)
      redeemed++
    }
    signal = s.sequence
  })
  assert.equal(redeemed, budget)
  assert.equal(redeemed, 1)
  assert.deepEqual([...seen].sort(), flags)
  assert.equal(e.powerLeft(9) + e.powerLeft(14), 0)
})

test('the shell takes one hit and a retry restores only charms ahead of the checkpoint', () => {
  vm.start(7)
  hold(70, key.forward)
  hold(37, key.forward | key.left)
  for (let i = 0; i < 360 && !s.deflections; i++) e.advance(key.forward)
  assert.equal(s.deflections, 1)
  assert.ok(s.clean && s.shieldFlash > 0 && s.bumps === 0)
  assert.equal(e.powerLeft(12), 0)
  vm.start(1)
  for (let i = 0; i < 1160 && s.powerCount < 2; i++) e.advance(key.forward)
  assert.equal(s.checkpoint, 1)
  assert.ok(e.powerLeft(12) > 0)
  const before = s.pocket
  e.retry()
  assert.ok(flags.every(k => !e.powerLeft(k)))
  assert.equal(s.pocket, before)
  for (let i = 0; i < s.gates; i++)
    if (a.gate.kind[i] >= 10) assert.equal(!!a.gate.taken[i], a.gate.s[i] < s.cs)
  for (let i = 0; i < 205 && !e.powerLeft(12); i++) e.advance(key.forward)
  assert.ok(e.powerLeft(12) > 0)
  assert.equal(s.powerCount, 3)
})

// Sweep the tread in axle coordinates. This reference reads the road
// surface only. It never uses the motor's normal, contact or grade.
function sampleTread(i) {
  const x = s.cx,
    z = s.cs
  const c = Math.cos(s.yaw),
    q = Math.sin(s.yaw)
  const up = Math.cos(s.lean),
    r = Math.sin(s.lean)
  const radius = s.wheelRadius
  const flat = (s.halfWidth * 0.224) / 0.286
  const face = (radius * 0.62) / 0.682
  let best = -Infinity,
    axis = 0,
    angle = 0
  function sample(w, t) {
    const rel = Math.max(0, Math.abs(w) - flat) / (s.halfWidth - flat)
    const ring = face + (radius - face) * Math.sqrt(Math.max(0, 1 - rel * rel))
    const f = ring * Math.cos(t),
      v = ring * Math.sin(t)
    const across = x + w * up * c + v * q - f * r * c
    const along = z - w * up * q + v * c + f * r * q
    const y = e.heightAt(i, across, along) + f * up + w * r
    if (y > best) {
      best = y
      axis = w
      angle = t
    }
  }
  for (let j = -16; j <= 16; j++) {
    const u = (Math.max(0, Math.abs(j) - 4) * Math.PI) / 24
    const w = Math.min(1, Math.abs(j) / 4) * flat + Math.sin(u) * (s.halfWidth - flat)
    for (let k = -35; k <= 35; k++) sample(w * Math.sign(j), k * 0.022)
  }
  let edge = 0.044,
    step = 0.022
  for (let j = 0; j < 7; j++) {
    const w = axis,
      b = angle
    for (let l = -4; l <= 4; l++) {
      const side = Math.max(-s.halfWidth, Math.min(s.halfWidth, w + l * edge * 0.25))
      for (let m = -3; m <= 3; m++) sample(side, b + (m * step) / 3)
    }
    edge *= 0.47
    step *= 0.47
  }
  return best
}

test('curved interior contact agrees with an independent tread sweep within 0.1 mm', () => {
  let samples = 0
  for (const route of routes) {
    perform(vm, route, () => {
      const i = s.support,
        d = a.deck
      if (!s.grounded || i < 0 || (!d.rise[i] && d.effect[i] !== 5)) return
      // End caps and side edges are checked in wheel-contact.mjs.
      if (s.cs - d.a[i] < 0.85 || d.b[i] - s.cs < 0.85 || s.edgeGap < 0.68 || s.side) return
      if (s.clock % 41 !== 0) return
      const error = Math.abs(s.cy - sampleTread(i))
      assert.ok(error < 0.0001, route.id + ' / ' + s.clock + ' missed by ' + error + ' m')
      samples++
    })
  }
  assert.ok(samples > 1600)
})

test('all 71 rides have legal input recordings with every attachment, including the gyro', () => {
  const scalar = machine(compileWheel({ optimize: false, simd: false }))
  const vector = machine(compileWheel({ optimize: true, simd: true }))
  const fits = [routes, routes, routes, tour(vm, 3)]
  for (const [gear, group] of fits.entries()) {
    assert.equal(group.length, 71)
    const wins = new Map()
    for (const row of group) {
      const ride = { ...row, gear }
      assert.ok(
        ride.actions.every(
          ([n, k]) => Number.isInteger(n) && n > 0 && Number.isInteger(k) && k > 0 && k < 128,
        ),
      )
      const report = perform(vector, ride)
      assert.deepEqual(perform(scalar, ride), report)
      assert.equal(report.ticks, ride.ticks)
      assert.ok(report.won && report.awards === 7 && report.shortcut === row.short)
      assert.equal(report.bumps + report.falls + vector.s.deflections, 0)
      assert.equal(report.flags, vector.s.markers - 1)
      assert.equal(vector.s.attachment, gear)
      for (const field of [
        'pocket',
        'powerCount',
        'boostedJumps',
        'deflections',
        'glideBest',
        'attracted',
        'cleanLandings',
        'speedRecord',
      ]) {
        assert.equal(vector.s[field], scalar.s[field], field + ' on ' + ride.id)
      }
      if (row.short) assert.ok(report.ticks < wins.get(row.id))
      else wins.set(row.id, report.ticks)
    }
    assert.equal(wins.size, 50)
  }
})

test('invalid starts and malformed equipment leave the live race untouched', () => {
  vm.start(50)
  hold(148, key.forward)
  const before = [s.cs, s.cx, s.level, s.clock, s.signal]
  for (const id of [0, 41, 50, -1]) assert.equal(e.startClassic(id), 0)
  for (const id of [0, 51, -1]) assert.equal(e.start(id), 0)
  for (const gear of [-1, 4, 0.5, NaN])
    assert.throws(() => perform(vm, { id: 5, gear, actions: [] }), RangeError)
  assert.deepEqual([s.cs, s.cx, s.level, s.clock, s.signal], before)
})

// In camera coordinates positive depth points toward the aim point.
// Follow the ear and both sides of the rind through the portrait orbit.
test('the opening portrait keeps both ears and the rind inside a phone screen', () => {
  for (const aspect of [390 / 844, 320 / 568, 375 / 812]) {
    for (const n of [1, 3, 14, 41, 50]) {
      vm.start(n)
      for (let frame = 0; frame <= 102; frame++) {
        e.openingView(aspect, frame / 102)
        const [cx, cy, cz, x, y, z, fov] = a.framing.v
        const dx = x - cx,
          dy = y - cy,
          dz = z - cz
        const depth = Math.hypot(dx, dy, dz)
        const width = Math.hypot(dx, dz)
        const f = Math.tan((fov * Math.PI) / 360) * aspect
        const px = s.cx - cx,
          pz = s.cs - cz
        const side = Math.abs((px * dz - pz * dx) / width)
        const extent = lift => (f * (px * dx + (s.cy + lift - cy) * dy + pz * dz)) / depth
        assert.ok(side + 0.76 < extent(0), 'Wheel cropped on ' + n + ' at ' + frame)
        assert.ok(side + 0.83 < extent(2.42), 'Ear cropped on ' + n + ' at ' + frame)
        e.advance(key.forward)
      }
    }
  }
})

test('the same brake, steering and charge inputs reach every regatta finish by gamepad', () => {
  const pad = { leftX: 0, rightX: 0, leftTrigger: 0, rightTrigger: 0, down: 0, pressed: 0 }
  for (const ride of routes.filter(path => path.id > 40)) {
    vm.start(ride.id)
    for (const [ticks, buttons] of ride.actions) {
      pad.leftX = Number(!!(buttons & key.right)) - Number(!!(buttons & key.left))
      pad.rightX = Number(!!(buttons & key.leanRight)) - Number(!!(buttons & key.leanLeft))
      pad.leftTrigger = buttons & key.brake ? 1 : 0
      pad.rightTrigger = buttons & key.forward ? 1 : 0
      pad.down = buttons & key.jump ? Pad.south : 0
      for (let k = 0; k < ticks; k++) driveWheel(e, 0, 0, pad)
    }
    assert.equal(s.result, ride.ticks)
    assert.equal(e.awards(), 7)
    assert.equal(s.skipPath, ride.short)
  }
})
