// Offline shutter integration on top of SceneRenderer.capture. Unlike an image
// filter, each sample performs a complete visibility test from a new eye.
import { Perspective, Node, Vec3 } from '../render/index.mjs'
import { apertures } from './apertures.mjs'

const running = new WeakSet()
let decode, encode
function colourTables() {
  if (decode) return
  decode = Uint16Array.from({ length: 256 }, (_, i) => {
    const v = i / 255
    return Math.round(65535 * (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
  })
  encode = Uint8Array.from({ length: 65536 }, (_, i) => {
    const v = i / 65535
    return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055))
  })
}

export function focusDepth(camera, target) {
  if (!(camera instanceof Perspective)) throw TypeError('Use a perspective camera.')
  const p = new Vec3()
  if (target instanceof Node) target.getWorldPosition(p)
  else if (target instanceof Vec3) p.copy(target)
  else throw TypeError('Choose a world point or scene node.')
  camera.updateWorldMatrix(true, false)
  const z = -p.applyMatrix4(camera.matrixWorldInverse).z
  if (!(z > 0 && Number.isFinite(z))) throw RangeError('Focus on a point in front of the camera.')
  return z
}

// Use precomputed circular quadrature at common quality levels.
// A paired spiral keeps the remaining sample counts centred.
// Distribute exposure times across the entire shutter independently of
// the order of the radii. This avoids an expanding iris on moving objects.
function sequence(samples) {
  const fitted = apertures[samples]
  let step = Math.max(1, Math.round(samples * 0.23606798))
  function gcd(a, b) {
    return b ? gcd(b, a % b) : a
  }
  while (gcd(samples, step) !== 1) step++
  const pairs = samples >> 1
  return Array.from({ length: samples }, (_, i) => {
    const time = (((i * step) % samples) + 0.5) / samples
    if (fitted) return { x: fitted[2 * i] / 32761, y: fitted[2 * i + 1] / 32761, t: time }
    const j = i >> 1
    const r = j === pairs ? 0 : Math.sqrt((2 * j + 1 + (samples % 2)) / samples) * (i % 2 ? -1 : 1)
    // Each pair spans the full diameter, so use a golden step modulo pi.
    const a = j * 1.1999816148643265 + 0.41
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, t: time }
  })
}

function lensCamera(eye, camera, depth, x, y) {
  camera.updateWorldMatrix(true, false)
  const w = camera.matrixWorld.elements
  eye.matrixAutoUpdate = false
  eye.layers.mask = camera.layers.mask
  eye.near = camera.near
  eye.far = camera.far
  eye.zoom = camera.zoom
  eye.aspect = camera.aspect
  eye.fov = camera.fov
  eye.view = camera.view ? { ...camera.view } : null
  eye.up.copy(camera.up)
  eye.matrix
    .copy(camera.matrixWorld)
    .setPosition(
      w[12] + x * w[0] + y * w[4],
      w[13] + x * w[1] + y * w[5],
      w[14] + x * w[2] + y * w[6],
    )
  eye.matrix.decompose(eye.position, eye.quaternion, eye.scale)
  eye.updateMatrixWorld()
  const p = eye.projectionMatrix.copy(camera.projectionMatrix).elements
  // Intersect the original ray with the focal plane. Adjust its slope
  // instead of rotating the camera, which would introduce vertical parallax.
  p[8] -= (p[0] * x) / depth
  p[9] -= (p[5] * y) / depth
  if (
    !p.every(Number.isFinite) ||
    !eye.matrixWorld.elements.every(Number.isFinite) ||
    !eye.matrix.signedVolume()
  )
    throw RangeError('The lens needs a finite projection and an invertible transform.')
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
  return eye
}

function check(signal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException('Exposure cancelled.', 'AbortError')
}
function validate(width, height, budget) {
  const n = width * height
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    !Number.isSafeInteger(n) ||
    n > 16777216
  )
    throw RangeError('Use a positive capture area up to 16,777,216 pixels.')
  // Sum of 3 channels, one readback and one result, plus shared tables.
  const bytes = n * 20 + 66048
  if (!Number.isSafeInteger(budget) || budget < bytes)
    throw RangeError('Exposure exceeds the pixel buffer budget.')
  return bytes
}

