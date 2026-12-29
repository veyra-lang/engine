import * as R from '../../packages/engine/render/index.mjs'
import * as source from './sky.mjs'

// A tapered body with a forked tail and six sections on each wing.
// Position.y measures span and position.z is height above the spine.
// The vertex program bends the wrists, sweeps the tips and banks the body.
function starling() {
  const p = [],
    faces = []
  const vertex = (x, y, z) => {
    p.push(x, y, z)
    return p.length / 3 - 1
  }
  const rings = [
    [0.49, 0.0, 0.072],
    [0.38, 0.047, 0.067],
    [0.285, 0.085, 0.064],
    [0.17, 0.102, 0.016],
    [0.0, 0.11, 0.0],
    [-0.275, 0.057, -0.002],
    [-0.4, 0.035, 0.01],
  ]
  let rear
  for (const [x, r, z] of rings) {
    const row = []
    for (let i = 0; i < 6; i++)
      row.push(
        vertex(x, r * Math.sin((i * Math.PI) / 3), z + r * 0.87 * Math.cos((i * Math.PI) / 3)),
      )
    if (rear)
      for (let k = 0; k < 6; k++) {
        const n = (k + 1) % 6
        faces.push(rear[k], rear[n], row[k], row[k], rear[n], row[n])
      }
    rear = row
  }
  for (const sign of [-1, 1]) {
    let prior
    for (const [y, x1, x2, z] of [
      [0.02, 0.17, -0.25, 0.04],
      [0.245, 0.19, -0.236, 0.075],
      [0.45, 0.12, -0.22, 0.076],
      [0.57, 0.142, -0.18, 0.042],
      [0.716, 0.116, -0.161, 0.0],
      [0.955, 0.041, -0.033, -0.027],
      [1.04, -0.033, -0.044, -0.033],
    ]) {
      const edge = [vertex(x1, sign * y, z), vertex(x2, sign * y, z - 0.048)]
      if (prior) faces.push(prior[0], prior[1], edge[0], edge[0], prior[1], edge[1])
      prior = edge
    }
    faces.push(
      vertex(-0.25, sign * 0.044, 0.003),
      vertex(-0.68, sign * 0.14, 0.021),
      vertex(-0.55, 0.0, -0.013),
    )
  }
  return new R.Geometry({ positions: p, indices: faces })
}

function program(vertexShader, fragmentShader, fields, blend = false) {
  return new R.Program({
    vertexShader,
    fragmentShader,
    uniforms: Object.fromEntries(Object.entries(fields).map(([k, value]) => [k, { value }])),
    side: 'both',
    depthWrite: false,
    depthTest: false,
    transparent: blend,
  })
}
function add(world, geometry, material, order) {
  const node = new R.Mesh(geometry, material)
  node.renderOrder = order
  node.frustumCulled = false
  world.add(node)
  return node
}
async function picture(canvas) {
  if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({ type: 'image/png' })
  return new Promise((ok, fail) =>
    canvas.toBlob(blob => (blob ? ok(blob) : fail(Error('Frame export failed.'))), 'image/png'),
  )
}
function fingerprint(data, n) {
  const values = new DataView(data.buffer, data.byteOffset, data.byteLength)
  let id = 2166136261
  for (let k = 0; k < 8 * n; k++) id = Math.imul(id ^ values.getUint32(k * 4, true), 16777619)
  return id >>> 0
}

