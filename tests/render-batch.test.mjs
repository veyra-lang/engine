import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '@veyra-lang/engine/render'
import { Frame } from '../packages/engine/render/frame.mjs'

test('batches keep cell, mirror, order, layer and shadow boundaries, including across renderer pages', () => {
  const source = new R.Group(),
    g = R.box(),
    m = new R.Flat()
  for (let i = 0; i < 8224; i++) {
    const part = new R.Mesh(g, m)
    part.position.x = i + 0.2
    source.add(part)
  }
  const batch = R.batchMeshes(source, { cellSize: 4096 })
  assert.deepEqual(batch.stats, { meshes: 8224, batches: 3, matrixBytes: 8224 * 64 })
  assert.deepEqual(
    batch.group.children.map(x => x.count),
    [4096, 4096, 32],
  )
  assert.equal(batch.group.children[2].instanceMatrix.array[12], Math.fround(8192.2))
  const group = batch.group
  source.children[1].scale.x = -1
  source.children[2].layers.set(1)
  source.children[3].castShadow = true
  source.children[4].renderOrder = 1
  source.children[5].receiveShadow = true
  source.children[6].frustumCulled = false
  source.children[7].visible = false
  batch.rebuild()
  assert.equal(batch.stats.batches, 9)
  assert.equal(batch.stats.meshes, 8223)
  assert.equal(batch.group, group)
  const frame = new Frame(),
    camera = new R.Perspective(50, 1, 0.1, 100)
  camera.position.z = 5
  frame.collect(group, camera)
  const shadow = []
  frame.project(camera, true, node => shadow.push(node))
  assert.equal(shadow.length, 1)
  assert.equal(shadow[0].castShadow, true)
  batch.dispose()
  assert.equal(source.children.length, 8224)
})

test('a mirrored, nested, sheared pose can be picked and mapped back to its source', () => {
  const source = new R.Group()
  const child = new R.Group()
  child.scale.set(-0.47, 1.3, 1)
  child.rotation.y = 0.5
  const g = R.box(),
    m = new R.Flat()
  source.add(child)
  for (let i = -12; i <= 12; i++) {
    const mesh = new R.Mesh(g, m)
    mesh.position.x = i * 2
    mesh.rotation.set(0.04, 0.3, 0.22)
    child.add(mesh)
  }
  const batch = R.batchMeshes(source, { maxInstances: 10 })
  assert.equal(batch.stats.batches, 3)
  const caster = new R.Raycaster().prepare(batch.group)
  for (const mesh of child.children) {
    const target = mesh.getWorldPosition(new R.Vec3())
    caster.set(target.clone().add(new R.Vec3(0, 0, 4)), new R.Vec3(0, 0, -1))
    const a = caster.intersectObject(source)
    const b = caster.intersectObject(batch.group)
    assert.ok(a.length)
    assert.deepEqual(
      a.map(h => h.object.id),
      b.map(h => batch.source(h).id),
    )
    assert.ok(a[0].point.distanceTo(b[0].point) < 1e-5)
  }
  assert.equal(batch.source({}), null)
})

test('unsupported inputs leave the previous batch intact and disposal releases only owned resources', () => {
  const g = R.plane(),
    m = new R.Standard()
  const root = new R.Group()
  for (let i = 0; i < 32; i++) root.add(new R.Mesh(g, m))
  const batch = R.batchMeshes(root)
  const original = batch.group.children[0]
  let releases = 0
  original.listen(() => releases++)
  m.listen(() => assert.fail('released source material'))
  g.listen(() => assert.fail('released source geometry'))
  m.transparent = true
  assert.throws(() => batch.rebuild(), /opaque/)
  m.transparent = false
  root.children[0].scale.x = 0
  assert.throws(() => batch.rebuild(), /invertible/)
  assert.equal(releases, 0)
  assert.equal(batch.group.children[0], original)
  const parent = new R.Group()
  parent.add(batch.group)
  batch.dispose()
  batch.dispose()
  assert.equal(releases, 1)
  assert.equal(parent.children.length, 0)
  assert.throws(() => batch.rebuild(), /disposed/)
  assert.throws(() => R.batchMeshes(root, { cellSize: -1 }))
  assert.throws(() => R.batchMeshes(root, { maxInstances: 0 }))
  assert.throws(() => R.batchMeshes(new R.Group().add(new R.Sun())), /lights/)
})

