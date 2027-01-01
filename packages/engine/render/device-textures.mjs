// WebGPU uses the same origin and UV transforms as Veyra's GL upload. Keep
// one neutral texel for plain materials to avoid a pipeline per map variant.
const wrap = { clamp: 'clamp-to-edge', repeat: 'repeat', mirror: 'mirror-repeat' }
const filter = /^(nearest|linear)(-mip-(nearest|linear))?$/
export function supportsMap(map, limit) {
  if (!map) return true
  return (
    map.format === 'rgba' &&
    map.type === 'byte' &&
    !map.layers &&
    !map.owner &&
    map.width <= limit &&
    map.height <= limit &&
    map.anisotropy === 1 &&
    Object.hasOwn(wrap, map.wrapS) &&
    Object.hasOwn(wrap, map.wrapT) &&
    filter.test(map.minFilter) &&
    filter.test(map.magFilter) &&
    (map.image ||
      ((map.data instanceof Uint8Array || map.data instanceof Uint8ClampedArray) &&
        map.data.byteLength === map.width * map.height * 4))
  )
}

function pixels(map) {
  const { data, width, height, flipY, premultiplyAlpha } = map
  if (!flipY && !premultiplyAlpha) return data
  const copy = new Uint8Array(data.length),
    stride = width * 4
  for (let y = 0; y < height; y++) {
    const offset = (flipY ? height - 1 - y : y) * stride
    copy.set(data.subarray(offset, offset + stride), y * stride)
  }
  if (premultiplyAlpha)
    for (let i = 0; i < copy.length; i += 4) {
      const a = copy[i + 3] / 255
      for (let c = 0; c < 3; c++) copy[i + c] = Math.round(copy[i + c] * a)
    }
  return copy
}

const downsample = `
@group(0) @binding(0) var s:sampler;
@group(0) @binding(1) var img:texture_2d<f32>;
struct Corner { @builtin(position) point:vec4f, @location(0) uv:vec2f }
@vertex fn place(@builtin(vertex_index) i:u32)->Corner {
  let uv=vec2f(f32((i<<1u)&2u),f32(i&2u));
  return Corner(vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.),uv);
}
@fragment fn shrink(in:Corner)->@location(0) vec4f {
  return textureSample(img,s,in.uv);
}`

export class DeviceTextures {
  constructor(device) {
    this.device = device
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      ],
    })
    this.items = new Map()
    this.pipelines = new Map()
    this.release = source => {
      const record = this.items.get(source)
      if (!record) return
      source.unlisten(this.release)
      record.texture.destroy()
      this.bytes -= record.bytes
      this.items.delete(source)
    }
    this.frame = 0
    this.bytes = 0
    this.white = this.upload({
      width: 1,
      height: 1,
      data: new Uint8Array([255, 255, 255, 255]),
      wrapS: 'clamp',
      wrapT: 'clamp',
      minFilter: 'nearest',
      magFilter: 'nearest',
    })
  }
  group(sampler, view) {
    return this.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: sampler },
        { binding: 1, resource: view },
      ],
    })
  }
  fillLevels(texture, format, levels) {
    const { device } = this
    let pipeline = this.pipelines.get(format)
    if (!pipeline) {
      const module = device.createShaderModule({ code: downsample })
      pipeline = device.createRenderPipeline({
        layout: device.createPipelineLayout({ bindGroupLayouts: [this.layout] }),
        vertex: { module, entryPoint: 'place' },
        fragment: { module, entryPoint: 'shrink', targets: [{ format }] },
      })
      this.pipelines.set(format, pipeline)
      this.filter ??= device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
    }
    const encoder = device.createCommandEncoder()
    const view = i => texture.createView({ baseMipLevel: i, mipLevelCount: 1 })
    let previous = view(0)
    for (let i = 1; i < levels; i++) {
      const next = view(i)
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          { view: next, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] },
        ],
      })
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, this.group(this.filter, previous))
      pass.draw(3)
      pass.end()
      previous = next
    }
    device.queue.submit([encoder.finish()])
  }
  upload(map) {
    const { device } = this
    const { width, height } = map
    const format = map.colorSpace === 'srgb' ? 'rgba8unorm-srgb' : 'rgba8unorm'
    const levels =
      map.generateMipmaps && map.minFilter.includes('-mip-')
        ? 1 + Math.floor(Math.log2(Math.max(width, height)))
        : 1
    const usage =
      GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
    const texture = device.createTexture({
      size: [width, height],
      format,
      mipLevelCount: levels,
      usage,
    })
    try {
      if (map.image)
        device.queue.copyExternalImageToTexture(
          { source: map.image, flipY: !!map.flipY },
          { texture, premultipliedAlpha: !!map.premultiplyAlpha },
          [width, height],
        )
      else
        device.queue.writeTexture({ texture }, pixels(map), { bytesPerRow: width * 4 }, [
          width,
          height,
        ])
      if (levels > 1) this.fillLevels(texture, format, levels)
      const sampler = device.createSampler({
        addressModeU: wrap[map.wrapS],
        addressModeV: wrap[map.wrapT],
        minFilter: map.minFilter.split('-')[0],
        magFilter: map.magFilter.split('-')[0],
        mipmapFilter: map.minFilter.split('-')[2] ?? 'nearest',
      })
      const view = texture.createView()
      let bytes = 0
      for (let i = 0; i < levels; i++)
        bytes += 4 * Math.max(1, width >> i) * Math.max(1, height >> i)
      this.bytes += bytes
      return { texture, sampler, view, bytes, version: map.version, frame: this.frame }
    } catch (e) {
      texture.destroy()
      throw e
    }
  }
  get(map) {
    if (!map) return this.white
    const cached = this.items.get(map)
    if (cached && cached.version === map.version) {
      cached.frame = this.frame
      return cached
    }
    this.release(map)
    const record = this.upload(map)
    map.listen(this.release)
    this.items.set(map, record)
    return record
  }
  sweep() {
    const full = this.bytes > 64 * 1024 * 1024 || this.items.size > 512
    if (full || this.frame % 30 === 0)
      for (const [key, item] of this.items)
        if (item.frame < this.frame - (full ? 0 : 30)) this.release(key)
    this.frame++
  }
  dispose() {
    for (const key of this.items.keys()) this.release(key)
    this.white.texture.destroy()
    this.bytes = 0
  }
}
