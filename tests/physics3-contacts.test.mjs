import assert from 'node:assert/strict'
import test from 'node:test'
import { createWorld3 } from '@veyra-lang/engine/physics3'

test('leaving a sensor inside its broad-phase box ends the touch and permits a new entry', () => {
  for (const location of [
    [2.03, 0, 0],
    [1.48, 1.48, 0],
    [1.85, -1.9, 0],
  ]) {
    const w = createWorld3({ gravity: [0, 0, 0] })
    const a = w.sphere({ mass: 0, sensor: true, radius: 1 })
    const start = [1.9, 0, 0]
    const b = w.sphere({ radius: 1, position: start })
    w.step()
    assert.equal(w.touching(b, a), true)
    assert.equal(w.events().length, 1)
    w.place(b, location)
    w.step()
    assert.equal(w.touching(a, b), false)
    assert.equal(w.touching(b, a), false)
    assert.deepEqual(w.events(), [])
    w.place(b, start)
    w.step()
    assert.equal(w.touching(a, b), true)
    assert.equal(w.events().length, 1)
    w.step()
    assert.deepEqual(w.events(), [])
  }
})

function reference(w, ids) {
  const a = w.vm.arrays
  const yes = new Set()
  for (let i = 0; i < a['p3Pair.touch'].length; i++)
    if (a['p3Pair.touch'][i]) {
      const left = a['p3Pair.a'][i],
        right = a['p3Pair.b'][i]
      yes.add(left * 65536 + right)
      yes.add(right * 65536 + left)
    }
  const hash = w.hash
  for (const l of ids)
    for (const r of ids) {
      const expected = yes.has(l * 65536 + r)
      assert.equal(w.touching(l, r), expected)
      assert.equal(!!w.vm.exports.p3Touching(l, r), expected)
    }
  assert.equal(w.hash, hash)
}
test('owner list queries match a complete scan in both orders through sleep, reuse and restore', () => {
  const w = createWorld3()
  const floor = w.plane({}),
    ids = [0, floor]
  for (let i = 0; i < 45; i++) {
    const options = {
      position: [i % 6, 1 + Math.floor(i / 6) * 1.1, 0],
      sensor: i % 9 === 0,
      layer: i % 2 ? 2 : 1,
    }
    ids.push(i % 3 === 0 ? w.sphere(options) : i % 3 === 1 ? w.box(options) : w.capsule(options))
  }
  for (const n of [1, 24, 45, 240]) {
    w.step(n)
    reference(w, ids)
  }
  const saved = w.snapshot()
  const old = ids[6]
  w.remove(old)
  assert.throws(() => w.touching(old, floor), /does not exist/)
  assert.equal(w.box({ position: [0, 20, 0] }), old)
  reference(w, ids)
  w.restore(saved)
  reference(w, ids)
  w.vm.exports.p3Kinematic(ids[4])
  reference(w, ids)
  w.step()
  reference(w, ids)
})
test('joining a touching pair retires its contacts, including reversed and world anchors', () => {
  const w = createWorld3({ gravity: [0, 0, 0] })
  const a = w.sphere({ position: [0, 0, 0] }),
    b = w.box({ position: [0.8, 0, 0] })
  w.step()
  assert.ok(w.touching(a, b))
  w.ball(b, a, { anchor: [0.4, 0, 0] })
  assert.ok(!w.touching(a, b))
  w.ball(0, b, { anchor: [1, 0, 0] })
  w.step(8)
  reference(w, [0, a, b])
})

test('contact shortcuts validate both IDs even on a world anchor or a repeated invalid body', () => {
  const w = createWorld3(),
    id = w.sphere({})
  for (const bad of [
    NaN,
    Infinity,
    '1',
    -1,
    1.25,
    2 ** 32 + 1,
    w.capacity.bodies,
    w.capacity.bodies - 1,
  ]) {
    assert.throws(() => w.touching(bad, bad), RangeError)
    assert.throws(() => w.touching(0, bad), RangeError)
    assert.throws(() => w.touching(id, bad), RangeError)
  }
  assert.equal(w.touching(0, 0), false)
  assert.equal(w.touching(id, id), false)
})
