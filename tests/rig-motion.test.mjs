import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  importAsset,
  decodeAsset,
  createPose,
  createRetargetedPose,
  rigNodes,
} from '@veyra-lang/engine/assets'
import { pennant } from './engine-clips-fixture.mjs'
const model = edit => decodeAsset(importAsset(pennant(edit)))
const near = (x, y, epsilon = 1e-5) => assert.ok(Math.abs(x - y) < epsilon, x + ' vs ' + y)
const match = (a, b) => a.forEach((v, i) => near(v, b[i]))
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
test('transfer samples to a second skin without clips, retaining its bind lengths and local rest basis', () => {
  const first = model()
  const second = model(g => {
    delete g.animations
    g.nodes[0].translation = [3, 2, 1]
    g.nodes[2].translation = [2, 0, 0]
    g.nodes[2].rotation = [0, 0, Math.SQRT1_2, Math.SQRT1_2]
    g.nodes[4].translation = [0, 3, 0]
  })
  const info = rigNodes(first)
  assert.deepEqual(
    info.filter(n => n.joint).map(n => n.name),
    ['root', 'tip'],
  )
  assert.ok(Object.isFrozen(info) && Object.isFrozen(info[0]))
  const p = createRetargetedPose(first, second)
  const q = createPose(second)
  match(p.nodePosition(4), [2, 2, 1])
  for (const i of [0, 4, 5]) {
    p.seek(i, 1)
    match(p.nodePosition(4), [5, -1, 1])
    match(p.nodePosition(2), [5, 2, 1])
    near(dist(p.nodePosition(4), p.nodePosition(2)), 3)
  }
  p.seek(1, 1)
  match(p.nodePosition(0), [3, 2, 1])
  p.seek(3, 1)
  match(p.nodePosition(4), q.nodePosition(4))
  const moving = createRetargetedPose(first, second, { rootMotion: 2 })
  moving.seek(1, 1)
  match(moving.nodePosition(0), [7, 2, 1])
  moving.seek(2, 1.5)
  match(moving.nodePosition(0), [5, 3, 1])
  moving.mix(0, 0, 0, 1, 0.5)
  match(moving.nodePosition(4), [5 - 3 * Math.SQRT1_2, 2 - 3 * Math.SQRT1_2, 1])
  match(q.nodePosition(4), [2, 2, 1])
  assert.throws(() => p.nodePosition(9))
})
test('an explicit retarget map handles renamed or ambiguous joints and rejects reversed ancestry', () => {
  const a = model()
  const b = model(g => {
    g.nodes[2].name = 'other'
    g.nodes[4].name = 'other'
  })
  assert.throws(() => createRetargetedPose(a, b), /matched/)
  const p = createRetargetedPose(a, b, { links: [['tip', 2]] })
  p.seek(0, 1)
  match(p.nodePosition(4), [2, 0, 0])
  for (const links of [
    [['tip', 'other']],
    [
      [2, 2],
      [2, 1],
    ],
    [
      [2, 2],
      [1, 2],
    ],
    [
      [1, 2],
      [2, 1],
    ],
    [
      [3, 2],
      [1, 1],
    ],
    [[2, 30]],
  ])
    assert.throws(() => createRetargetedPose(a, b, { links }))
  assert.throws(() => createRetargetedPose(a, b, { rootMotion: NaN }))
})
test('two-bone constraints keep length and land on 500 targets under rotated parents, including a folded arm', () => {
  const m = model(g => {
    g.nodes[0].rotation = [Math.SQRT1_2, 0, 0, Math.SQRT1_2]
    g.nodes[1].rotation = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
    g.nodes[0].scale = [1.4, 1.4, 1.4]
  })
  const p = createPose(m)
  const chain = ['root', 'tip', 'vane']
  let seed = 827
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let j = 0; j < 500; j++) {
    p.seek(0, random())
    const base = p.nodePosition(1),
      delta = Array.from({ length: 3 }, () => 2 * random() - 1)
    const length = j === 0 ? 0 : random() * 4.2
    const target = base.map((x, k) => x + (length * delta[k]) / Math.hypot(...delta))
    const pole = j % 3 === 0 ? target : [4, 2, 3]
    assert.equal(p.setIK([{ chain, target, pole }])[0], length > 2.8 ? 'clamped' : 'solved')
    near(dist(base, p.nodePosition(2)), 1.4)
    near(dist(p.nodePosition(2), p.nodePosition(4)), 1.4)
    near(dist(target, p.nodePosition(4)), Math.max(0, length - 2.8))
  }
  p.setIK([{ chain, target: [3, 1, 0.2], pole: [4, 0, 2] }])
  p.mix(0, 0.3, 5, 0.4, 0.7)
  match(p.nodePosition(4), [3, 1, 0.2])
  p.seek(4, 0.8)
  match(p.nodePosition(4), [3, 1, 0.2])
  const before = p.parts[1].attrs.POSITION.slice()
  assert.throws(() => p.setIK([{ chain, target: [3, 1, Infinity], pole: [1, 1, 1] }]))
  assert.deepEqual(p.parts[1].attrs.POSITION, before)
  assert.ok(p.rest())
  assert.deepEqual(p.ikStatus, [])
  match(p.nodePosition(4), createPose(m).nodePosition(4))
})
test('constraints handle short, unreachable and degenerate limbs, zero weights and nonuniform scales', () => {
  const base = { chain: [1, 2, 4], target: [2, 0, 0], pole: [4, 0, 0] }
  const p = createPose(
    model(g => {
      g.nodes[4].translation = [0, 2, 0]
    }),
  )
  assert.equal(p.setIK([base])[0], 'clamped')
  near(dist(p.nodePosition(4), p.nodePosition(1)), 1)
  assert.equal(p.setIK([{ ...base, weight: 0 }])[0], 'disabled')
  match(p.nodePosition(4), [3, 2, 0])
  assert.throws(() => p.setIK([base, base]))
  assert.throws(() => p.setIK([{ ...base, chain: [1, 4, 2] }]))
  assert.throws(() => p.setIK([{ ...base, weight: 1.5 }]))
  const degenerate = createPose(
    model(g => {
      g.nodes[4].translation = [0, 0, 0]
    }),
  )
  assert.equal(degenerate.setIK([base])[0], 'degenerate')
  const skew = createPose(
    model(g => {
      g.nodes[0].scale = [2, 1, 3]
    }),
  )
  const before = skew.nodePosition(4)
  assert.equal(skew.setIK([base])[0], 'unsupported')
  match(skew.nodePosition(4), before)
})
