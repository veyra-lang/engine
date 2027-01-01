import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { createRagdoll } from '@veyra-lang/engine/ragdoll'
import { createWorld3, bindPhysics3, physics3Source } from '@veyra-lang/engine/physics3'
import { createPose, decodeAsset, importAsset } from '@veyra-lang/engine/assets'
import { pennant } from './engine-clips-fixture.mjs'
const make = () =>
  createPose(
    decodeAsset(
      importAsset(
        pennant(g => {
          g.nodes[0].translation = [2, 3, 0]
        }),
      ),
    ),
  )
const bones = [
  { from: 'root', to: 'tip', radius: 0.105, mass: 2 },
  { from: 2, to: 4, radius: 0.08, mass: 1 },
]
const same = (actual, expected, eps = 0.00001) => {
  assert.equal(actual.length, expected.length)
  for (let j = 0; j < actual.length; j++)
    assert.ok(Math.abs(actual[j] - expected[j]) < eps, actual[j] + ' vs ' + expected[j])
}
test('handoff preserves the animation, moves the skin and rigid descendants, then blends back to the clip', () => {
  const world = createWorld3(),
    p = make()
  world.plane()
  p.seek(0, 0.4)
  const rest = p.nodePosition(4)
  const mesh = p.parts[1].attrs.POSITION.slice()
  const d = createRagdoll(world, p, { bones })
  assert.equal(world.stats.joints, 1)
  d.sync()
  same(p.nodePosition(4), rest)
  same(p.parts[1].attrs.POSITION, mesh)
  const snap = world.snapshot()
  function fall() {
    world.kick(d.bodies[2], [0, 0, 0.6])
    world.step(240)
    d.sync()
    assert.notDeepEqual(p.parts[1].attrs.POSITION, mesh)
    assert.ok(!world.stats.overflow)
    const foot = p.nodePosition(4)
    assert.ok(foot[1] > 0.04 && foot[1] < 0.3)
    assert.ok(p.bounds.min.y < 1)
    d.sync(0.5)
    const joint = p.nodePosition(2)
    assert.ok(joint[1] > 1.25 && joint[1] < 2)
    d.sync(0)
    same(p.parts[1].attrs.POSITION, mesh)
    d.sync()
    assert.equal(p.seek(0, 0.4), true)
    same(p.nodePosition(4), rest)
    return { foot, hash: world.hash }
  }
  const first = fall()
  world.restore(snap)
  assert.deepEqual(fall(), first)
  d.dispose()
  d.dispose()
  assert.throws(() => d.sync())
  assert.equal(world.stats.bodies, 1)
  assert.equal(world.stats.joints, 0)
  same(p.nodePosition(4), rest)
})
test('reusing or resetting a slot cannot transfer ownership of an unrelated body', () => {
  for (const reset of [false, true]) {
    const w = createWorld3(),
      p = make(),
      rag = createRagdoll(w, p, { bones })
    const first = rag.bodies[1]
    if (reset) w.reset()
    else w.remove(first)
    const spare = w.box({ mass: 2 })
    assert.equal(first, spare)
    assert.throws(() => rag.sync(), /replaced/)
    rag.dispose()
    assert.equal(w.body(spare).shape, 'box')
    assert.equal(w.stats.bodies, 1)
  }
})
test('an invalid hinge, an exhausted body pool or a duplicate driver cannot leak partial attachments', () => {
  const w = createWorld3(),
    p = make()
  const hash = w.hash
  const rejected = [
    { bones: [] },
    { bones: [...bones, bones[0]] },
    { bones: [{ from: 1, to: 4 }] },
    { bones: [bones[0], { ...bones[1], hinge: { axis: [0, 0, 0] } }] },
    { bones: [bones[0], { ...bones[1], hinge: { axis: [0, 0, 1], limits: [0.9, -0.9] } }] },
  ]
  for (const config of rejected) {
    assert.throws(() => createRagdoll(w, p, config))
    assert.equal(w.hash, hash)
  }
  const small = bindPhysics3(load(physics3Source('', { bodies: 2, joints: 1, pairs: 16 })))
  small.reset()
  const start = small.hash
  assert.throws(() => createRagdoll(small, p, { bones }), /capacity/)
  assert.equal(small.hash, start)
  const body = createRagdoll(w, p, {
    bones: [bones[0], { ...bones[1], hinge: { axis: [0, 0, 1], limits: [-1, 1] } }],
  })
  assert.equal(w.joint(body.joints[0]).kind, 'hinge')
  assert.throws(() => createRagdoll(w, p, { bones }))
  assert.throws(() => body.sync(-0.2))
  body.dispose()
})
