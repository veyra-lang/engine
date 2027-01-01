import { parameterLimit } from './surface-kernels.mjs'
import { shader } from './device-shader.mjs'
const bytes = parameterLimit * 16

function specialize(kernel) {
  return shader
    .replace('struct Fragment {', 'struct Fragment {\n  @location(5) vgLocal:vec3f,')
    .replace('out.point=p.xyz;', 'out.point=p.xyz;\n  out.vgLocal=in.point;')
    .replace('let albedo=rgba.rgb;', 'var albedo=rgba.rgb;')
    .replace('@fragment fn paint(', kernel.common + '\n@fragment fn paint(')
    .replace('var direct=vec3f(0.);', kernel.code + '\n    var direct=vec3f(0.);')
}
// Existence of this group is conditional. Built-in materials keep their
// original layout, pipeline cache and upload cost. Uniforms remain per
// material even if the compiled surface expression is shared.
export class GraphSurfaces {
  constructor(device, groups) {
    this.device = device
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { minBindingSize: bytes } },
      ],
    })
    this.pipelineLayout = device.createPipelineLayout({
      bindGroupLayouts: [...groups, this.layout],
    })
    this.instances = new Map()
    this.variants = new Map()
    this.bindings = new WeakMap()
    this.epoch = 0
    this.release = m => {
      const entry = this.instances.get(m)
      if (!entry) return
      entry.buffer.destroy()
      m.unlisten(this.release)
      this.instances.delete(m)
    }
  }
  request(kernel) {
    let key = this.bindings.get(kernel)
    if (!key) {
      key = kernel.common + '\n' + kernel.code
      this.bindings.set(kernel, key)
    }
    let entry = this.variants.get(key)
    if (!entry) {
      entry = {
        module: this.device.createShaderModule({ code: specialize(kernel) }),
        pipelines: new Map(),
      }
      if (this.variants.size >= 16) this.variants.delete(this.variants.keys().next().value)
    } else this.variants.delete(key)
    this.variants.set(key, entry)
    return entry
  }
  upload(m, kernel) {
    let item = this.instances.get(m)
    if (!item) {
      const buffer = this.device.createBuffer({
        size: bytes,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
      })
      const group = this.device.createBindGroup({
        layout: this.layout,
        entries: [{ binding: 0, resource: { buffer } }],
      })
      item = {
        group,
        buffer,
        data: new Float32Array(bytes / 4),
        sent: new Float32Array(bytes / 4),
        epoch: -1,
      }
      this.instances.set(m, item)
      m.listen(this.release)
    }
    if (item.epoch === this.epoch) return item.group
    const { data, sent } = item
    for (let i = 0; i < kernel.count; i++) m.uniforms['vg' + i].value.toArray(data, 4 * i)
    for (let i = 0; i < kernel.count * 4; i++)
      if (data[i] !== sent[i]) {
        this.device.queue.writeBuffer(item.buffer, 0, data, 0, kernel.count * 4)
        sent.set(data)
        break
      }
    item.epoch = this.epoch
    return item.group
  }
  sweep() {
    const full = this.instances.size > 256
    if (full || this.epoch % 30 === 0)
      for (const [m, item] of this.instances)
        if (item.epoch < this.epoch - (full ? 0 : 30)) this.release(m)
    this.epoch++
  }
  dispose() {
    for (const m of this.instances.keys()) this.release(m)
    this.variants.clear()
  }
}