export async function captureExposure(
  view,
  scene,
  camera,
  {
    samples = 32,
    focusDistance = 5,
    lensRadius = 0,
    seconds = 0,
    shutterSeconds = 0,
    pose,
    signal,
    onProgress,
    byteBudget = 192 * 1024 * 1024,
  } = {},
) {
  if (
    typeof view?.capture !== 'function' ||
    !view.canvas ||
    !(camera instanceof Perspective) ||
    !(scene instanceof Node)
  )
    throw TypeError('Choose a scene renderer, scene and perspective camera.')
  if (running.has(view)) throw Error('An exposure is already running on this renderer.')
  if (!Number.isSafeInteger(samples) || samples < 1 || samples > 256)
    throw RangeError('Choose between 1 and 256 exposure samples.')
  if (
    !Number.isFinite(focusDistance) ||
    focusDistance <= 0 ||
    !Number.isFinite(lensRadius) ||
    lensRadius < 0
  )
    throw RangeError('Use positive focus depth and nonnegative lens radius.')
  if (
    !Number.isFinite(seconds) ||
    !Number.isFinite(shutterSeconds) ||
    shutterSeconds < 0 ||
    !Number.isFinite(seconds - shutterSeconds)
  )
    throw RangeError('Use finite time and a nonnegative shutter interval.')
  if (
    (pose !== undefined && typeof pose !== 'function') ||
    (onProgress !== undefined && typeof onProgress !== 'function')
  )
    throw TypeError('Expected functions for pose and progress.')
  if (shutterSeconds > 0 && !pose)
    throw TypeError('A moving shutter requires an absolute-time pose function.')
  if (samples === 1 && (lensRadius > 0 || shutterSeconds > 0))
    throw RangeError('Use at least two samples for a nonzero aperture or shutter.')
  check(signal)
  const { canvas, backend } = view
  const { width, height } = canvas
  const bytes = validate(width, height, byteBudget)
  function stable() {
    check(signal)
    if (
      canvas !== view.canvas ||
      backend !== view.backend ||
      canvas.width !== width ||
      canvas.height !== height
    )
      throw Error('The graphics surface changed during exposure.')
  }
  const steps = sequence(samples)
  const eye = new Perspective()
  const sum = new Uint32Array(3 * width * height)
  colourTables()
  let last = performance.now(),
    posed = false
  running.add(view)
  try {
    for (let i = 0; i < steps.length; i++) {
      stable()
      const { x, y, t } = steps[i]
      if (pose) {
        posed = true
        await pose(seconds - (1 - t) * shutterSeconds)
        stable()
      }
      const read = await view.capture(
        scene,
        lensCamera(eye, camera, focusDistance, x * lensRadius, y * lensRadius),
      )
      stable()
      const raw = read.pixels
      if (
        !(raw instanceof Uint8Array) ||
        read.width !== width ||
        read.height !== height ||
        raw.length !== width * height * 4
      )
        throw Error('Inconsistent RGBA8 capture.')
      // SceneRenderer presents an opaque display surface. Average in linear
      // light, including uncovered fragments. Do not average encoded colours.
      for (let k = 0, j = 0; k < raw.length; k += 4) {
        sum[j++] += decode[raw[k]]
        sum[j++] += decode[raw[k + 1]]
        sum[j++] += decode[raw[k + 2]]
      }
      onProgress?.(i + 1, samples)
      if (i + 1 < samples && performance.now() - last >= 12) {
        await new Promise(resolve => setTimeout(resolve, 0))
        last = performance.now()
      }
    }
    stable()
    const pixels = new Uint8Array(width * height * 4)
    for (let i = 0, j = 0; i < pixels.length; i += 4) {
      pixels[i] = encode[Math.round(sum[j++] / samples)]
      pixels[i + 1] = encode[Math.round(sum[j++] / samples)]
      pixels[i + 2] = encode[Math.round(sum[j++] / samples)]
      pixels[i + 3] = 255
    }
    return { pixels, width, height, samples, bytes, backend }
  } finally {
    try {
      if (posed) await pose(seconds)
    } finally {
      running.delete(view)
    }
  }
}
