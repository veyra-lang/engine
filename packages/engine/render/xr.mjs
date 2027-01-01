import { Perspective } from './scene.mjs'
import { Mat4 } from './math.mjs'

function clipRange(near, far) {
  if (!Number.isFinite(near) || !Number.isFinite(far) || !(near > 0 && near < far))
    throw RangeError('Use positive near and far planes in order.')
}
function matrix(input) {
  if (!input || input.length !== 16) throw RangeError('Expected an XR view matrix.')
  for (const n of input) if (!Number.isFinite(n)) throw RangeError('Non-finite XR matrix.')
  return input
}
// The caller owns the reference space and layer. This path also allows a
// headless host to test a view family without having to emulate a headset.
export function createXRView(
  renderer,
  scene,
  { origin = new Mat4(), near = 0.05, far = 500 } = {},
) {
  clipRange(near, far)
  if (typeof renderer?.getContext !== 'function' || !scene?.matrixWorld)
    throw TypeError('Use a WebGL 2 renderer and scene.')
  const gl = renderer.getContext(),
    views = []
  let count = 0,
    busy = false
  function draw(pose, layer) {
    if (busy) throw Error('Recursive XR drawing is unsupported.')
    count = 0
    if (!pose || renderer.lost || gl.isContextLost()) return 0
    if (renderer.disposed) throw Error('Renderer was disposed.')
    if (!Array.isArray(pose.views) || !pose.views.length || pose.views.length > 16)
      throw RangeError('Use one to sixteen XR views.')
    const framebuffer = layer?.framebuffer
    if (!framebuffer) throw TypeError('Provide an active XRWebGLLayer.')
    matrix(origin.elements)
    for (let i = 0; i < pose.views.length; i++) {
      const v = pose.views[i],
        rect = layer.getViewport(v)
      if (!rect) throw RangeError('Missing view rectangle.')
      const { x, y, width, height } = rect
      if (
        ![x, y, width, height, layer.framebufferWidth, layer.framebufferHeight].every(
          Number.isSafeInteger,
        ) ||
        x < 0 ||
        y < 0 ||
        width <= 0 ||
        height <= 0 ||
        x + width > layer.framebufferWidth ||
        y + height > layer.framebufferHeight
      )
        throw RangeError('XR viewport outside the layer.')
      const entry = (views[i] ??= { camera: new Perspective(60, 1, near, far), destination: {} })
      const { camera, destination } = entry
      camera.matrixAutoUpdate = false
      camera.matrix.fromArray(matrix(v.transform?.matrix)).premultiply(origin)
      camera.projectionMatrix.fromArray(matrix(v.projectionMatrix))
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      if (
        !camera.matrix.signedVolume() ||
        !camera.projectionMatrixInverse.elements.some(x => x !== 0)
      )
        throw RangeError('Singular XR view.')
      matrix(camera.projectionMatrixInverse.elements)
      camera.aspect = width / height
      camera.updateWorldMatrix(false, false)
      Object.assign(destination, { x, y, width, height })
    }
    const previous = renderer.getRenderTarget()
    const viewport = gl.getParameter(gl.VIEWPORT),
      scissor = gl.getParameter(gl.SCISSOR_BOX)
    const clipped = gl.isEnabled(gl.SCISSOR_TEST)
    const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),
      write = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
    busy = true
    try {
      renderer.setRenderTarget(null)
      gl.disable(gl.SCISSOR_TEST)
      for (let i = 0; i < pose.views.length; i++) {
        const { camera, destination } = views[i]
        destination.framebuffer = framebuffer
        try {
          renderer.draw(scene, camera, destination)
        } finally {
          destination.framebuffer = null
        }
        count++
      }
    } finally {
      busy = false
      renderer.setRenderTarget(previous)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, write)
      gl.viewport(...viewport)
      gl.scissor(...scissor)
      if (clipped) gl.enable(gl.SCISSOR_TEST)
      else gl.disable(gl.SCISSOR_TEST)
    }
    return count
  }
  return {
    origin,
    draw,
    get count() {
      return count
    },
  }
}
// Attach to a session provided by the application. Losing the viewer pose
// skips a frame. Ending the loop never ends a borrowed session implicitly.
export function followXR(renderer, scene, { session, layer, space, frame, error, ...options }) {
  if (!session?.requestAnimationFrame || !layer?.getViewport || !space)
    throw TypeError('Supply an XR session, projection layer and reference space.')
  const view = createXRView(renderer, scene, options)
  let stopped = false,
    handle
  function dispose() {
    if (stopped) return
    stopped = true
    session.removeEventListener('end', dispose)
    if (handle != null) session.cancelAnimationFrame(handle)
    handle = null
  }
  function next(time, xrFrame) {
    handle = null
    if (stopped) return
    try {
      const pose = xrFrame.getViewerPose(space)
      if (pose) frame?.(time, xrFrame, pose)
      if (stopped) return
      view.draw(pose, layer)
      if (!stopped) handle = session.requestAnimationFrame(next)
    } catch (e) {
      dispose()
      if (error) error(e)
      else throw e
    }
  }
  session.addEventListener('end', dispose)
  try {
    handle = session.requestAnimationFrame(next)
  } catch (e) {
    dispose()
    throw e
  }
  return {
    session,
    space,
    layer,
    view,
    dispose,
    get active() {
      return !stopped
    },
  }
}
// Call directly from a user gesture. Only immersive VR is requested.
export async function enterVR(
  renderer,
  scene,
  { near = 0.05, far = 500, scale = 1, frame, error, origin } = {},
) {
  clipRange(near, far)
  if (!Number.isFinite(scale) || scale < 0.25 || scale > 2)
    throw RangeError('Choose an XR resolution multiplier from 0.25 to 2.')
  const xr = globalThis.navigator?.xr
  if (!xr?.requestSession || typeof XRWebGLLayer === 'undefined')
    throw Error('WebXR is unavailable.')
  const gl = renderer.getContext()
  const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] })
  try {
    await gl.makeXRCompatible()
    const layer = new XRWebGLLayer(session, gl, {
      antialias: true,
      depth: true,
      framebufferScaleFactor: scale,
    })
    session.updateRenderState({ baseLayer: layer, depthNear: near, depthFar: far })
    const space = await session
      .requestReferenceSpace('local-floor')
      .catch(() => session.requestReferenceSpace('local'))
    const live = followXR(renderer, scene, {
      session,
      space,
      layer,
      near,
      far,
      origin,
      frame,
      error(e) {
        session.end().catch(() => {})
        if (error) error(e)
        else throw e
      },
    })
    return {
      session,
      space,
      layer,
      view: live.view,
      get active() {
        return live.active
      },
      async end() {
        if (!live.active) return
        live.dispose()
        await session.end()
      },
    }
  } catch (e) {
    await session.end().catch(() => {})
    throw e
  }
}
