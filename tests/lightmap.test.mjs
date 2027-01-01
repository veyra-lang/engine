import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bakeLightmap, planLightmap } from '@veyra-lang/engine/lightmap'
const indices = [0, 2, 1, 0, 3, 2]
const floor = {
  positions: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1],
  indices,
  uv: [0, 0, 1, 0, 1, 1, 0, 1],
}
const red = {
  positions: [-1, 0, -1, -1, 0, 1, -1, 2, 1, -1, 2, -1],
  indices,
  color: [1, 0.1, 0.01],
}
const blocker = {
  positions: [-0.4, 0.6, -0.6, 0.6, 0.6, -0.6, 0.6, 0.6, 0.6, -0.4, 0.6, 0.6],
  indices,
  color: [0, 0, 0],
}
const courtyard = {
  surfaces: [floor, red, blocker],
  width: 32,
  height: 32,
  samples: 64,
  sky: [0, 0, 0],
  direction: [0.5, 1, 0],
}
const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) < t, a + ' vs ' + b)
test('a flat unobstructed receiver matches analytical diffuse light and a constant environment exactly', () => {
  const result = bakeLightmap({
    ...courtyard,
    surfaces: [{ ...floor, color: [0.5, 0.8, 0.1] }],
    width: 11,
    height: 9,
    samples: 21,
    sky: [0.1, 0.2, 0.3],
  })
  assert.equal(result.covered, 99)
  assert.equal(result.faces, 2)
  const direct = 1 / Math.hypot(1, 0.5)
  for (let i = 0; i < result.covered; i++) {
    for (const [k, a] of [0.5, 0.8, 0.1].entries()) {
      near(result.direct[3 * i + k], direct * a)
      near(result.linear[3 * i + k], (direct + 0.1 * (k + 1)) * a)
    }
    assert.equal(result.texture.data[4 * i + 3], 255)
  }
  assert.equal(result.texture.colorSpace, 'srgb')
})
test('a red wall reflects its spectrum on a receiver fully occluded from direct sun', () => {
  const off = bakeLightmap({ ...courtyard, bounces: 0 })
  const on = bakeLightmap(courtyard)
  assert.deepEqual(on.direct, off.linear)
  const i = (16 * 32 + 6) * 3
  assert.equal(off.linear[i], 0)
  assert.ok(on.linear[i] > 0.1)
  near(on.linear[i + 1], 0.1 * on.linear[i])
  near(on.linear[i + 2], 0.01 * on.linear[i])
  const black = bakeLightmap({
    ...courtyard,
    surfaces: [floor, { ...red, color: [0, 0, 0] }, blocker],
  })
  assert.equal(black.linear[i], 0)
  const lamp = bakeLightmap({
    ...courtyard,
    sun: [0, 0, 0],
    surfaces: [floor, { ...red, emission: [0, 0.3, 1] }, blocker],
  })
  assert.equal(lamp.linear[i], 0)
  assert.ok(lamp.linear[i + 2] > 0.1)
})
test('the job owns an immutable snapshot, ignores scheduling budgets and cancels without publishing partial pixels', () => {
  const input = structuredClone({ ...courtyard, width: 16, height: 8 })
  const expected = bakeLightmap(input)
  const plan = planLightmap(input)
  input.surfaces[0].positions.fill(0)
  input.sun = [0, 0, 0]
  input.direction[0] = 1
  assert.equal(plan.progress, 0)
  assert.equal(plan.step(13), 'pending')
  assert.equal(plan.result, null)
  while (plan.step(7) === 'pending');
  assert.equal(plan.progress, 1)
  assert.equal(plan.status, 'done')
  assert.equal(plan.step(), 'done')
  plan.cancel()
  assert.deepEqual(plan.result.linear, expected.linear)
  assert.deepEqual(plan.result.texture.data, expected.texture.data)
  const cancelled = planLightmap(courtyard)
  cancelled.step(11)
  cancelled.cancel()
  assert.equal(cancelled.step(1000000), 'cancelled')
  assert.equal(cancelled.result, null)
})
test('lightmap charts never overlap, padding only affects texture output and invalid input fails at setup', () => {
  const quad = { ...floor, uv: [0.25, 0.25, 0.75, 0.25, 0.75, 0.75, 0.25, 0.75] }
  const a = bakeLightmap({ ...courtyard, surfaces: [quad], width: 8, height: 8, padding: 1 })
  assert.equal(a.covered, 16)
  assert.equal(a.texture.data[(1 + 4 * 8) * 4 + 3], 255)
  assert.equal(a.texture.data[(0 + 4 * 8) * 4 + 3], 0)
  assert.equal(a.linear[(1 + 4 * 8) * 3], 0)
  for (const input of [
    { direction: [0, 0, 0] },
    { bias: 0 },
    { exposure: Infinity },
    { sun: [-1, 0, 0] },
    { width: 10000000 },
    { surfaces: [floor, floor] },
    { surfaces: [red] },
    { surfaces: [{ ...floor, uv: [1, 0] }] },
    { surfaces: [{ ...floor, positions: Array(12).fill(0) }] },
    { surfaces: [{ ...floor, uv: Array(8).fill(0) }] },
    { width: 1024, height: 1024, samples: 101 },
  ]) {
    assert.throws(() => planLightmap({ ...courtyard, ...input }))
  }
})
test('denoising smooths low sample residuals without softening direct shadow edges or mixing different surfaces', () => {
  const a = bakeLightmap({ ...courtyard, samples: 7 })
  const b = bakeLightmap({ ...courtyard, samples: 7, denoise: 3 })
  assert.deepEqual(a.direct, b.direct)
  assert.notDeepEqual(a.linear, b.linear)
  const dark = bakeLightmap({ ...courtyard, bounces: 0, denoise: 4 })
  assert.deepEqual(dark.direct, dark.linear)
  const left = { ...floor, uv: [0, 0, 0.5, 0, 0.5, 1, 0, 1], color: [1, 0, 0] }
  const right = {
    ...floor,
    positions: floor.positions.map((x, i) => x + (i % 3 === 0 ? 2 : 0)),
    uv: [0.5, 0, 1, 0, 1, 1, 0.5, 1],
    color: [0, 0, 1],
  }
  const c = bakeLightmap({
    surfaces: [left, right],
    width: 12,
    height: 6,
    sky: [1, 1, 1],
    sun: [0, 0, 0],
    denoise: 4,
  })
  for (let i = 0; i < 72; i++) {
    near(c.linear[3 * i], i % 12 < 6 ? 1 : 0)
    near(c.linear[3 * i + 2], i % 12 < 6 ? 0 : 1)
  }
})
