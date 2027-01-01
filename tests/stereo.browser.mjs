import * as R from '@veyra-lang/engine/render'
import { createXRView, followXR } from '@veyra-lang/engine/render/xr'
const check = (v, text) => {
  if (!v) throw Error(text)
}
window.testStereo = () => {
  const r = new R.Renderer({ canvas: document.createElement('canvas') })
  r.setSize(64, 64)
  const gl = r.getContext(),
    scene = new R.Scene()
  const target = new R.Target(128, 64)
  const previous = new R.Target(48, 24)
  const eye = new R.Perspective(50, 1, 0.1, 12)
  const views = [-0.36, 0.36].map((x, i) => ({
    eye: i,
    transform: { matrix: new R.Mat4().makeTranslation(x, 0, 2).elements },
    projectionMatrix: eye.projectionMatrix.elements,
  }))
  const pose = { views }
  const red = new R.Mesh(R.box(0.32, 0.32, 0.32), new R.Flat({ color: 0xff0000 }))
  red.position.x = -0.36
  const green = new R.Mesh(red.geometry, new R.Flat({ color: 0x00ff00 }))
  green.position.x = 0.36
  const sun = new R.Sun()
  sun.position.set(4, 5, 3)
  sun.castShadow = red.castShadow = green.castShadow = true
  sun.shadow.mapSize.set(128, 128)
  r.shadowMap.enabled = true
  scene.add(red, green, sun)
  r.setRenderTarget(target)
  const layer = {
    framebuffer: gl.getParameter(gl.FRAMEBUFFER_BINDING),
    framebufferWidth: 128,
    framebufferHeight: 64,
    getViewport: v => ({ x: v.eye * 64, y: 0, width: 64, height: 64 }),
  }
  r.setRenderTarget(previous)
  gl.viewport(3, 4, 34, 15)
  gl.enable(gl.SCISSOR_TEST)
  gl.scissor(6, 9, 11, 7)
  const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING)
  const restore = () => {
    check(gl.getParameter(gl.FRAMEBUFFER_BINDING) === fb, 'wrong framebuffer')
    check(r.getRenderTarget() === previous, 'target not restored')
    check(gl.isEnabled(gl.SCISSOR_TEST), 'lost scissor')
    check(gl.getParameter(gl.SCISSOR_BOX).join() === '6,9,11,7', 'lost scissor rectangle')
    check(gl.getParameter(gl.VIEWPORT).join() === '3,4,34,15', 'lost viewport')
  }
  const family = createXRView(r, scene)
  check(family.draw(null, layer) === 0, 'tracking loss')
  check(family.draw(pose, layer) === 2, 'missing stereo')
  restore()
  const rgb = []
  for (const x of [32, 96]) {
    const pixel = new Uint8Array(4)
    r.readRenderTargetPixels(target, x, 32, 1, 1, pixel)
    rgb.push([...pixel.slice(0, 3)])
  }
  check(rgb[0].join() === '255,0,0' && rgb[1].join() === '0,255,0', 'unexpected eye output ' + rgb)
  gl.viewport(3, 4, 34, 15)
  const before = family.count
  let rejected = 0
  for (const bad of [
    [views[0], { ...views[1], eye: 2 }],
    [{ ...views[0], projectionMatrix: new Float32Array(16) }],
    [],
  ]) {
    try {
      family.draw({ views: bad }, layer)
    } catch {
      rejected++
    }
    restore()
  }
  check(rejected === 3, 'an invalid view was accepted')
  const bad = () => {
    throw Error('injected render error')
  }
  red.onBeforeRender = bad
  try {
    family.draw(pose, layer)
  } catch (e) {
    check(e.message === 'injected render error', 'wrong failure')
  }
  red.onBeforeRender = null
  restore()
  const fake = new EventTarget()
  let pending,
    seq = 0,
    frames = 0,
    failed
  fake.requestAnimationFrame = fn => {
    pending = fn
    return ++seq
  }
  fake.cancelAnimationFrame = index => {
    check(index === seq, 'wrong callback')
    pending = null
  }
  const space = {}
  const loop = followXR(r, scene, {
    session: fake,
    layer,
    space,
    frame: () => {
      frames++
    },
    error: e => (failed = e.message),
  })
  pending(10, {
    getViewerPose: s => {
      check(s === space, 'bad reference space')
      return null
    },
  })
  check(loop.view.count === 0 && frames === 0, 'tracking unavailable')
  pending(18, { getViewerPose: () => pose })
  check(loop.view.count === 2 && frames === 1, 'one update per stereo frame')
  fake.dispatchEvent(new Event('end'))
  check(!pending && !loop.active, 'end did not stop drawing')
  const interrupted = followXR(r, scene, {
    session: fake,
    layer,
    space,
    error: e => (failed = e.message),
  })
  pending(50, { getViewerPose: bad })
  check(failed === 'injected render error' && !interrupted.active, 'did not stop after exception')
  restore()
  check(gl.getError() === gl.NO_ERROR, 'WebGL error')
  gl.disable(gl.SCISSOR_TEST)
  r.setRenderTarget(null)
  for (const resource of [red.geometry, red.material, green.material, target, previous, sun.shadow])
    resource.dispose()
  r.dispose()
  return { views: before, rgb, rejected, frames }
}
