import assert from 'node:assert/strict'
import test from 'node:test'
import * as R from '../packages/engine/render/index.mjs'

const vec = (...p) => new R.Vec3(...p)
const paint = () => new R.Flat({ side: 'both' })
const linear = new R.Raycaster()
linear.indexed = false

function check(caster, root, origin, direction = vec(0, 0, -1), recursive = true) {
  linear.layers.mask = caster.layers.mask
  linear.near = caster.near
  linear.far = caster.far
  const expected = linear.set(origin, direction).intersectObject(root, recursive)
  const actual = caster.set(origin, direction).intersectObject(root, recursive)
  assert.equal(actual.length, expected.length)
  for (let i = 0; i < actual.length; i++) {
    assert.equal(actual[i].object, expected[i].object)
    assert.deepEqual(actual[i], expected[i])
  }
  return actual
}
function seed(s) {
  return () => ((s = (Math.imul(1664525, s) + 1013904223) | 0) >>> 0) / 4294967296
}
test('the accelerator preserves every hit, attributes, sides, ranges and tie order', () => {
  const random = seed(22)
  let hits = 0
  for (const indexed of [true, false]) {
    const base = R.plane(6, 5, 23, 20)
    const g = indexed ? base : base.toNonIndexed()
    const backing = g.index?.array.slice()
    const normals = g.attributes.normal.array.slice()
    const mats = [paint(), paint(), paint()]
    const mesh = new R.Mesh(g, mats)
    const root = new R.Group()
    root.add(mesh)
    root.rotation.set(0.11, 0.13, -0.26)
    root.scale.set(-0.4, 1.2, 1.05)
    mesh.rotation.set(-0.07, 0.12, 0.15)
    g.clearGroups().addGroup(0, 870, 0).addGroup(870, 801, 1).addGroup(1740, 1020, 2)
    const caster = new R.Raycaster().prepare(root)
    assert.ok(caster.indexBytes > 0)
    for (let i = 0; i < 280; i++) {
      if (i === 50) g.setDrawRange(45, 1829)
      if (i === 70) g.setDrawRange(31, 893) // unaligned triples use original scan
      if (i === 100) g.setDrawRange(0, Infinity)
      if (i === 110) mats[1].visible = false
      if (i === 125) mats[0].side = 'back'
      if (i === 135) mats[2].side = 'front'
      if (i === 150) g.setAttribute('uv1', g.attributes.uv.clone())
      if (i === 180) g.deleteAttribute('uv')
      if (i === 200) g.deleteAttribute('uv1')
      if (i === 210) caster.far = 4.999
      if (i === 240) {
        caster.near = 5.05
        caster.far = Infinity
      }
      hits += check(
        caster,
        root,
        vec(random() * 4 - 2, random() * 7 - 3.5, 5),
        vec(random() * 0.08 - 0.04, 0, -2),
      ).length
    }
    assert.deepEqual(g.index?.array, backing)
    assert.deepEqual(g.attributes.normal.array, normals)
    caster.clearIndex()
    assert.equal(caster.indexBytes, 0)
  }
  assert.ok(hits > 90)
})

test('parallel rays, coincident geometry and a ray through shared vertices keep source order', () => {
  const g = R.plane(2, 2, 16, 16)
  const obj = new R.Instances(g, paint(), 25)
  const caster = new R.Raycaster().prepare(obj)
  for (const x of [-1, -0.5, 0, 0.5, 1]) {
    const hits = check(caster, obj, vec(x, 0, 2))
    assert.ok(hits.length >= 50)
    assert.equal(hits[0].instanceId, 0)
    assert.equal(hits.at(-1).instanceId, 24)
    check(caster, obj, vec(x, 0, -1), vec(0, 0, 1))
    check(caster, obj, vec(x, 0, 0), vec(1, 0, 0))
  }
  const existing = { distance: 2 }
  const list = caster.set(vec(0, 0, 2), vec(0, 0, -1)).intersectObject(obj, false, [existing])
  assert.equal(list[0], existing)
  obj.layers.set(2)
  assert.equal(check(caster, obj, vec(0, 0, 2)).length, 0)
  caster.layers.enableAll()
  obj.scale.setScalar(0)
  assert.equal(check(caster, obj, vec(0, 0, 2)).length, 0)
})

