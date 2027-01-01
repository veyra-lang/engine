import assert from 'node:assert/strict'
import test from 'node:test'
import { Perspective, Orthographic, Vec3, Scene, Group } from '@veyra-lang/engine/render'
import { captureExposure, focusDepth } from '@veyra-lang/engine/optics'

const viewFor = (capture, width = 1) => ({
  canvas: { width, height: 1 },
  capture,
  backend: 'webgl2',
})
const mono = (v = 0) => ({ pixels: Uint8Array.of(v, v, v, 255), width: 1, height: 1 })

test('a decentered shutter preserves the plane of focus under parent, roll and crop', async () => {
  const scene = new Scene(),
    rig = new Group(),
    camera = new Perspective(30, 1.1, 0.5, 35)
  rig.position.set(11, -2, 1)
  rig.rotation.set(0.6, -0.2, 1)
  rig.add(camera)
  camera.setViewOffset(1500, 800, 130, 200, 720, 333)
  camera.position.set(1, 2, -1)
  camera.rotateZ(0.43)
  camera.layers.mask = 13
  const point = new Group()
  camera.add(point)
  point.position.set(0.71, 0.29, -6)
  const f = focusDepth(camera, point)
  assert.ok(Math.abs(f - 6) < 1e-5)
  assert.ok(Math.abs(focusDepth(camera, point.getWorldPosition()) - 6) < 1e-5)
  assert.throws(() => focusDepth(camera, camera.localToWorld(new Vec3(0, 0, 3))), /front/)
  const world = camera.matrixWorld.clone(),
    projection = camera.projectionMatrix.clone()
  const focus = point.getWorldPosition().project(camera)
  const scatter = camera.localToWorld(new Vec3(0.5, 0, -2))
  const still = scatter.clone().project(camera)
  for (const samples of [1, 2, 7, 16, 31, 128, 256]) {
    let x = 0,
      y = 0,
      near = 0,
      n = 0,
      secondMoment = 0
    const radius = samples === 1 ? 0 : 0.7
    const result = await captureExposure(
      viewFor((s, eye) => {
        const here = point.getWorldPosition().project(eye)
        assert.ok(here.distanceTo(focus) < 0.000004)
        assert.equal(eye.layers.mask, 13)
        assert.ok(here.clone().unproject(eye).distanceTo(point.getWorldPosition()) < 0.00003)
        assert.equal(s, scene)
        const local = camera.worldToLocal(eye.getWorldPosition())
        assert.ok(Math.abs(local.z) < 0.000003)
        assert.ok(local.length() <= radius + 0.000003)
        secondMoment += local.lengthSq()
        x += local.x
        y += local.y
        near += scatter.clone().project(eye).distanceTo(still)
        return mono(n++ % 256)
      }),
      scene,
      camera,
      { samples, focusDistance: f, lensRadius: radius },
    )
    assert.equal(result.samples, samples)
    assert.equal(n, samples)
    assert.ok(Math.hypot(x, y) / n < 0.000005)
    if (samples > 1) {
      assert.ok(near / n > 0.08)
      assert.ok(Math.abs(secondMoment / n - 0.5 * radius * radius) < 0.008)
    }
    assert.deepEqual(camera.matrixWorld.elements, world.elements)
    assert.deepEqual(camera.projectionMatrix.elements, projection.elements)
  }
})

test('sample each time bin once, accumulate in linear light and restore the reference pose', async () => {
  const times = [],
    progress = []
  const camera = new Perspective()
  const v = viewFor(() => mono(times.at(-1) >= 2.5 ? 255 : 0))
  const image = await captureExposure(v, new Scene(), camera, {
    samples: 16,
    seconds: 3,
    shutterSeconds: 1,
    pose: async t => {
      times.push(t)
    },
    onProgress: (done, total) => progress.push([done, total]),
  })
  assert.equal(times.pop(), 3)
  assert.deepEqual(
    times.sort((a, b) => a - b),
    Array.from({ length: 16 }, (_, i) => 2 + (i + 0.5) / 16),
  )
  assert.deepEqual([...image.pixels], [188, 188, 188, 255])
  assert.deepEqual(
    progress,
    Array.from({ length: 16 }, (_, i) => [i + 1, 16]),
  )
  const all = Uint8Array.from({ length: 1024 }, (_, i) => (i % 4 === 3 ? 255 : i >> 2))
  const flat = await captureExposure(
    viewFor(() => ({ pixels: all, width: 256, height: 1 }), 256),
    new Scene(),
    camera,
    { samples: 256 },
  )
  assert.deepEqual(flat.pixels, all)
  assert.equal(flat.bytes, 256 * 20 + 66048)
})

test('exposure validation, loss, cancellation and concurrent requests are bounded', async () => {
  const scene = new Scene(),
    camera = new Perspective()
  let calls = 0
  const v = viewFor(() => {
    calls++
    return mono()
  })
  const shoot = options => captureExposure(v, scene, camera, options)
  for (const bad of [
    { samples: 1.5 },
    { samples: 0 },
    { samples: 257 },
    { samples: 1, lensRadius: 3 },
    { byteBudget: 10 },
    { lensRadius: Infinity },
    { focusDistance: -1 },
    { shutterSeconds: NaN },
    { seconds: Infinity },
    { shutterSeconds: 1 },
    { onProgress: true },
  ]) {
    await assert.rejects(shoot(bad))
  }
  await assert.rejects(captureExposure(v, scene, new Orthographic()), /perspective/)
  assert.equal(calls, 0)
  const abort = new AbortController(),
    posed = []
  const during = shoot({
    seconds: 2,
    shutterSeconds: 2,
    signal: abort.signal,
    pose: t => posed.push(t),
    onProgress: n => {
      if (n === 3) abort.abort()
    },
  })
  await assert.rejects(shoot({}), /running/)
  await assert.rejects(during, { name: 'AbortError' })
  assert.equal(calls, 3)
  assert.equal(posed.at(-1), 2)
  await assert.rejects(shoot({ signal: abort.signal }), { name: 'AbortError' })
  assert.equal(calls, 3)
  await assert.rejects(shoot({ onProgress: () => v.canvas.width++ }), /surface changed/)
  v.canvas.width = 1
  await assert.rejects(shoot({ onProgress: () => (v.backend = 'webgpu') }), /surface changed/)
  const seen = []
  await assert.rejects(
    shoot({
      pose(t) {
        seen.push(t)
        if (t < 2) throw Error('Time')
      },
      seconds: 2,
      shutterSeconds: 2,
    }),
    /Time/,
  )
  assert.equal(seen.at(-1), 2)
  v.capture = () => mono()
  await shoot({ samples: 1 })
  v.capture = () => ({ width: 2, height: 1, pixels: new Uint8Array(8) })
  await assert.rejects(shoot({ samples: 1 }), /RGBA/)
  camera.scale.x = 0
  await assert.rejects(shoot({ samples: 1 }), /invertible/)
})
