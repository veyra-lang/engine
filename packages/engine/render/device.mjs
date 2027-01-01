import { bindEffects, disposeEffects, drawEffects, effectBytes } from './effects.mjs'
import { Frame } from './frame.mjs'
import { DeviceTimer } from './device-timer.mjs'
import { RGB, Vec3 } from './math.mjs'
import { Renderer } from './renderer.mjs'
import { DeviceBuffers, vertexBuffers } from './device-buffers.mjs'
import { DeviceTextures, supportsMap } from './device-textures.mjs'
import { MaterialMaps, slots } from './device-materials.mjs'
import { SunMap } from './device-shadows.mjs'
import { GraphSurfaces } from './device-graphs.mjs'
import { surfaceKernels } from './surface-kernels.mjs'
import { shader } from './device-shader.mjs'

const commonBytes = 672,
  drawBytes = 144
const kind = { flat: 0, diffuse: 1, standard: 2 }
const mixes = {
  alpha: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
  add: { srcFactor: 'src-alpha', dstFactor: 'one' },
  multiply: { srcFactor: 'dst', dstFactor: 'zero' },
}
const sides = ['front', 'back', 'both']
const shaderBlend = m => (m.blending === 'alpha' && !m.transparent ? 'none' : m.blending)
class NeedsGL extends Error {}
function checkPaint(m, limit) {
  const graph = m.patch && surfaceKernels.get(m.patch)
  if (
    !Object.hasOwn(kind, m.kind) ||
    (m.patch && !graph) ||
    m.polygonOffset ||
    !['alpha', 'none', 'add', 'multiply'].includes(m.blending) ||
    (m.shadowSide != null && !sides.includes(m.shadowSide)) ||
    Object.keys(m.uniforms).length !== (graph?.count ?? 0)
  )
    throw new NeedsGL('This draw uses a WebGL material, primitive, hook or render state.')
  if (slots.some(key => !supportsMap(m[key], limit)))
    throw new NeedsGL('This texture format requires WebGL.')
  if (!sides.includes(m.side)) throw new NeedsGL('Unsupported material side.')
}
function checkGeometry(g, limit) {
  const { position: p, normal: n, color: c } = g.attributes
  if (
    !p ||
    g.instanceCount !== undefined ||
    p.count * 56 > limit ||
    (g.index?.count ?? 0) * 4 > limit
  )
    throw new NeedsGL('This geometry needs a different vertex layout or exceeds the buffer limit.')
  for (const attr of [p, n, c]) {
    if (
      attr &&
      (attr.divisor ||
        (attr.itemSize !== 3 && !(attr === c && attr.itemSize === 4)) ||
        attr.count !== p.count ||
        !(attr.array instanceof Float32Array))
    )
      throw new NeedsGL('This geometry uses a different vertex layout.')
  }
  for (const uv of [g.attributes.uv, g.attributes.uv1])
    if (
      uv &&
      (uv.itemSize !== 2 ||
        uv.divisor ||
        uv.count !== p.count ||
        !(uv.array instanceof Float32Array))
    )
      throw new NeedsGL('These texture coordinates need a WebGL layout.')
}
function clearColor(color) {
  const hex = color.getHex()
  return [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, 1]
}
function lightData(out, at, light) {
  light.color.toArray(out, at)
  for (let i = 0; i < 3; i++) out[at + i] *= light.intensity
}
function addAmbient(out, at, color, weight) {
  out[at] += color.r * weight
  out[at + 1] += color.g * weight
  out[at + 2] += color.b * weight
}
function packFrame(out, scene, camera, lights) {
  out.fill(0)
  out.set(camera.projectionMatrix.elements)
  // Reverse-Z for the main depth32float pass. Transform the projection row
  // before multiplying by eye coordinates, to avoid subtracting two large
  // nearly identical distances per vertex. Leave the GL camera untouched.
  for (let i = 2; i < 16; i += 4) out[i] = (out[i + 1] - out[i]) * 0.5
  out.set(camera.matrixWorldInverse.elements, 16)
  const p = new Vec3(),
    aim = new Vec3()
  p.setFromMatrixPosition(camera.matrixWorld).toArray(out, 32)
  if (scene.fog) {
    const f = scene.fog
    f.color.toArray(out, 44)
    out[48] = f.near ?? 0
    out[49] = f.far ?? 0
    out[50] = f.density ?? 0
  }
  let suns = 0,
    lamps = 0
  for (const lamp of lights) {
    if (!lamp.layers.test(camera.layers)) continue
    if (lamp.light === 'sun') {
      if (suns >= 4) continue
      const start = 52 + 8 * suns++
      p.setFromMatrixPosition(lamp.matrixWorld)
        .sub(lamp.target.getWorldPosition(aim))
        .normalize()
        .toArray(out, start)
      lightData(out, start + 4, lamp)
    } else if (lamp.light === 'point') {
      if (lamps >= 8) continue
      const start = 84 + 8 * lamps++
      p.setFromMatrixPosition(lamp.matrixWorld).toArray(out, start)
      out[start + 3] = lamp.distance
      lightData(out, start + 4, lamp)
      out[start + 7] = lamp.decay
    } else {
      addAmbient(out, 36, lamp.color, lamp.intensity)
      addAmbient(out, 40, lamp.groundColor ?? lamp.color, lamp.intensity)
    }
  }
  out[39] = suns
  out[43] = lamps
}
function packDraw(out, k, node, m) {
  out.set(node.matrixWorld.elements, k)
  m.color.toArray(out, k + 16)
  out[k + 19] = m.opacity
  m.emissive.toArray(out, k + 20)
  for (let i = 20; i < 23; i++) out[k + i] *= m.emissiveIntensity
  out[k + 23] = +node.receiveShadow
  out[k + 24] = kind[m.kind]
  out[k + 25] = m.roughness
  out[k + 26] = m.metalness
  out[k + 27] = +m.fog
  out[k + 28] = +m.vertexColors
  out[k + 29] = m.alphaTest
  out[k + 30] = +m.flatShading
  out[k + 32] = m.normalScale.x
  out[k + 33] = m.normalScale.y
  out[k + 34] = m.aoMapIntensity
}