test('transformed instances including nonuniform parents, negative scale and shear agree with exhaustive picking', () => {
  const random = seed(7)
  const group = new R.Group(),
    parent = new R.Group()
  parent.position.set(4, 0, 1)
  group.scale.set(1, 2, -1)
  parent.rotation.set(0.67, -0.78, 0.35)
  parent.scale.set(0.7, 1, 0.6)
  group.add(parent)
  const obj = new R.Instances(R.sphere(0.5, 15, 10), paint(), 73)
  parent.add(obj)
  obj.rotation.set(0, 0.7, 0)
  const pose = new R.Node()
  for (let i = 0; i < obj.count; i++) {
    pose.position.set(random() * 8 - 4, random() * 6 - 3, random() * 5 - 2.5)
    pose.rotation.set(random() * 4, random(), random())
    pose.scale.set(i % 5 ? 1 : -2, i % 9 ? 0.7 : 0, 1.3)
    pose.updateMatrix()
    obj.setMatrixAt(i, pose.matrix)
  }
  const c = new R.Raycaster().prepare(group)
  let hits = 0
  for (let i = 0; i < 350; i++) {
    if (i === 70) obj.count = 36
    if (i === 85) obj.count = 73
    if (i === 100) parent.position.x = -3
    if (i === 155) obj.position.z = 1.25
    if (i === 200) group.position.z = -5
    if (i === 250) group.rotation.y = 0.5
    const at = vec(random() * 8 - 4 + parent.position.x, random() * 9 - 4, 12)
    hits += check(c, group, at, vec(0.05 - random() * 0.1, random() * 0.06 - 0.03, -1)).length
  }
  assert.ok(hits > 60)
})

test('matrix edits and unannounced setter writes invalidate queries. Raw array writes use needsUpdate', () => {
  const g = R.plane(2, 2, 16, 16)
  const obj = new R.Instances(g, paint(), 64)
  const mat = new R.Mat4()
  const c = new R.Raycaster().prepare(obj)
  const at = x => c.set(vec(x, 0.032, 5), vec(0, 0, -1)).intersectObject(obj, false)
  assert.equal(at(0.1).length, 64)
  obj.setMatrixAt(7, mat.makeTranslation(4, 0, 0))
  assert.deepEqual(
    at(4.1).map(h => h.instanceId),
    [7],
  )
  c.prepare(obj)
  obj.instanceMatrix.array[7 * 16 + 12] = 6
  obj.instanceMatrix.needsUpdate = true
  assert.equal(at(4.1).length, 0)
  assert.deepEqual(
    at(6.1).map(h => h.instanceId),
    [7],
  )
  c.prepare(obj)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + 20)
  assert.equal(at(20.1).length, 63)
  c.prepare(obj)
  for (let i = 0; i < pos.count; i++) pos.array[i * 3] -= 2
  pos.needsUpdate = true
  assert.equal(at(18.1).length, 63)
  assert.equal(at(20.1).length, 0)
  c.prepare(obj)
  const indices = g.index.array
  const n = indices.length / 2
  const swapped = Uint32Array.from(indices, (_, i) => indices[(i + n) % indices.length])
  g.index.set(swapped)
  check(c, obj, vec(18.1, 0.032, 5))
  c.prepare(obj)
  g.setIndex(new Uint32Array(indices.length))
  assert.equal(at(18.1).length, 0)
  g.setIndex(R.plane(2, 2, 16, 16).index)
  g.setAttribute('position', R.plane(2, 2, 16, 16).attributes.position)
  assert.equal(at(0.1).length, 63)
  assert.equal(at(18.1).length, 0)
})

test('one-off picks and moving buffers stay linear, reused data builds an index automatically', () => {
  const mesh = new R.Mesh(R.plane(2, 2, 25, 25), paint())
  const c = new R.Raycaster()
  for (let i = 0; i < 16; i++) {
    mesh.geometry.attributes.position.needsUpdate = true
    check(c, mesh, vec(0.1, 0.1, 3))
    assert.equal(c.indexBytes, 0)
  }
  for (let i = 0; i < 8; i++) check(c, mesh, vec(0.1, 0.1, 3))
  assert.ok(c.indexBytes > 0)
  const start = c.indexBytes
  for (let i = 0; i < 280; i++) c.prepare(new R.Mesh(R.plane(2, 2, 25, 25), paint()))
  assert.ok(c.indexBytes <= start * 256)
  check(c.prepare(mesh), mesh, vec(0.1, 0.1, 3))
  c.clearIndex()
  assert.equal(c.indexBytes, 0)
})

