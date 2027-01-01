import test from 'node:test'
import assert from 'node:assert/strict'
import { createHeightfield } from '@veyra-lang/engine/terrain'
import { Flat, Group, Perspective } from '@veyra-lang/engine/render'
import { inspectHeights } from '../research/scale/terrain-audit.mjs'
import { createTriangleSurface } from '@veyra-lang/engine/physics3'

test('each generated level has complete coverage, correct winding, no interior cracks and a conservative error bound', () => {
  let state = 7
  const rng = () => ((state = (Math.imul(state, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  for (const n of [1, 2, 8, 16, 64])
    for (const lockEdges of [true, false]) {
      const heights = Float32Array.from(
        { length: (n + 1) ** 2 },
        (_, i) =>
          Math.sin((i % (n + 1)) * 0.19) * Math.cos(Math.floor(i / (n + 1)) * 0.29) + rng() * 0.1,
      )
      const field = createHeightfield(heights, { spacing: 0.5, lockEdges })
      let prior = 2 * n * n
      for (const error of [undefined, 0, 0.05, 0.2, 1, 5, 100]) {
        const g = field.geometry(error)
        const result = inspectHeights(g, heights, 0.5, true)
        const stats = g.userData.terrain
        assert.ok(result.maximum <= stats.bound + 1e-10)
        assert.ok(stats.bound <= (error ?? 0))
        assert.ok(stats.triangles <= prior)
        assert.equal(stats.vertices, g.attributes.position.count)
        for (let i = 0; i < g.attributes.normal.count; i++) {
          const a = g.attributes.normal.array
          assert.ok(Math.abs(Math.hypot(a[3 * i], a[3 * i + 1], a[3 * i + 2]) - 1) < 1e-6)
        }
        prior = stats.triangles
      }
    }
})
test('pinned vertices, shared tile boundaries and normals remain stable when another tile changes detail', () => {
  const n = 64,
    h = new Float32Array((n + 1) ** 2),
    pins = new Uint8Array(h.length)
  const key = 7 * (n + 1) + 9
  h[key] = 0.1
  pins[key] = 1
  const loose = createHeightfield(h, { lockEdges: false }).geometry(5)
  assert.equal(loose.index.count, 6)
  const field = createHeightfield(h, { pins })
  h.fill(3)
  pins.fill(0)
  const a = field.geometry(5),
    b = field.geometry()
  const positions = a.attributes.position.array,
    indices = a.index.array
  const seen = new Map()
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] + n / 2,
      z = positions[i + 2] + n / 2
    seen.set(z * (n + 1) + x, i)
  }
  for (let i = 0; i <= n; i++)
    for (const id of [i, n * (n + 1) + i, i * (n + 1), i * (n + 1) + n]) assert.ok(seen.has(id))
  assert.equal(positions[seen.get(key) + 1], Math.fround(0.1))
  const aNormals = a.attributes.normal.array,
    bNormals = b.attributes.normal.array
  for (let i = 0; i < b.attributes.position.array.length; i += 3) {
    const p = b.attributes.position.array
    const j = seen.get((p[i + 2] + n / 2) * (n + 1) + p[i] + n / 2)
    if (j != null) assert.deepEqual(aNormals.slice(j, j + 3), bNormals.slice(i, i + 3))
  }
  const collider = createTriangleSurface({ positions, indices })
  assert.ok(collider.ray([-23, 1, -25], [0, -2, 0]).point[1] > 0.099)
})
test('LOD owns only generated meshes and shares the caller material', () => {
  const field = createHeightfield(new Float32Array(1089), { lockEdges: false })
  const m = new Flat(),
    parent = new Group(),
    camera = new Perspective()
  let freed = 0
  const lod = field.lod(m, [{ distance: 0 }, { distance: 16, error: 0 }], { castShadow: true })
  parent.add(lod.group)
  assert.equal(lod.meshes[0].geometry.index.count, 6144)
  assert.equal(lod.meshes[1].geometry.index.count, 6)
  m.listen(() => (freed += 100))
  for (const mesh of lod.meshes) {
    assert.equal(mesh.material, m)
    assert.ok(mesh.castShadow)
    mesh.geometry.listen(() => freed++)
  }
  camera.position.z = 6
  assert.equal(lod.group.update(camera), 0)
  camera.position.z = 18
  assert.equal(lod.group.update(camera), 1)
  lod.dispose()
  lod.dispose()
  assert.equal(freed, 2)
  assert.equal(parent.children.length, 0)
  assert.throws(() => field.geometry(-1))
  assert.throws(() => field.lod(m, [{ distance: 5, error: 1 }]))
  assert.throws(() =>
    field.lod(m, [
      { distance: 0, error: 1 },
      { distance: 5, error: 0.1 },
    ]),
  )
  for (const h of [[], Array(16).fill(0), [1, NaN, 3, 4]]) assert.throws(() => createHeightfield(h))
})
