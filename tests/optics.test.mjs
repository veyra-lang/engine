import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '@veyra-lang/engine/render'
import { reflectedCamera } from '../packages/engine/lighting/surfaces.mjs'
import { motionLayer } from '../packages/engine/lighting/motion.mjs'

test('Tilted planar mirrors preserve the screen rays and clip only the back half space under a cropped camera', () => {
  let seed = 45
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5
  for (let i = 0; i < 256; i++) {
    const n = new R.Vec3(rnd(), rnd(), rnd()).normalize(),
      anchor = new R.Vec3(rnd() * 6, rnd() * 6, rnd() * 6)
    const normal = n.clone().multiplyScalar(i % 2 ? -6 : 2.5)
    const plane = new R.Plane().setFromNormalAndCoplanarPoint(normal, anchor)
    const mirror = new R.Perspective(),
      matrix = new R.Mat4(),
      camera = new R.Perspective(50, 1.5, 0.1, 100)
    if (i % 3 === 0) camera.setViewOffset(1440, 900, 120, 45, 1111, 783)
    camera.position
      .copy(anchor)
      .addScaledVector(n, 5)
      .add(new R.Vec3(rnd(), rnd(), rnd()))
    camera.lookAt(anchor)
    camera.rotateZ(rnd())
    camera.updateMatrixWorld()
    assert.equal(reflectedCamera(camera, mirror, plane, matrix), mirror)
    const eye = camera.position
      .clone()
      .addScaledVector(n, -2 * camera.position.clone().sub(anchor).dot(n))
    assert.ok(eye.distanceTo(mirror.position) < 2e-5)
    for (let j = 0; j < 8; j++) {
      const point = new R.Vec3(rnd(), rnd(), rnd()).cross(n).add(anchor)
      const should = point.clone().project(camera)
      const got = point.clone().applyMatrix4(matrix)
      assert.ok(Math.abs(got.x + should.x) < 0.00003 && Math.abs(got.y - should.y) < 0.00003)
      assert.ok(point.clone().addScaledVector(n, 0.1).applyMatrix4(matrix).z >= -1)
      assert.ok(point.clone().addScaledVector(n, -0.1).applyMatrix4(matrix).z < -1)
    }
  }
  const camera = new R.Perspective()
  camera.updateMatrixWorld()
  assert.equal(reflectedCamera(camera, new R.Perspective(), 0, new R.Mat4()), null)
})
test('Motion history is budgeted before tracking and releases only the private temporal streams', () => {
  const source = new R.Scene(),
    group = new R.Group(),
    geometry = R.box(),
    material = new R.Flat()
  const a = new R.Instances(geometry, material, 2),
    b = new R.Mesh(geometry, material)
  source.add(group)
  group.add(a, b)
  const positions = geometry.attributes.position.array
  const total = 128 + 2 * positions.byteLength
  const small = motionLayer(source, total - 1)
  assert.throws(() => small.track(group, { vertices: true }), /budget/)
  assert.equal(small.bytes, 0)
  const full = motionLayer(source, total)
  full.track(group, { vertices: true })
  full.track(group, { vertices: true })
  assert.equal(full.bytes, total)
  full.capture(new R.Mat4())
  let shared = 0
  geometry.listen(() => shared++)
  material.listen(() => shared++)
  a.instanceMatrix.listen(() => shared++)
  full.untrack(group)
  assert.equal(full.bytes, 0)
  assert.equal(shared, 0)
  full.track(a)
  assert.equal(full.bytes, 128)
  a.dispose()
  assert.equal(full.bytes, 0)
  assert.equal(shared, 1)
  full.dispose()
  assert.equal(geometry.attributes.position.array, positions)
})
