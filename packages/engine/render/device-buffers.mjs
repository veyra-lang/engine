// Pack the public geometry into two vertex streams. The upload cache only
// owns device buffers. Releasing a mesh must never dispose shared geometry.
export const vertexBuffers = [
  {
    arrayStride: 56,
    attributes: [
      ...[0, 1].map(i => ({ shaderLocation: i, offset: 12 * i, format: 'float32x3' })),
      { shaderLocation: 2, offset: 24, format: 'float32x4' },
      { shaderLocation: 8, offset: 40, format: 'float32x4' },
    ],
  },
  {
    arrayStride: 76,
    stepMode: 'instance',
    attributes: [
      ...[0, 1, 2, 3].map(i => ({ shaderLocation: 3 + i, offset: 16 * i, format: 'float32x4' })),
      { shaderLocation: 7, offset: 64, format: 'float32x3' },
    ],
  },
]
function changed(before, attr) {
  if (!attr) return !!before
  const data = attr.data ?? attr
  return (
    !before ||
    before.attr !== attr ||
    before.version !== data.version ||
    before.array !== attr.array ||
    before.edits !== attr.edits ||
    before.parentEdits !== data.edits ||
    before.stride !== attr.stride ||
    before.offset !== attr.offset
  )
}
function stamp(attr) {
  if (!attr) return null
  const data = attr.data ?? attr
  return {
    attr,
    array: attr.array,
    version: data.version,
    edits: attr.edits,
    parentEdits: data.edits,
    stride: attr.stride,
    offset: attr.offset,
  }
}
function packVertices(p, n, c, uv, uv1) {
  const a = new Float32Array(p.count * 14)
  for (let i = 0, k = 0; i < p.count; i++, k += 14) {
    a[k] = p.getX(i)
    a[k + 1] = p.getY(i)
    a[k + 2] = p.getZ(i)
    a[k + 3] = n ? n.getX(i) : 0
    a[k + 4] = n ? n.getY(i) : 1
    a[k + 5] = n ? n.getZ(i) : 0
    a[k + 6] = c ? c.getX(i) : 1
    a[k + 7] = c ? c.getY(i) : 1
    a[k + 8] = c ? c.getZ(i) : 1
    a[k + 9] = c?.itemSize === 4 ? c.getW(i) : 1
    if (uv) {
      a[k + 10] = uv.getX(i)
      a[k + 11] = uv.getY(i)
    }
    if (uv1) {
      a[k + 12] = uv1.getX(i)
      a[k + 13] = uv1.getY(i)
    }
  }
  return a
}
function packInstances(m, c) {
  const a = new Float32Array(m.count * 19)
  for (let i = 0, k = 0; i < m.count; i++, k += 19) {
    for (let j = 0; j < 16; j++) a[k + j] = m.array[i * 16 + j]
    a[k + 16] = c ? c.getX(i) : 1
    a[k + 17] = c ? c.getY(i) : 1
    a[k + 18] = c ? c.getZ(i) : 1
  }
  return a
}
export class DeviceBuffers {
  constructor(device) {
    this.device = device
    this.items = new Map()
    this.bytes = 0
    this.frame = 0
    this.release = key => {
      const item = this.items.get(key)
      if (!item) return
      for (const buf of [item.vertices, item.indices, item.poses])
        if (buf) {
          this.bytes -= buf.size
          buf.destroy()
        }
      this.items.delete(key)
      key.unlisten(this.release)
    }
    this.identity = this.write(
      null,
      new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 1, 1]),
    )
  }
  write(old, data, usage = GPUBufferUsage.VERTEX) {
    if (!old || old.size !== data.byteLength) {
      if (old) {
        this.bytes -= old.size
        old.destroy()
      }
      old = this.device.createBuffer({
        size: data.byteLength,
        usage: usage | GPUBufferUsage.COPY_DST,
      })
      this.bytes += old.size
    }
    this.device.queue.writeBuffer(old, 0, data)
    return old
  }
  entry(key) {
    let item = this.items.get(key)
    if (!item) {
      item = {}
      key.listen(this.release)
      this.items.set(key, item)
    }
    item.frame = this.frame
    return item
  }
  geometry(g) {
    const item = this.entry(g)
    const { position: p, normal: n, color: c, uv, uv1 } = g.attributes
    if (
      changed(item.p, p) ||
      changed(item.n, n) ||
      changed(item.c, c) ||
      changed(item.uv, uv) ||
      changed(item.uv1, uv1)
    ) {
      item.vertices = this.write(item.vertices, packVertices(p, n, c, uv, uv1))
      item.p = stamp(p)
      item.n = stamp(n)
      item.c = stamp(c)
      item.uv = stamp(uv)
      item.uv1 = stamp(uv1)
    }
    if (changed(item.i, g.index)) {
      if (g.index)
        item.indices = this.write(
          item.indices,
          new Uint32Array(g.index.array),
          GPUBufferUsage.INDEX,
        )
      else if (item.indices) {
        this.bytes -= item.indices.size
        item.indices.destroy()
        item.indices = null
      }
      item.i = stamp(g.index)
    }
    return item
  }
  instances(node) {
    if (!node.instanceMatrix) return this.identity
    const item = this.entry(node),
      m = node.instanceMatrix,
      c = node.instanceColor
    if (changed(item.m, m) || changed(item.tint, c)) {
      item.poses = this.write(item.poses, packInstances(m, c))
      item.m = stamp(m)
      item.tint = stamp(c)
    }
    return item.poses
  }
  sweep() {
    const full = this.bytes > 64 * 1024 * 1024 || this.items.size > 2048
    if (full || this.frame % 30 === 0)
      for (const [key, item] of this.items)
        if (item.frame < this.frame - (full ? 0 : 30)) this.release(key)
    this.frame++
  }
  dispose() {
    for (const key of this.items.keys()) this.release(key)
    this.identity.destroy()
    this.bytes = 0
  }
}