async function webgpu(canvas, color, onFault, { shadows, antialias, profile, effects }) {
  const gpu = navigator.gpu
  if (!gpu) throw Error('WebGPU is unavailable on this page.')
  const adapter = await gpu.requestAdapter()
  if (!adapter) throw Error('No WebGPU adapter was available.')
  const context = canvas.getContext('webgpu')
  if (!context) throw Error('The browser did not provide a WebGPU surface.')
  const timestamps = !!profile && adapter.features.has('timestamp-query')
  const device = await adapter.requestDevice({
    requiredFeatures: timestamps ? ['timestamp-query'] : [],
  })
  let released = false
  const stop = () => {
    released = true
    context.unconfigure()
    device.destroy()
  }
  try {
    const format = gpu.getPreferredCanvasFormat()
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
    context.configure({ device, format, usage, alphaMode: 'opaque' })
    const stockModule = device.createShaderModule({ code: shader })
    const layout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { minBindingSize: commonBytes },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { minBindingSize: drawBytes, hasDynamicOffset: true },
        },
      ],
    })
    const textures = new DeviceTextures(device)
    const materials = new MaterialMaps(textures)
    const sunMap = new SunMap(device)
    const groups = [layout, materials.layout]
    const pipelineLayout = device.createPipelineLayout({
      bindGroupLayouts: [...groups, sunMap.layout],
    })
    const depthLayout = device.createPipelineLayout({ bindGroupLayouts: groups })
    const samples = antialias ? 4 : 1
    const builtins = new Map()
    let graphs
    const depthFormat = 'depth32float'
    // Precompile the common opaque states. Blending, colour masks and
    // other less frequent combinations are cached on first use. The key
    // has a finite domain, independent of the number of live materials.
    function pipelineFor(side, frontFace, depth, m) {
      const mix = depth || !m ? 'none' : shaderBlend(m)
      const test = depth || !m || m.depthTest
      const write = test && (depth || !m || m.depthWrite)
      const rgb = !depth && (!m || m.colorWrite)
      const key =
        side +
        frontFace +
        (depth ? 'shadow' : '') +
        mix +
        (test ? 't' : '') +
        (write ? 'w' : '') +
        (rgb ? 'c' : '')
      const kernel = !depth && m?.patch && surfaceKernels.get(m.patch)
      if (kernel && !graphs) graphs = new GraphSurfaces(device, [...groups, sunMap.layout])
      const specialized = kernel ? graphs.request(kernel) : null
      const module = specialized?.module ?? stockModule
      const pipelines = specialized?.pipelines ?? builtins
      const present = pipelines.get(key)
      if (present) return present
      const target = { format, writeMask: rgb ? 7 : 0 }
      if (mix !== 'none')
        target.blend = {
          color: mixes[mix],
          alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
        }
      const descriptor = {
        layout: depth ? depthLayout : specialized ? graphs.pipelineLayout : pipelineLayout,
        multisample: { count: depth ? 1 : samples },
        vertex: { module, entryPoint: depth ? 'caster' : 'place', buffers: vertexBuffers },
        fragment: depth
          ? { module, entryPoint: 'mask', targets: [] }
          : { module, entryPoint: 'paint', targets: [target] },
        primitive: {
          frontFace,
          cullMode: side === 'both' ? 'none' : side === 'front' ? 'back' : 'front',
        },
        depthStencil: {
          format: depth ? 'depth24plus' : depthFormat,
          depthWriteEnabled: write,
          depthCompare: depth ? 'less-equal' : test ? 'greater-equal' : 'always',
        },
      }
      if (!m) return device.createRenderPipelineAsync(descriptor).then(p => pipelines.set(key, p))
      const result = device.createRenderPipeline(descriptor)
      if (specialized && pipelines.size >= 16) pipelines.delete(pipelines.keys().next().value)
      pipelines.set(key, result)
      return result
    }
    const work = []
    for (const side of sides)
      for (const face of ['ccw', 'cw']) {
        work.push(pipelineFor(side, face, false))
        if (shadows) work.push(pipelineFor(side, face, true))
      }
    await Promise.all(work)
    let fault = null
    const failed = err => {
      if (!fault && !released) {
        fault = err
        onFault(err)
      }
    }
    device.lost.then(info => failed(Error('Lost WebGPU device. ' + info.message)))
    device.addEventListener('uncapturederror', e => failed(e.error))
    const timer = timestamps ? new DeviceTimer(device, profile) : null
    const streams = new DeviceBuffers(device)
    const frame = new Frame()
    const frameData = new Float32Array(commonBytes / 4)
    const alignment = device.limits.minUniformBufferOffsetAlignment
    const stride = Math.ceil(drawBytes / alignment) * alignment
    const uniform = size =>
      device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    const globals = uniform(commonBytes)
    let objects, objectData, bindings, depth, msaa
    let smallFrames = 0
    function reserve(count) {
      const bytes = stride * Math.max(1, count)
      if (bytes > device.limits.maxBufferSize)
        throw new NeedsGL('The scene exceeds the uniform buffer limit.')
      // Alternating views can have wildly different draw counts. Grow
      // immediately, shrink only after two seconds of small frames at 60 Hz.
      if (objects && objects.size >= bytes) {
        if (objects.size <= Math.max(bytes * 8, 65536)) smallFrames = 0
        else smallFrames++
        if (smallFrames < 120) return
      }
      smallFrames = 0
      const size = Math.min(device.limits.maxBufferSize, 2 ** Math.ceil(Math.log2(bytes)))
      objects?.destroy()
      objects = uniform(size)
      objectData = new Float32Array(size / 4)
      bindings = device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: { buffer: globals } },
          { binding: 1, resource: { buffer: objects, size: drawBytes } },
        ],
      })
    }
    const main = [],
      casters = [],
      pool = []
    const geometrySeen = new WeakMap(),
      paintSeen = new WeakMap()
    const maxTexture = device.limits.maxTextureDimension2D,
      maxBuffer = device.limits.maxBufferSize
    let epoch = 0,
      pooled = 0
    const offsets = new Uint32Array(1)
    function collect(jobs, camera, shadow, override) {
      function add(node, m, group) {
        if (!m?.visible) return
        if (
          node.mode !== 4 ||
          node.onBeforeRender ||
          node.onAfterRender ||
          (node.instanceMatrix?.count ?? 0) * 76 > maxBuffer
        )
          throw new NeedsGL('This primitive, render hook or instance layout requires WebGL.')
        const g = node.geometry
        if (geometrySeen.get(g) !== epoch) {
          checkGeometry(g, maxBuffer)
          geometrySeen.set(g, epoch)
        }
        if (paintSeen.get(m) !== epoch) {
          checkPaint(m, maxTexture)
          paintSeen.set(m, epoch)
        }
        const start = Math.max(0, g.drawRange.start, group?.start ?? 0)
        const end = Math.min(
          g.index?.count ?? g.attributes.position.count,
          g.drawRange.start + g.drawRange.count,
          group ? group.start + group.count : Infinity,
        )
        if (!(end > start)) return
        const instances = node.instanceMatrix ? node.count : 1
        if (
          !Number.isInteger(instances) ||
          instances < 0 ||
          instances > (node.instanceMatrix?.count ?? 1)
        )
          throw RangeError('Invalid instance count')
        if (!instances) return
        if (node.instanceColor && node.instanceColor.count < instances)
          throw RangeError('Invalid instance colors')
        const job = (pool[pooled++] ??= {
          node: null,
          m: null,
          texture: null,
          start: 0,
          count: 0,
          instances: 0,
          blend: false,
          depth: 0,
        })
        job.node = node
        job.m = m
        job.start = start
        job.count = end - start
        job.instances = instances
        job.blend = !shadow && !!m.transparent
        job.depth = -node.modelViewMatrix.elements[14]
        jobs.push(job)
      }
      frame.project(camera, shadow, node => {
        if (override) add(node, override)
        else if (Array.isArray(node.material)) {
          for (const group of node.geometry.groups)
            add(node, node.material[group.materialIndex], group)
        } else add(node, node.material)
      })
      jobs.sort(
        (a, b) =>
          a.blend - b.blend ||
          a.node.renderOrder - b.node.renderOrder ||
          (a.blend ? b.depth - a.depth : a.m.id - b.m.id || a.depth - b.depth) ||
          a.node.id - b.node.id,
      )
    }
    function issue(pass, jobs, first, shadow) {
      let last,
        material,
        flipped,
        geometry,
        poses,
        image,
        vertices,
        triangles = 0
      if (!shadow) pass.setBindGroup(2, sunMap.group)
      for (let i = 0; i < jobs.length; i++) {
        const { node, m, start, count, instances, texture } = jobs[i]
        const flip = node.matrixWorld.signedVolume() < 0
        if (material !== m || flipped !== flip) {
          material = m
          flipped = flip
          const side = shadow
            ? (m.shadowSide ?? (m.side === 'front' ? 'back' : m.side === 'back' ? 'front' : 'both'))
            : m.side
          const pipeline = pipelineFor(side, flip ? 'cw' : 'ccw', shadow, m)
          if (last !== pipeline) pass.setPipeline((last = pipeline))
          if (!shadow && m.patch)
            pass.setBindGroup(3, graphs.upload(m, surfaceKernels.get(m.patch)))
        }
        offsets[0] = (i + first) * stride
        pass.setBindGroup(0, bindings, offsets, 0, 1)
        if (image !== texture) pass.setBindGroup(1, (image = texture))
        if (geometry !== node.geometry) {
          geometry = node.geometry
          vertices = streams.geometry(geometry)
          pass.setVertexBuffer(0, vertices.vertices)
          if (vertices.indices) pass.setIndexBuffer(vertices.indices, 'uint32')
        }
        const instancesBuffer = node.instanceMatrix ? streams.instances(node) : streams.identity
        if (poses !== instancesBuffer) pass.setVertexBuffer(1, (poses = instancesBuffer))
        if (vertices.indices) {
          pass.drawIndexed(count, instances, start)
        } else pass.draw(count, instances, start)
        triangles += Math.floor(count / 3) * instances
      }
      return triangles
    }
    function draw(scene, camera, read) {
      epoch++
      try {
        return submit(scene, camera, read)
      } finally {
        for (let i = 0; i < pooled; i++) {
          const job = pool[i]
          job.node = job.m = job.texture = null
        }
        pooled = casters.length = main.length = 0
        // Avoid pinning a queue built for an exceptional capture.
        if (pool.length > 32768) pool.length = 32768
      }
    }
    function submit(scene, camera, read) {
      if (fault) throw new NeedsGL(fault.message)
      const { width, height } = canvas
      if (Math.max(width, height) > device.limits.maxTextureDimension2D)
        throw new NeedsGL('The view exceeds the WebGPU surface limit.')
      const frameId = profile?.begin()
      frame.collect(scene, camera)
      const sun =
        shadows &&
        frame.lights.find(l => l.light === 'sun' && l.castShadow && l.layers.test(camera.layers))
      camera.updateWorldMatrix(true, false)
      packFrame(
        frameData,
        scene,
        camera,
        sun ? [sun, ...frame.lights.filter(l => l !== sun)] : frame.lights,
      )
      sunMap.prepare(sun, frameData)
      if (sun) collect(casters, sun.shadow.camera, true)
      collect(main, camera, false, scene.overrideMaterial)
      profile?.mark('scene')
      const length = main.length + casters.length
      reserve(length)
      device.queue.writeBuffer(globals, 0, frameData)
      let index = 0,
        previous,
        binding
      for (const jobs of [casters, main])
        for (const job of jobs) {
          packDraw(objectData, (index++ * stride) / 4, job.node, job.m)
          if (previous !== job.m) {
            try {
              binding = materials.get(job.m)
            } catch (e) {
              throw new NeedsGL('Texture upload failed. ' + e.message)
            }
            previous = job.m
          }
          job.texture = binding
        }
      if (length) device.queue.writeBuffer(objects, 0, objectData.buffer, 0, length * stride)
      if (!depth || width !== depth.width || height !== depth.height) {
        depth?.destroy()
        msaa?.destroy()
        const descriptor = {
          size: [width, height],
          sampleCount: samples,
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        }
        depth = device.createTexture({ ...descriptor, format: depthFormat })
        if (antialias) msaa = device.createTexture({ ...descriptor, format })
      }
      const output = context.getCurrentTexture()
      const encoder = device.createCommandEncoder()
      profile?.mark('prepare')
      const ticket = timer?.take(sun)
      let shadowTriangles = 0
      if (sun) {
        const pass = encoder.beginRenderPass({
          timestampWrites: ticket ? timer.pass(2) : undefined,
          colorAttachments: [],
          depthStencilAttachment: {
            view: sunMap.view,
            depthLoadOp: 'clear',
            depthStoreOp: 'store',
            depthClearValue: 1,
          },
        })
        shadowTriangles = issue(pass, casters, 0, true)
        pass.end()
      }
      profile?.mark('shadows')
      const mainPass = encoder.beginRenderPass({
        timestampWrites: ticket ? timer.pass(0) : undefined,
        colorAttachments: [
          {
            view: (msaa ?? output).createView(),
            resolveTarget: msaa ? output.createView() : undefined,
            loadOp: 'clear',
            storeOp: msaa ? 'discard' : 'store',
            clearValue: clearColor(scene.background instanceof RGB ? scene.background : color),
          },
        ],
        depthStencilAttachment: {
          view: depth.createView(),
          depthLoadOp: 'clear',
          depthStoreOp: 'discard',
          depthClearValue: 0,
        },
      })
      let triangles = issue(mainPass, main, casters.length, false)
      let calls = main.length
      if (effects.size) {
        const extra = drawEffects(effects, mainPass, scene, camera)
        triangles += extra.triangles
        calls += extra.calls
      }
      mainPass.end()
      profile?.mark('main')
      if (ticket) timer.encode(encoder, ticket)
      if (read)
        encoder.copyTextureToBuffer(
          { texture: output },
          { buffer: read.buffer, bytesPerRow: read.pitch },
          [width, height],
        )
      device.queue.submit([encoder.finish()])
      streams.sweep()
      materials.sweep()
      graphs?.sweep()
      textures.sweep()
      const shadowCalls = casters.length
      profile?.mark('submit')
      profile?.end()
      if (ticket) ticket.ready = timer.collect(ticket, frameId)
      return { calls, triangles, shadowCalls, shadowTriangles }
    }
    return {
      backend: 'webgpu',
      device,
      format,
      depthFormat,
      samples,
      canvas,
      async drain() {
        await device.queue.onSubmittedWorkDone()
        if (timer) await Promise.all(timer.slots.map(s => s.ready))
      },
      draw,
      software: adapter.info?.isFallbackAdapter ?? null,
      async read(scene, camera) {
        const { width, height } = canvas
        const pitch = Math.ceil(width / 64) * 256
        if (pitch * height > device.limits.maxBufferSize)
          throw new NeedsGL('The capture exceeds the device buffer limit.')
        const buffer = device.createBuffer({
          size: pitch * height,
          usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        })
        try {
          draw(scene, camera, { buffer, pitch })
          await buffer.mapAsync(GPUMapMode.READ)
          const src = new Uint8Array(buffer.getMappedRange())
          const pixels = new Uint8Array(width * height * 4)
          for (let row = 0; row < height; row++)
            pixels.set(src.subarray(row * pitch, row * pitch + width * 4), row * width * 4)
          if (format.startsWith('bgra'))
            for (let i = 0; i < pixels.length; i += 4) {
              const b = pixels[i]
              pixels[i] = pixels[i + 2]
              pixels[i + 2] = b
            }
          return { width, height, pixels }
        } finally {
          buffer.destroy()
        }
      },
      dispose() {
        if (released) return
        timer?.dispose()
        msaa?.destroy()
        sunMap.dispose()
        materials.dispose()
        graphs?.dispose()
        textures.dispose()
        streams.dispose()
        depth?.destroy()
        globals.destroy()
        objects?.destroy()
        stop()
      },
    }
  } catch (e) {
    stop()
    throw e
  }
}

