import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { createWorld3 } from '@veyra-lang/engine/physics3'
import { createVehicleWorld, bindVehicles, vehicleSource } from '@veyra-lang/engine/vehicle'
const chassis = { size: [1.74, 0.5, 3.5], position: [0, 0.75, 0], mass: 1000 }
function setup(friction = 1, hz = 60) {
  const w = createVehicleWorld({ hz })
  const floor = w.plane({ friction })
  const id = w.box(chassis)
  w.attachVehicle(id)
  return { w, id, floor }
}
const near = (a, b, t = 0.001) => assert.ok(Math.abs(a - b) < t, a + ' vs ' + b)
test('a four-spring suspension supports the known chassis mass at 20, 60 and 120 Hz', () => {
  for (const hz of [20, 60, 120]) {
    const { w, id, floor } = setup(1, hz)
    w.step(hz * 5)
    const compression = (1000 * 9.81) / (4 * 26000)
    near(w.position(id)[1], 0.31 + 0.46 - compression)
    for (const q of w.wheels(id)) {
      assert.equal(q.body, floor)
      near(q.travel, 0.46 - compression)
      near(q.load, (1000 * 9.81) / 4, 0.05)
      near(q.longitudinal, 0)
      near(q.point[1], 0)
      assert.deepEqual(q.normal, [0, 1, 0])
    }
    assert.equal(w.stats.overflow, false)
  }
})
test('tyres share lateral and longitudinal traction, conserve momentum and do not push in the air', () => {
  const { w, id } = setup(0.17)
  w.controlVehicle(id, { throttle: 1, steering: 0.75 })
  for (let i = 0; i < 180; i++) {
    w.step()
    for (const q of w.wheels(id))
      assert.ok(Math.hypot(q.lateral, q.longitudinal) <= q.load * 0.17 + 0.003)
  }
  const wheels = w.wheels(id)
  assert.ok(wheels[1].angle > wheels[0].angle && wheels[0].angle > 0)
  assert.equal(wheels[2].angle, 0)
  const air = createVehicleWorld({ gravity: [0, 0, 0] })
  const flying = air.box(chassis)
  air.attachVehicle(flying)
  air.controlVehicle(flying, { throttle: 1, steering: 1 })
  air.step(90)
  assert.deepEqual(air.velocity(flying), [0, 0, 0])
  for (const q of air.wheels(flying)) {
    assert.equal(q.body, null)
    near(q.load, 0)
  }
  const slab = air.box({ size: [5, 0.3, 6], mass: 5000, position: [0, -0.15, 0], friction: 1 })
  air.step()
  assert.ok(air.velocity(flying)[1] > 0)
  for (let j = 0; j < 3; j++)
    near(1000 * air.velocity(flying)[j] + 5000 * air.velocity(slab)[j], 0, 0.003)
})
test('slippery ground lengthens a stop, the tyre does not brake with zero friction', () => {
  for (const friction of [1, 0.5, 0.12, 0]) {
    const { w, id } = setup(friction)
    w.step(150)
    w.setVelocity(id, [0, 0, 10])
    w.controlVehicle(id, { brake: 1 })
    let ticks = 0
    while (ticks < 600 && w.velocity(id)[2] > 0.05) {
      ticks++
      w.step()
    }
    if (!friction) {
      near(w.velocity(id)[2], 10)
      continue
    }
    // Allow for the changing distribution of axle loads on the dry stop.
    const ideal = 100 / (2 * friction * 9.81)
    near(w.position(id)[2], ideal, friction === 1 ? 0.55 : 0.2)
    assert.ok(Math.abs(w.velocity(id)[2]) < 0.05)
    w.step(120)
    near(w.velocity(id)[2], 0, 0.01)
  }
})
test('inclined road tangents and a moving platform supply the velocity at the contact point', () => {
  for (const angle of [0.1, 0.22, 0.35]) {
    const w = createVehicleWorld()
    const c = Math.cos(angle),
      s = Math.sin(angle)
    w.plane({ normal: [0, c, -s], friction: 1 })
    const id = w.box({
      ...chassis,
      position: [0, 0.7 * c, -0.7 * s],
      rotation: [-Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)],
    })
    w.attachVehicle(id)
    w.controlVehicle(id, { throttle: 0.85 })
    w.step(120)
    const [x, y, z] = w.position(id)
    assert.ok(Math.abs(x) < 0.005 && z > 4 && y > 1.5)
    near(y * c - z * s, 0.68, 0.012)
    for (const q of w.wheels(id)) near(q.point[1] * c - q.point[2] * s, 0)
  }
  const w = createVehicleWorld()
  const floor = w.box({
    position: [0, -0.25, 0],
    size: [8, 0.5, 10],
    kinematic: true,
    velocity: [0, 0, 2],
    friction: 0.9,
  })
  const id = w.box(chassis)
  w.attachVehicle(id)
  w.controlVehicle(id, { brake: 1 })
  w.step(100)
  assert.equal(w.wheels(id)[0].body, floor)
  near(w.velocity(id)[2], 2, 0.01)
})
test('vehicle inputs and suspension snapshots work in a smaller compiled ruleset, through resets and slot reuse', () => {
  const vm = load(vehicleSource('', { bodies: 12, pairs: 64, events: 32, joints: 4 }))
  const w = bindVehicles(vm)
  w.reset()
  w.plane({ friction: 0.8, layer: 2 })
  w.box({ mass: 0, position: [0, 0.05, 0], size: [10, 0.1, 10], sensor: true, layer: 2 })
  const id = w.box(chassis)
  w.attachVehicle(id, { layers: 1 })
  w.step()
  assert.equal(w.wheels(id)[0].body, null)
  w.attachVehicle(id, { layers: 2 })
  const state = w.snapshot()
  const go = turn => {
    w.controlVehicle(id, { throttle: 1, steering: turn })
    w.step(120)
    assert.equal(w.wheels(id)[0].body, 1)
    return { x: w.position(id)[0], hash: w.hash }
  }
  const first = go(0.3)
  assert.ok(first.x > 2)
  w.restore(state)
  assert.deepEqual(go(0.3), first)
  w.restore(state)
  near(go(-0.3).x, -first.x, 0.015)
  w.remove(id)
  assert.equal(w.box(chassis), id)
  assert.throws(() => w.wheels(id))
  w.attachVehicle(id)
  assert.equal(w.detachVehicle(id), true)
  assert.equal(w.detachVehicle(id), false)
  w.attachVehicle(id)
  w.reset()
  w.plane({})
  const another = w.box(chassis)
  assert.throws(() => w.wheels(another))
})
test('invalid controls, mounting data and rejected off-centre impulses do not mutate the world', () => {
  const { w, id, floor } = setup()
  const start = w.hash
  for (const bad of [
    { throttle: 2 },
    { brake: NaN },
    { steering: -1.2 },
    { brake: -1 },
    { gear: 1 },
  ]) {
    assert.throws(() => w.controlVehicle(id, bad))
    assert.equal(start, w.hash)
  }
  for (const bad of [
    { radius: 0 },
    { layers: 1.2 },
    { grip: 9 },
    { damper: Infinity },
    { track: -1 },
    { wheelbase: 0 },
  ]) {
    assert.throws(() => w.attachVehicle(id, bad))
    assert.equal(start, w.hash)
  }
  assert.throws(() => w.attachVehicle(floor))
  assert.throws(() => w.attachVehicle(2 ** 32 + id))
  assert.throws(() => bindVehicles(createWorld3().vm))
  assert.equal(w.vm.exports.p3KickAt(id, 1, 2, 3, 0, NaN, 0), 0)
  assert.equal(start, w.hash)
})
