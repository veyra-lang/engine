import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as R from '@veyra-lang/engine/render'
import { compileWheel } from '../web/wheel/compile.mjs'
import { machine } from '../web/wheel/runtime.mjs'
import { visibility } from '../web/wheel/visible.mjs'
import { filmLens } from '../web/wheel/lens.mjs'

const vm = machine(compileWheel())
vm.start(5)

test('shifted and centred views keep exactly the sphere rows inside the four image planes', () => {
  // Extract planes independently from clip coordinates. Include objects beyond
  // world Z = far that are still inside the oblique camera's depth budget.
  const scene = new R.Group(),
    camera = new R.Perspective(66, 2.15, 0.05, 182)
  camera.position.set(-2.2, 1.89, 2.7)
  camera.lookAt(3, 0.2, -2.35)
  camera.rotateZ(0.126)
  camera.updateMatrixWorld()
  const points = []
  for (const z of [-43.7, -17, -2.8, 3.2])
    for (let y = -10; y <= 10; y++)
      for (let x = -17; x <= 17; x++)
        points.push(
          new R.Vec3((x * Math.abs(z)) / 6, (y * Math.abs(z)) / 7, z).applyMatrix4(
            camera.matrixWorld,
          ),
        )
  const mesh = new R.Instances(R.box(0.68, 0.68, 0.68), new R.Flat(), points.length)
  const m = new R.Mat4(),
    tint = new R.RGB()
  for (const [i, p] of points.entries()) {
    mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z))
    mesh.setColorAt(i, tint.set(i * 713))
  }
  scene.add(mesh)
  const stream = visibility(scene, vm)
  let diagonal = 0,
    rejected = 0
  for (const [dx, dy, w, h] of [
    [-0.172, -0.017, 1, 1],
    [0, 0.234, 1, 1],
    [0.29, -0.17, 0.77, 0.91],
    [0, 0, 1, 1],
  ]) {
    camera.setViewOffset(1, 1, dx, dy, w, h)
    camera.aspect = 2.15
    camera.updateProjectionMatrix()
    stream.draw(camera, { pressure: 0, height: 2048 }, 45)
    const p = new R.Mat4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ).elements
    const planes = [0, 1].flatMap(k =>
      [-1, 1].map(s => [0, 4, 8, 12].map(i => p[i + 3] + s * p[i + k])),
    )
    const wanted = []
    for (const [i, point] of points.entries()) {
      const r = vm.a.object.r[i]
      const inside = planes.every(
        ([a, b, c, d]) => a * point.x + b * point.y + c * point.z + d >= -r * Math.hypot(a, b, c),
      )
      if (!inside) {
        rejected++
        continue
      }
      if (Math.abs(point.z - camera.position.z) > 45 + r) diagonal++
      wanted.push(i)
    }
    assert.deepEqual([...vm.a.shown.id.subarray(0, mesh.count)], wanted)
    const version = mesh.instanceMatrix.version
    stream.draw(camera, { pressure: 0, height: 2048 }, 45)
    assert.equal(mesh.instanceMatrix.version, version, 'Static transforms should not be reuploaded')
  }
  assert.ok(diagonal > 0 && rejected > 5000)
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('the film curve, depth reconstruction and sunlight survive every adaptive step', () => {
  const camera = new R.Perspective(51, 1.7, 0.05, 182)
  camera.setViewOffset(1727, 1017, -297, -17, 1727, 1017)
  const world = new R.Scene()
  world.fog = { far: 59 }
  for (const high of [false, true]) {
    const targets = [],
      passes = []
    const gpu = {
      getContext: () => ({ getExtension: () => high }),
      info: { reset() {} },
      setRenderTarget(buffer) {
        if (buffer) targets.push(buffer.texture.type)
      },
      render(scene) {
        if (scene === world) return
        const { uniforms: u, defines } = scene.children[0].material
        assert.equal(defines.BEAMS, 1)
        const p = camera.projectionMatrix.elements
        assert.ok(
          Math.abs(u.ray.value.x * p[0] - 1) < 1e-6 && Math.abs(u.ray.value.y * p[5] - 1) < 1e-6,
        )
        assert.equal(u.rayOffset.value.x, p[8])
        assert.equal(u.rayOffset.value.y, p[9])
        assert.ok(u.steps.value >= 3 && u.beamSteps.value >= 4)
        passes.push(u.density.value)
      },
    }
    const lens = filmLens(gpu)
    const shadow = { map: { depthTexture: {} }, matrix: new R.Mat4() }
    for (const pressure of [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]) {
      const quality = { pressure, width: 3454 - 340 * pressure, height: 2034 - 196 * pressure }
      lens.shoot(world, camera, quality, 5, true, 4, shadow, 5)
    }
    assert.deepEqual(targets, Array(11).fill(high ? 'half' : 'byte'))
    assert.equal(passes.length, 11)
    assert.ok(passes[0] > 0 && passes.every(n => n === passes[0]))
    lens.dispose()
  }
})

test('a rejected floating-point or multisample target retains the film pass on byte storage', () => {
  const seen = [],
    draws = []
  const gpu = {
    info: { reset() {} },
    getContext: () => ({ getExtension: () => ({}) }),
    setRenderTarget(buffer) {
      if (!buffer) return
      const { type } = buffer.texture
      seen.push([type, buffer.samples])
      if (buffer.samples || type === 'half') throw Error('Unsupported attachment')
    },
    render(scene) {
      draws.push(scene)
    },
  }
  const lens = filmLens(gpu),
    world = new R.Scene()
  const camera = new R.Perspective(51, 1.7, 0.05, 182)
  for (const pressure of [0, 5, 0])
    lens.shoot(world, camera, { width: 980, height: 600, pressure }, 5, true, 0, null, 1)
  assert.deepEqual(seen, [
    ['half', 4],
    ['half', 0],
    ['byte', 0],
    ['byte', 0],
    ['byte', 0],
  ])
  assert.equal(draws.length, 6)
  assert.equal(draws.filter(s => s === world).length, 3)
  lens.dispose()
})