function webgl(canvas, color, { shadows, antialias, profile, effects }) {
  const renderer = new Renderer({ canvas, antialias, profile })
  renderer.shadowMap.enabled = shadows
  renderer.setClearColor(color)
  function draw(scene, camera) {
    renderer.render(scene, camera)
    const { calls, triangles, shadowCalls, shadowTriangles } = renderer.info.render
    if (!effects.size) return { calls, triangles, shadowCalls, shadowTriangles }
    renderer.resetState()
    try {
      const extra = drawEffects(effects, renderer.getContext(), scene, camera)
      return {
        calls: calls + extra.calls,
        triangles: triangles + extra.triangles,
        shadowCalls,
        shadowTriangles,
      }
    } finally {
      renderer.resetState()
    }
  }
  const barrier = new Uint8Array(4)
  return {
    backend: 'webgl2',
    gl: renderer.getContext(),
    reset: () => renderer.resetState(),
    drain() {
      const gl = renderer.getContext()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, barrier)
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('WebGL readback failed.')
    },
    canvas,
    draw,
    software: null,
    resize: (w, h) => renderer.setSize(w, h, false),
    read(scene, camera) {
      draw(scene, camera)
      const { width, height } = canvas,
        gl = renderer.getContext(),
        pixels = new Uint8Array(4 * width * height)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost())
        throw Error('Failed to capture WebGL surface.')
      const row = width * 4,
        temp = new Uint8Array(row)
      for (let y = 0; y < Math.floor(height / 2); y++) {
        const a = y * row,
          b = (height - 1 - y) * row
        temp.set(pixels.subarray(a, a + row))
        pixels.copyWithin(a, b, b + row)
        pixels.set(temp, b)
      }
      return { width, height, pixels }
    },
    dispose: () => renderer.dispose(),
  }
}