export function createLake(
  canvas,
  { flock, offset, count, seed, quality = 'auto', inspect = false },
) {
  const e = new WebAssembly.Instance(flock, { math: Math }).exports
  if (!e.reset(count, seed)) throw Error('Choose a flock size from 1 to 8192.')
  const attributes = new Float32Array(e.memory.buffer, offset, 8192 * 8)
  const renderer = new R.Renderer({ canvas, antialias: true, preserveDrawingBuffer: false })
  const gl = renderer.getContext()
  const profile = new R.DisplayQuality({ gl, mode: quality, target: 60, maxPixels: 7864320 })
  const world = new R.Scene()
  const landscape = new R.Scene()
  const horizon = new R.Target(1, 1, { depthBuffer: false })
  const camera = new R.Orthographic(-1, 1, 1, -1, 0.1, 3)
  camera.position.z = 1
  const screen = R.plane(2, 2)
  const geometry = starling()
  const stream = new R.InstanceBuffer(attributes, 8).setUsage(R.DynamicDrawUsage)
  geometry.setAttribute('route', stream.field(4, 0))
  geometry.setAttribute('motion', stream.field(4, 4))
  const hills = program(source.screen, source.landscape, { aspect: 1, light: 1 })
  const lake = program(source.screen, source.water, {
    aspect: 1,
    light: 1,
    elapsed: 0,
    dawn: horizon.texture,
  })
  const birds = program(source.flight, source.plumage, { aspect: 1, light: 1, scale: 1, mirror: 0 })
  const reflection = program(
    source.flight,
    source.plumage,
    { aspect: 1, light: 1, scale: 1, mirror: 1 },
    true,
  )
  add(landscape, screen, hills, 0)
  add(world, screen, lake, -1)
  add(world, geometry, birds, 0)
  const mirrored = add(world, geometry, reflection, 1)
  let backdrop = -1
  const refresh = () => {
    backdrop = -1
  }
  canvas.addEventListener('webglcontextrestored', refresh)
  const resize = (w, h, ratio, light) => {
    const changed = profile.resize(w, h, ratio)
    if (!changed && backdrop === light) return
    const aspect = w / h
    const size = Math.max(1, Math.min(1.48, 740 / h))
    renderer.setSize(profile.width, profile.height, false)
    horizon.setSize(profile.width, profile.height)
    for (const material of [birds, reflection, hills, lake]) {
      material.uniforms.aspect.value = aspect
      material.uniforms.light.value = light
    }
    for (const material of [birds, reflection]) material.uniforms.scale.value = size
    renderer.setRenderTarget(horizon)
    renderer.render(landscape, camera)
    renderer.setRenderTarget(null)
    backdrop = light
  }
  return {
    frame({
      w,
      h,
      ratio,
      light,
      now,
      x = 0.5,
      y = 0.35,
      action = 0,
      steps = 0,
      restart = null,
      snapshot = false,
      mode = null,
      paused = false,
    }) {
      if (gl.isContextLost()) return { lost: true }
      if (mode) profile.setMode(mode)
      if (restart) {
        if (!e.reset(restart.count, restart.seed)) throw Error('Invalid population')
        count = restart.count
        profile.reset()
      }
      if (steps && !e.fly(steps, x, y, action)) throw Error('Check the flight controls.')
      resize(w, h, ratio, light)
      profile.begin(now, !paused)
      if (steps || restart) {
        stream.addUpdateRange(0, count * 8)
        stream.needsUpdate = true
      }
      geometry.instanceCount = count
      lake.uniforms.elapsed.value = e.clock.value
      mirrored.visible = profile.shadows !== 'off'
      renderer.render(world, camera)
      profile.end()
      const report = {
        tick: e.tick.value,
        birds: count,
        centre: [e.centreX.value, e.centreY.value],
        spread: e.spread.value,
        width: profile.width,
        height: profile.height,
        pressure: profile.pressure,
        gpu: profile.gpu,
        reflections: mirrored.visible,
      }
      if (inspect) {
        report.digest = fingerprint(attributes, count)
        report.error = gl.getError()
        report.calls = renderer.info.render.calls
        report.device = canvas.constructor.name
      }
      if (snapshot) return picture(canvas).then(image => ({ ...report, image }))
      return report
    },
    dispose() {
      canvas.removeEventListener('webglcontextrestored', refresh)
      profile.dispose()
      for (const entry of [horizon, hills, lake, birds, reflection, screen, geometry, stream])
        entry.dispose()
      renderer.dispose()
    },
  }
}