test('levels of detail switch with hysteresis and use the same geometry for picking and shadow projection', () => {
  const lod = new R.LOD(0.125)
  const near = new R.Mesh(R.box()),
    far = new R.Mesh(R.plane())
  near.castShadow = far.castShadow = true
  lod.addLevel(near).addLevel(far, 8)
  const frame = new Frame(),
    camera = new R.Perspective()
  const caster = new R.Raycaster()
  for (const [z, expected] of [
    [7, near],
    [8.4, near],
    [9.1, far],
    [7.2, far],
    [6.9, near],
  ]) {
    camera.position.z = z
    frame.collect(lod, camera)
    const seen = []
    frame.project(camera, false, item => seen.push(item))
    const shadowCamera = new R.Perspective()
    shadowCamera.position.z = 30
    frame.project(shadowCamera, true, item => seen.push(item))
    assert.deepEqual(seen, [expected, expected])
    assert.equal(
      caster.setFromCamera({ x: 0.1, y: 0 }, camera).intersectObject(lod)[0].object,
      expected,
    )
  }
  near.visible = false
  lod.update(camera)
  assert.equal(near.visible, false)
  const clone = lod.clone()
  assert.deepEqual(clone.levels, [0, 8])
  clone.clear()
  assert.equal(clone.update(camera), -1)
  assert.throws(() => lod.addLevel(new R.Mesh(R.plane()), 2), /increasing/)
  assert.throws(() => new R.LOD(1))
})

test('merging base colors has explicit ownership and keeps lighting and texture variants separate', () => {
  const root = new R.Group(),
    g = R.box()
  const red = new R.Standard({ color: 0xe62525 })
  const blue = new R.Standard({ color: 0x2850f3 })
  const metal = new R.Standard({ color: 0x222222, metalness: 0.7 })
  const lit = new R.Diffuse({ color: 0x222222 })
  const texture = new R.Texture(new Uint8Array([0, 12, 0, 255]), 1, 1)
  const mapped = new R.Standard({ map: texture })
  for (const [i, m] of [blue, red, red, blue, metal, lit, mapped].entries()) {
    const obj = new R.Mesh(g, m)
    obj.position.x = i * 2
    root.add(obj)
  }
  const batch = R.batchMeshes(root, { mergeColors: true })
  assert.equal(batch.stats.batches, 4)
  const colored = batch.group.children.find(b => b.count === 4)
  assert.equal(colored.material.color.getHex(), 0xffffff)
  assert.notEqual(colored.material, blue)
  let released = 0
  colored.material.listen(() => released++)
  red.listen(() => assert.fail('source material disposed'))
  for (let i = 0; i < 4; i++) {
    const source = batch.source({ object: colored, instanceId: i })
    assert.equal(source.material.color.getHex(), colored.getColorAt(i, new R.RGB()).getHex())
  }
  batch.dispose()
  assert.equal(released, 1)
})

test('LOD selection survives an extra child, cloning and detachment of a selected level', () => {
  const lod = new R.LOD(),
    camera = new R.Perspective()
  const anchor = new R.Group()
  anchor.visible = false
  lod.add(anchor)
  lod.addLevel(new R.Mesh(R.box())).addLevel(new R.Mesh(R.plane()), 10)
  camera.position.z = 5
  assert.equal(lod.update(camera), 0)
  assert.equal(anchor.visible, false)
  assert.equal(lod.children[1].visible, true)
  const copy = lod.clone()
  camera.position.z = 15
  assert.equal(copy.update(camera), 1)
  assert.equal(copy.children[2].visible, true)
  copy.children[2].removeFromParent()
  assert.equal(copy.update(camera), 0)
  assert.equal(copy.children[1].visible, true)
  assert.equal(lod.children[2].visible, false)
  assert.deepEqual(copy.levels, [0])
})