// A canvas cannot change context type. Host input handlers should live on
// the parent so automatic migration also works after a device loss.
export async function openRenderer(
  host,
  {
    backend = 'auto',
    background = 0,
    onChange,
    profile,
    shadows = false,
    antialias = false,
    effectBudget = 192 * 1024 * 1024,
  } = {},
) {
  if (!host?.ownerDocument || !host.appendChild) throw TypeError('Expected a host element')
  if (!['webgpu', 'webgl2', 'auto'].includes(backend))
    throw RangeError('Expected auto, webgpu or webgl2')
  if (!Number.isSafeInteger(effectBudget) || effectBudget < 0)
    throw RangeError('Invalid effect budget.')
  const color = new RGB(background),
    effects = new Set(),
    features = { shadows, antialias, profile, effects }
  let closed = false,
    surface,
    reason = '',
    fault,
    width = 1,
    height = 1
  function canvas() {
    const el = host.ownerDocument.createElement('canvas')
    el.style.cssText = 'display:block;width:100%;height:100%'
    el.width = width
    el.height = height
    return el
  }
  if (backend !== 'webgl2') {
    try {
      surface = await webgpu(
        canvas(),
        color,
        err => {
          fault = err
        },
        features,
      )
    } catch (e) {
      if (backend !== 'auto') throw e
      reason = e.message
    }
  }
  surface ??= webgl(canvas(), color, features)
  host.appendChild(surface.canvas)
  function ready() {
    if (closed) throw Error('Renderer has been disposed')
    if (fault) fallback(fault)
  }
  function fallback(error) {
    if (backend !== 'auto' || surface.backend === 'webgl2') throw error
    const previous = surface
    const next = webgl(canvas(), color, features)
    next.resize(width, height)
    previous.canvas.replaceWith(next.canvas)
    surface = next
    fault = null
    reason = error.message
    try {
      for (const effect of [...effects]) effect.fallback?.(next)
    } finally {
      previous.dispose()
    }
    onChange?.(view)
  }
  const view = {
    get effectBytes() {
      return effectBytes(view)
    },
    get canvas() {
      return surface.canvas
    },
    get backend() {
      return surface.backend
    },
    get fallbackReason() {
      return reason
    },
    get software() {
      return surface.software
    },
    setSize(w, h) {
      ready()
      if (
        !Number.isInteger(w) ||
        !Number.isInteger(h) ||
        w < 1 ||
        h < 1 ||
        w > 16384 ||
        h > 16384 ||
        w * h > 33554432
      )
        throw RangeError('Invalid surface dimensions')
      width = w
      height = h
      if (surface.resize) surface.resize(w, h)
      else if (surface.canvas.width !== w || surface.canvas.height !== h) {
        surface.canvas.width = w
        surface.canvas.height = h
      }
    },
    render(scene, camera) {
      ready()
      try {
        return surface.draw(scene, camera)
      } catch (e) {
        if (!(e instanceof NeedsGL)) throw e
        fallback(e)
        return surface.draw(scene, camera)
      }
    },
    async waitForGPU() {
      ready()
      await surface.drain()
    },
    async capture(scene, camera) {
      ready()
      try {
        return await surface.read(scene, camera)
      } catch (e) {
        if (!(e instanceof NeedsGL)) throw e
        fallback(e)
        return surface.read(scene, camera)
      }
    },
    dispose() {
      if (closed) return
      closed = true
      disposeEffects(view)
      surface.canvas.remove()
      surface.dispose()
    },
  }
  bindEffects(view, () => surface, effects, effectBudget)
  return view
}
