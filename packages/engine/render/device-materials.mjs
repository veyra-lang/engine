// Cache UV matrices and bind groups by material, so 4,096 meshes with one
// material do one upload. Each map has its own sampler and UV channel.
export const slots = [
  'map',
  'alphaMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'normalMap',
]
const bytes = slots.length * 32
const empty = Object.freeze({})

export class MaterialMaps {
  constructor(textures) {
    this.textures = textures
    this.device = textures.device
    this.groups = new Map()
    this.frame = 0
    const visibility = GPUShaderStage.FRAGMENT
    const entries = [{ binding: 0, visibility, buffer: { minBindingSize: bytes } }]
    for (let i = 0; i < slots.length; i++)
      entries.push(
        { binding: 1 + 2 * i, visibility, sampler: {} },
        { binding: 2 + 2 * i, visibility, texture: {} },
      )
    this.layout = this.device.createBindGroupLayout({ entries })
    this.release = m => {
      const entry = this.groups.get(m)
      if (!entry) return
      entry.buffer.destroy()
      m.unlisten?.(this.release)
      this.groups.delete(m)
    }
    this.plain = this.get(empty)
  }
  get(m) {
    if (
      m !== empty &&
      !m.map &&
      !m.alphaMap &&
      !m.roughnessMap &&
      !m.metalnessMap &&
      !m.emissiveMap &&
      !m.aoMap &&
      !m.normalMap
    )
      return this.plain
    let entry = this.groups.get(m)
    if (entry?.frame === this.frame) return entry.binding
    if (!entry) {
      const buffer = this.device.createBuffer({
        size: bytes,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })
      entry = {
        buffer,
        views: [],
        data: new Float32Array(bytes / 4),
        sent: new Float32Array(bytes / 4),
      }
      this.groups.set(m, entry)
      m.listen?.(this.release)
    }
    const { data, views, buffer, sent } = entry
    let changed = !entry.binding
    for (let i = 0, k = 0; i < slots.length; i++, k += 8) {
      const tex = m[slots[i]]
      const record = this.textures.get(tex)
      if (views[i] !== record) {
        views[i] = record
        changed = true
      }
      data[k + 7] = tex ? 1 : 0
      if (!tex) continue
      if (tex.matrixAutoUpdate) tex.updateMatrix()
      const uv = tex.matrix.elements
      data[k] = uv[0]
      data[k + 1] = uv[3]
      data[k + 2] = uv[6]
      data[k + 3] = tex.channel === 1 ? 1 : 0
      data[k + 4] = uv[1]
      data[k + 5] = uv[4]
      data[k + 6] = uv[7]
    }
    if (changed) {
      const entries = [{ binding: 0, resource: { buffer } }]
      for (let i = 0; i < views.length; i++)
        entries.push(
          { binding: 1 + 2 * i, resource: views[i].sampler },
          { binding: 2 + 2 * i, resource: views[i].view },
        )
      entry.binding = this.device.createBindGroup({ layout: this.layout, entries })
    }
    for (let i = 0; i < data.length; i++)
      if (data[i] !== sent[i]) {
        this.device.queue.writeBuffer(buffer, 0, data)
        sent.set(data)
        break
      }
    entry.frame = this.frame
    return entry.binding
  }
  sweep() {
    const full = this.groups.size > 512
    if (full || this.frame % 30 === 0)
      for (const [m, item] of this.groups)
        if (m !== empty && item.frame < this.frame - (full ? 0 : 30)) this.release(m)
    this.frame++
  }
  dispose() {
    for (const m of this.groups.keys()) this.release(m)
    this.plain = null
  }
}
