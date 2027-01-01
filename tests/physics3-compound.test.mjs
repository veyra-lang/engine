import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { bindCompoundWorld, createCompoundWorld, compoundSource } from '@veyra-lang/engine/compound'
import { Quat, Vec3 } from '@veyra-lang/engine/render'

const still = { gravity: [0, 0, 0] }
const sphere = (x, r = 0.5) => ({ shape: 'sphere', offset: [x, 0, 0], radius: r })
const dumbbell = [sphere(-1), sphere(1)]
const near = (a, b, d = 1e-5) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) <= d, JSON.stringify({ a, b, d }))
const vector = (a, b, d) => {
  for (let i = 0; i < b.length; i++) near(a[i], b[i], d)
}
const rot = (axis, radians) =>
  new Quat().setFromAxisAngle(new Vec3(...axis).normalize(), radians).toArray()

test('A hollow body has one public identity. Rays cross gaps, hit the correct child, honour layers and follow immediate transforms', () => {
  const w = createCompoundWorld(still)
  const root = w.compound({ mass: 0, parts: dumbbell, layer: 4 })
  assert.equal(w.body(root).shape, 'compound')
  assert.equal(w.stats.bodies, 1)
  assert.throws(() => w.body(root + 1))
  assert.throws(() => w.remove(root + 1))
  assert.throws(() => w.touching(root + 1, root))
  assert.equal(w.ray([0, 0, 2], [0, 0, -1]), null)
  const hit = w.ray([1, 0, 2], [0, 0, -1])
  assert.equal(hit.body, root)
  assert.equal(hit.part, 1)
  near(hit.distance, 1.5)
  vector(hit.normal, [0, 0, 1])
  assert.equal(w.ray([1, 0, 2], [0, 0, -1], { skip: root }), null)
  assert.equal(w.ray([1, 0, 2], [0, 0, -1], { layers: 2 }), null)
  w.turn(root, rot([0, 0, 1], Math.PI / 2))
  w.place(root, [3, 2, 1])
  assert.equal(w.ray([3, 1, 4], [0, 0, -1]).part, 0)
  assert.equal(w.ray([1, 0, 2], [0, 0, -1]), null)
  w.remove(root)
  assert.equal(w.stats.bodies, 0)
  assert.equal(w.ray([3, 1, 4], [0, 0, -1]), null)
  for (let i = 1; i <= 3; i++) assert.equal(w.sphere({}), i)
  assert.equal(w.ray([0, 0, 4], [0, 0, -1]).part, undefined)
})
test('Mass frame, parallel-axis theorem and an off-centre impulse agree with a hand calculation', () => {
  const w = createCompoundWorld(still)
  const id = w.compound({ mass: 2, parts: dumbbell, angularDamping: 0 })
  w.kick(id, [0, 1, 0], [1, 0, 0])
  vector(w.velocity(id), [0, 0.5, 0])
  vector(w.spin(id), [0, 0, 1 / 2.2])
  near(w.energy, 0.25 + 0.5 / 2.2)
  const weighted = w.compound({
    position: [10, 0, 0],
    mass: 9,
    parts: [sphere(0, 0.25), sphere(9, 0.5)],
  })
  const [l, r] = w.components(weighted)
  near(l.offset[0], -8)
  near(r.offset[0], 1)
  near(w.ray([11, 0, 3], [0, 0, -1]).distance, 2.5)
  w.kick(weighted, [0, 0, 9], [10, 0, 0])
  vector(w.velocity(weighted), [0, 0, 1])
  vector(w.spin(weighted), [0, 0, 0])
  const custom = w.compound({
    parts: [
      { ...sphere(-1), weight: 3 },
      { ...sphere(1), weight: 1 },
    ],
  })
  vector(w.components(custom)[0].offset, [-0.5, 0, 0])
  vector(w.components(custom)[1].offset, [1.5, 0, 0])
})
test('Full symmetric inertia recovers world angular momentum and energy for 200 oblique assemblies', () => {
  let seed = 4903
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const triple = () => [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1]
  const w = createCompoundWorld(still)
  for (let k = 0; k < 200; k++) {
    const mass = 1 + rand() * 6
    const rotation = rot(triple(), rand() * 6.25)
    const parts = Array.from({ length: 3 }, () => ({
      shape: 'box',
      offset: triple(),
      size: triple().map(t => 1.1 + t),
      rotation: rot(triple(), rand() * 6),
      weight: 1,
    }))
    const id = w.compound({ mass, parts, rotation, angularDamping: 0 })
    const point = triple(),
      impulse = triple()
    w.kick(id, impulse, point)
    const speed = new Vec3(...w.spin(id)),
      linear = new Vec3(...w.velocity(id))
    const momentum = new Vec3(...point).cross(new Vec3(...impulse))
    const body = new Quat(...rotation)
    const center = parts
      .reduce((p, row) => p.add(new Vec3(...row.offset)), new Vec3())
      .multiplyScalar(1 / 3)
    const out = new Vec3()
    for (const p of parts) {
      const [x, y, z] = p.size.map(t => t * t)
      const q = body.clone().multiply(new Quat(...p.rotation))
      const local = speed.clone().applyQuaternion(q.clone().invert())
      const position = new Vec3(...p.offset).sub(center).applyQuaternion(body)
      const orbital = position.clone().cross(speed.clone().cross(position))
      const self = new Vec3(local.x * (y + z), local.y * (x + z), local.z * (x + y))
        .multiplyScalar(1 / 12)
        .applyQuaternion(q)
      out.add(self.add(orbital).multiplyScalar(mass / 3))
    }
    vector(out.toArray(), momentum.toArray(), 3e-5)
    near(w.energy, (mass * linear.dot(linear) + momentum.dot(speed)) / 2, 3e-5)
    w.remove(id)
  }
})
test('Free motion of a single rotated box matches a body in principal axes after 600 steps', () => {
  const a = createCompoundWorld(still),
    b = createCompoundWorld(still)
  const rotation = rot([0.3, 0.9, 0.2], 1.2)
  const size = [1.1, 0.7, 2.5],
    body = { mass: 3, angularDamping: 0 }
  const x = a.compound({ ...body, parts: [{ shape: 'box', size, rotation }] })
  const y = b.box({ ...body, size, rotation })
  for (const world of [a, b]) world.kick(1, [0.7, 2, -0.6], [0.9, 0, 0.8])
  vector(a.spin(x), b.spin(y))
  const energy = a.energy
  a.step(600)
  b.step(600)
  vector(a.position(x), b.position(y), 0.0001)
  vector(a.spin(x), b.spin(y), 0.003)
  near(a.energy, energy, 0.001)
})
test('A rolling sphere passes through a compound arch, a second compound at a post is stopped', () => {
  const w = createCompoundWorld(still)
  const post = x => ({ shape: 'box', size: [0.4, 3, 0.6], offset: [x, 0, 0], weight: 1 })
  const arch = w.compound({
    mass: 0,
    parts: [
      post(-1.5),
      post(1.5),
      { shape: 'box', size: [3.4, 0.4, 0.6], offset: [0, 1.7, 0], weight: 1 },
    ],
  })
  const clear = w.sphere({ radius: 0.25, position: [0, 0, 3], velocity: [0, 0, -12] })
  const stopped = w.compound({
    position: [1.5, 0, 3],
    velocity: [0, 0, -12],
    parts: [{ shape: 'capsule', height: 1, radius: 0.24 }],
  })
  let peak = false
  for (let j = 0; j < 44; j++) {
    w.step()
    peak ||= w.touching(stopped, arch)
    assert.ok(!w.touching(clear, arch))
  }
  assert.ok(peak)
  assert.ok(w.position(clear)[2] < -3)
  assert.ok(w.position(stopped)[2] > 0.45)
  assert.equal(w.stats.bodies, 3)
})
test('Sleep, event ordinals, joints, wake after removal and a restored continuation use parent IDs', () => {
  const w = createCompoundWorld()
  const ground = w.plane(),
    id = w.compound({ position: [0, 2, 0], parts: dumbbell })
  const events = []
  for (let i = 0; i < 90; i++) {
    w.step()
    events.push(...w.events())
  }
  assert.deepEqual(events.map(e => e.partA).sort(), [0, 1])
  assert.ok(events.every(e => e.a === id && e.b === ground))
  assert.ok(w.touching(id, ground) && w.body(id).asleep)
  const saved = w.snapshot()
  w.remove(ground)
  w.step(24)
  assert.ok(w.position(id)[1] < 0)
  const h = w.hash
  w.restore(saved)
  assert.deepEqual(
    w.components(id),
    dumbbell.map(p => ({ ...p, rotation: [0, 0, 0, 1] })),
  )
  w.remove(ground)
  w.step(24)
  assert.equal(w.hash, h)
  const link = w.ball(id, 0, { anchor: w.position(id) })
  w.step()
  assert.ok(w.hasJoint(link))
  w.remove(id)
  assert.ok(!w.hasJoint(link))
})
test('Compound triggers fire again on re-entry and ignore holes', () => {
  const w = createCompoundWorld(still)
  const t = w.compound({ mass: 0, sensor: true, parts: dumbbell })
  const s = w.sphere({ radius: 0.18 })
  w.step()
  assert.equal(w.events().length, 0)
  for (const x of [-1, 1]) {
    w.place(s, [x, 0, 0.35])
    w.step()
    const [e] = w.events()
    assert.ok(w.touching(s, t))
    assert.equal(e.partB ?? e.partA, x < 0 ? 0 : 1)
    w.step()
    assert.equal(w.events().length, 0)
    w.place(s, [0, 0, 0])
    w.step()
    assert.equal(w.touching(s, t), false)
  }
})
test('Capacity, malformed parts and tiny rotations are rejected without partial bodies', () => {
  const w = bindCompoundWorld(load(compoundSource('', { bodies: 6, pairs: 20 })))
  w.reset()
  const h = w.hash
  for (const parts of [
    [],
    [{ shape: 'plane' }],
    new Array(17).fill(sphere(0)),
    [{ shape: 'capsule', height: 0.1, radius: 3 }],
    [{ ...sphere(0), rotation: [0, 0, 0, 0] }],
    [sphere(Infinity)],
    [{ ...sphere(1), weight: 0 }],
    [{ shape: 'box', size: [1, NaN, 1] }],
  ])
    assert.throws(() => w.compound({ parts }))
  assert.equal(w.hash, h)
  const id = w.compound({ parts: dumbbell })
  assert.throws(() => w.compound({ parts: dumbbell }), /capacity/)
  assert.equal(w.stats.bodies, 1)
  w.remove(id)
  assert.equal(w.compound({ parts: dumbbell }), id)
  w.reset()
  for (let i = 1; i < 6; i++) assert.equal(w.box({}), i)
})