test('interleaved vertex views, no UVs and invalidation of the underlying buffer', () => {
  const g = R.plane(2, 2, 13, 12).toNonIndexed()
  const a = g.getAttribute('position')
  const raw = new R.InstanceBuffer(new Float32Array(a.count * 5), 5)
  const view = raw.field(3, 1)
  view.set(a.array)
  g.setAttribute('position', view).deleteAttribute('uv')
  const obj = new R.Mesh(g, paint())
  const c = new R.Raycaster().prepare(obj)
  assert.equal(check(c, obj, vec(0.1, 0.24, 1)).length, 1)
  for (let i = 1; i < raw.array.length; i += 5) raw.array[i] += 4
  raw.needsUpdate = true
  assert.equal(c.set(vec(4.1, 0.24, 1), vec(0, 0, -1)).intersectObject(obj).length, 1)
})

test('a flat list uses one world index across instance sets, separate meshes and repeated roots', () => {
  const parent = new R.Group(),
    root = new R.Group()
  parent.add(root)
  root.rotation.set(0.3, 0.8, 0.1)
  parent.scale.set(-1.25, 1, 0.61)
  parent.rotation.z = 0.2
  const source = R.plane(1, 1, 8, 8)
  const roots = [],
    rng = seed(9)
  const mat = new R.Mat4()
  for (let i = 0; i < 10; i++) {
    const g = i % 2 ? source : R.box(0.6, 0.8, 0.4)
    const node = i % 3 ? new R.Instances(g, paint(), 17) : new R.Mesh(g, paint())
    if (node.instanceMatrix)
      for (let k = 0; k < 17; k++)
        node.setMatrixAt(k, mat.makeTranslation((k % 5) - 2, Math.floor(k / 5) - 2, 0))
    node.position.z = i * 0.1
    root.add(node)
    roots.push(node)
  }
  roots.push(roots[2])
  const fast = new R.Raycaster().prepare(roots, false)
  assert.ok(fast.index.list(roots))
  const exhaustive = new R.Raycaster()
  exhaustive.indexed = false
  function compare(x = rng() * 5 - 2.5, y = rng() * 5 - 2.5) {
    const from = vec(x, y, 10),
      dir = vec(0, 0, -1)
    const a = fast.set(from, dir).intersectObjects(roots, false)
    const b = exhaustive.set(from, dir).intersectObjects(roots, false)
    assert.equal(a.length, b.length)
    for (let j = 0; j < a.length; j++) {
      assert.equal(a[j].object, b[j].object)
      assert.deepEqual(a[j], b[j])
    }
    return a.length
  }
  let n = 0
  for (let i = 0; i < 90; i++) n += compare()
  assert.ok(n > 100)
  assert.ok(fast.index.list(roots))
  roots[4].visible = false
  roots[5].layers.set(3)
  roots[8].material.side = 'back'
  source.setDrawRange(6, 12)
  compare(0, 0)
  assert.ok(fast.index.list(roots))
  for (const change of [
    () => parent.position.set(1, 0.1, 0.9),
    () => roots.reverse(),
    () => roots[2].setMatrixAt(1, mat.makeTranslation(0, 0, 3)),
    () => {
      roots[2].instanceMatrix.array = roots[2].instanceMatrix.array.slice()
    },
    () => (roots[2].count = 5),
    () => source.attributes.position.setXYZ(0, 20, 10, 3),
    () => {
      source.attributes.position.array = source.attributes.position.array.slice()
    },
    () => {
      roots[1] = new R.Mesh(source, paint())
    },
    () => roots.pop(),
  ]) {
    change()
    compare(0, 0)
    assert.equal(fast.index.list(roots), null)
    fast.prepare(roots, false)
    assert.ok(fast.index.list(roots))
    for (let j = 0; j < 6; j++) compare()
  }
  fast.clearIndex()
  assert.equal(fast.indexBytes, 0)
})

test('replacing a prepared list with a group recovers the linear path and recursive picking still traverses children', () => {
  const nodes = Array.from({ length: 5 }, () => new R.Instances(R.box(), paint(), 20))
  const caster = new R.Raycaster().prepare(nodes, false)
  assert.ok(caster.index.list(nodes))
  const group = new R.Group()
  group.add(nodes.pop())
  nodes.push(group)
  caster.set(vec(0.125, -0.25, 1), vec(0, 0, -1))
  assert.equal(caster.intersectObjects(nodes, false).length, 160)
  assert.equal(caster.intersectObjects(nodes, true).length, 200)
})
