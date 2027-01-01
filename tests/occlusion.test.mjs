import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as R from '@veyra-lang/engine/render'
import { Frame } from '../packages/engine/render/frame.mjs'
const pinhole = () => new R.Perspective(65, 1.5, 0.2, 60)
const parallel = () => new R.Orthographic(-8, 8, 6, -6, 0.2, 60)
function example(camera = pinhole()) {
  const f = new Frame(),
    scene = new R.Scene()
  const wall = new R.Mesh(R.box(5, 4, 0.4)),
    a = new R.Mesh(R.box(0.5, 0.5, 0.5)),
    b = new R.Mesh(R.box(0.5, 0.5, 0.5)),
    c = new R.Mesh(R.box(0.5, 0.5, 0.5))
  wall.position.z = -5
  a.position.z = -8
  b.position.z = -3
  c.position.set(2.53 * (camera.isPerspectiveCamera ? 8 / 4.8 : 1), 0.1, -8)
  scene.add(wall, a, b, c)
  for (const m of [wall, a, b, c]) m.castShadow = true
  const mask = (scene.occlusion = new R.OcclusionCuller().add(wall))
  const list = (shadow = false) => {
    f.collect(scene, camera)
    const out = []
    f.project(camera, shadow, node => out.push(node))
    return out
  }
  return { f, scene, camera, wall, a, b, c, mask, list }
}
for (const make of [pinhole, parallel]) {
  test(
    'a solid wall occludes complete bounds only, leaving edges, foreground and shadows intact · ' +
      make.name,
    () => {
      const { scene, wall, a, b, c, camera, list, mask } = example(make())
      assert.deepEqual(list(), [wall, b, c])
      assert.equal(mask.active, 1)
      assert.equal(mask.culled, 1)
      assert.deepEqual(list(true), [wall, a, b, c])
      mask.enabled = false
      assert.equal(list().length, 4)
      assert.equal(mask.culled, 0)
      mask.enabled = true
      wall.position.x = 3.4
      assert.ok(list().includes(a))
      wall.position.x = 0
      camera.position.z = -5
      assert.ok(list().includes(a))
      assert.equal(mask.active, 0)
      camera.position.z = 0
      wall.scale.set(-0.85, 1.3, 1)
      wall.rotation.set(0.1, 0.19, 0.21)
      assert.ok(!list().includes(a))
      assert.ok(list().includes(c))
      camera.position.x = -6
      camera.lookAt(0, 0, -8)
      assert.ok(list().includes(a))
      scene.remove(wall)
      assert.ok(list().includes(a))
      assert.equal(mask.active, 0)
      assert.equal(mask.remove(wall), true)
      assert.equal(mask.size, 0)
    },
  )
}
test('transparency, clipped, edited, disabled and callback geometry cannot conceal other surfaces', () => {
  const { scene, wall, a, camera, list, mask } = example()
  function rejected() {
    assert.ok(list().includes(a))
    assert.equal(mask.active, 0)
  }
  for (const [k, value] of [
    ['visible', false],
    ['depthWrite', false],
    ['side', 'back'],
    ['transparent', true],
    ['alphaTest', 0.5],
    ['patch', {}],
    ['polygonOffset', true],
    ['opacity', 0.5],
  ]) {
    const old = wall.material[k]
    wall.material[k] = value
    rejected()
    wall.material[k] = old
  }
  wall.layers.set(2)
  rejected()
  wall.layers.set(0)
  wall.visible = false
  rejected()
  wall.visible = true
  scene.overrideMaterial = new R.Flat()
  rejected()
  scene.overrideMaterial = null
  a.onAfterRender = () => {}
  rejected()
  a.onAfterRender = null
  a.material.depthTest = false
  assert.ok(list().includes(a))
  a.material.depthTest = true
  a.frustumCulled = false
  assert.ok(list().includes(a))
  a.frustumCulled = true
  wall.position.z = -0.27
  rejected()
  wall.position.z = -5
  const g = wall.geometry
  g.setDrawRange(0, 12)
  rejected()
  g.setDrawRange(0, 36)
  assert.ok(!list().includes(a))
  g.index.array[1] = g.index.array[0]
  g.index.needsUpdate = true
  rejected()
  wall.geometry = R.box(5, 4, 0.8)
  assert.ok(!list().includes(a))
  wall.geometry.attributes.position.setX(1, 0)
  rejected()
  assert.throws(() => mask.add(new R.Mesh(R.sphere())))
  assert.throws(() => mask.add(new R.Instances(R.box(), new R.Flat(), 1)))
  mask.clear()
  for (let i = 0; i < 32; i++) mask.add(new R.Mesh(R.box()))
  assert.throws(() => mask.add(new R.Mesh(R.box())))
  mask.clear()
  assert.equal(mask.size, 0)
})
test('occluded instances use aggregate bounds across workspace pages', () => {
  const { f, scene, wall, camera, mask } = example()
  scene.clear()
  scene.add(wall)
  const g = R.box(0.08, 0.08, 0.08),
    m = new R.Flat()
  for (let i = 0; i < 8300; i++) {
    const mesh = new R.Mesh(g, m)
    mesh.position.set((i % 21) / 18, (i % 9) / 8, -13)
    scene.add(mesh)
  }
  const pair = new R.Instances(g, m, 2)
  pair.position.z = -8
  pair.setMatrixAt(0, new R.Mat4().makeTranslation(0.4, 0, 0))
  pair.setMatrixAt(1, new R.Mat4().makeTranslation(-0.4, 0, 0))
  pair.boundingSphere = new R.Sphere(new R.Vec3(), 0.6)
  scene.add(pair)
  f.collect(scene, camera)
  const out = []
  f.project(camera, false, n => out.push(n))
  assert.deepEqual(out, [wall])
  assert.equal(mask.culled, 8301)
  assert.equal(f.pages.length, 2)
})
test('all eight vertices of every skipped cube are independently hidden by a ray to the wall', () => {
  let seed = 129
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  let absent = 0,
    drawn = 0
  for (const make of [pinhole, parallel]) {
    const { scene, wall, camera, f, mask } = example(make())
    scene.clear()
    const parent = new R.Group(),
      row = new R.Group()
    scene.add(parent, row)
    parent.add(wall)
    wall.position.set(0, 0, 0)
    parent.position.z = -5
    const g = R.box(0.6, 0.6, 0.6),
      m = new R.Flat(),
      cast = new R.Raycaster()
    const things = Array.from({ length: 34 }, () => {
      const node = new R.Mesh(g, m)
      row.add(node)
      return node
    })
    const point = new R.Vec3()
    for (let shot = 0; shot < 75; shot++) {
      row.rotation.set(0.2 * random(), 0.1 * random(), random())
      row.scale.set(1 + random(), 0.5 + random(), 1)
      parent.rotation.set(0.6 * (random() - 0.5), random() - 0.5, random() * 2)
      parent.scale.set(0.7 + random(), 0.7 + random(), 1)
      wall.rotation.y = random() * 0.5
      camera.position.set((random() - 0.5) * 5, (random() - 0.5) * 4, random() * 3)
      camera.lookAt(0, 0, -6)
      for (const cube of things) {
        cube.position.set(random() * 10 - 5, random() * 8 - 4, -1 - random() * 13)
        cube.rotation.set(random(), random(), random())
        cube.scale.set(random(), 1.5 * random(), random() + 0.05)
      }
      mask.enabled = false
      f.collect(scene, camera)
      const visible = new Set()
      f.project(camera, false, node => visible.add(node))
      mask.enabled = true
      f.project(camera, false, node => {
        visible.delete(node)
        drawn++
      })
      assert.equal(mask.culled, visible.size)
      for (const node of visible) {
        absent++
        for (let k = 0; k < 8; k++) {
          point
            .set(k & 1 ? 0.3 : -0.3, k & 2 ? 0.3 : -0.3, k & 4 ? 0.3 : -0.3)
            .applyMatrix4(node.matrixWorld)
          const world = point.clone()
          point.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
          cast.setFromCamera(point, camera)
          const hits = cast.intersectObject(wall)
          assert.ok(hits.length && hits[0].distance < cast.ray.origin.distanceTo(world))
        }
      }
    }
  }
  assert.ok(absent > 330 && drawn > 900)
})
