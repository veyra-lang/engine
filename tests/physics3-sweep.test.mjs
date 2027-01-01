import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld3 } from '@veyra-lang/engine/physics3'
import { createCompoundWorld } from '@veyra-lang/engine/compound'
import { study } from '../research/scale/collision-cases.mjs'

const near = (x, y, eps = 0.0003) => assert.ok(Math.abs(x - y) <= eps, x + ' differs from ' + y)
const zero = [0, 0, 0]
const piece = id => (id === 'box' ? { size: [0.2, 0.4, 0.3] } : { radius: 0.1, height: 0.8 })
const wall = { size: [0.05, 4, 4], mass: 0, position: [5, 0, 0] }

test('all 2880 straight cases, 8000 oriented impacts and 8000 disjoint oblique paths', () => {
  const result = study()
  for (const s of result.straight) {
    assert.equal(s.count, 1440)
    assert.equal(s.crossed + s.missed, 0, s.shape)
  }
  for (const s of result.oriented) {
    assert.equal(s.count, 4000)
    assert.deepEqual(s.failures, { hit: 0, early: 0, passed: 0, nan: 0, ghost: 0, late: 0 })
    assert.ok(s.peakEnergyRatio <= 1.00001)
  }
  for (const s of result.paths) {
    assert.ok(s.first >= 1 && s.first <= 6)
    near(s.peak, 4.875, 0.001)
  }
})
test('a swept sensor records the crossing once in either insertion order, keeps momentum and rearms after separation', () => {
  for (const shape of ['box', 'capsule'])
    for (const swap of [true, false]) {
      const w = createWorld3({ gravity: zero })
      const block = () => w.box({ ...wall, sensor: true })
      const shot = () => w[shape]({ ...piece(shape), velocity: [750, 0, 0] })
      const a = swap ? block() : shot(),
        b = swap ? shot() : block()
      const body = swap ? b : a
      w.step()
      assert.ok(w.touching(a, b))
      assert.equal(w.events().length, 1)
      near(w.events()[0].point[0], 4.975)
      near(w.position(body)[0], 12.5)
      near(w.velocity(body)[0], 750)
      w.step()
      assert.equal(w.touching(a, b), false)
      assert.equal(w.events().length, 0)
      w.setVelocity(body, [-1500, 0, 0])
      w.step()
      assert.equal(w.events().length, 1)
      near(w.events()[0].point[0], 5.025)
    }
})
test('fast contacts honor filtering, only impact a reachable shape and preserve the replay snapshot', () => {
  for (const shape of ['box', 'capsule']) {
    const w = createWorld3({ gravity: zero })
    const far = w.box({ ...wall, position: [9, 0, 0] })
    const front = w.box(wall)
    const ignored = w.box({ ...wall, position: [2, 0, 0], layer: 2, accepts: 2 })
    const body = w[shape]({ ...piece(shape), velocity: [800, 0, 0], layer: 1, accepts: 1 })
    const before = w.snapshot()
    w.step()
    assert.ok(w.touching(front, body))
    assert.ok(!w.touching(far, body) && !w.touching(ignored, body))
    near(w.position(body)[0], 4.875)
    const first = w.events()
    assert.equal(first.length, 1)
    assert.ok(first[0].speed > 790)
    const hash = w.hash
    w.restore(before)
    w.step()
    assert.equal(w.hash, hash)
    assert.deepEqual(w.events(), first)
  }
})
test('dynamic pairs conserve linear momentum while a tilted hit can transfer spin', () => {
  for (const shape of ['box', 'capsule']) {
    const w = createWorld3({ gravity: zero, substeps: 4 })
    const a = w[shape]({
      ...piece(shape),
      velocity: [700, 0, 0],
      mass: 2,
      rotation: [0, 0, Math.sin(0.25), Math.cos(0.25)],
    })
    const b = w.box({ ...wall, mass: 4, velocity: [-150, 0, 0] })
    const before = w.energy
    w.step()
    assert.ok(w.touching(a, b))
    assert.ok(w.position(a)[0] < w.position(b)[0])
    const va = w.velocity(a),
      vb = w.velocity(b)
    for (let k = 0; k < 3; k++) near(va[k] * 2 + vb[k] * 4, k ? 0 : 800, 0.004)
    assert.ok(w.energy <= before * 1.001)
    assert.ok(Math.abs(w.body(a).spin[2]) > 0.01)
  }
})
test('the crossing is associated with the compound owner and part, including a gap in a fast moving frame', () => {
  const w = createCompoundWorld({ gravity: zero })
  const gate = w.compound({
    position: [5, 0, 0],
    mass: 0,
    parts: [-1, 1].map(y => ({ shape: 'box', offset: [0, y, 0], size: [0.05, 0.75, 2] })),
  })
  const hit = w.capsule({ position: [0, 1, 0], height: 0.55, radius: 0.1, velocity: [800, 0, 0] })
  const gap = w.box({ position: [0, 0, 0], size: [0.2, 0.24, 0.2], velocity: [800, 0, 0] })
  w.step()
  const e = w.events().find(e => e.a === gate || e.b === gate)
  assert.ok(e && w.touching(hit, gate))
  assert.equal(e.a === gate ? e.partA : e.partB, 1)
  assert.ok(w.position(hit)[0] < 5)
  assert.equal(w.touching(gap, gate), false)
  assert.ok(w.position(gap)[0] > 12)
})
