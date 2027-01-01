// Nonblocking WebGPU timing. Sum only the timestamped render passes. If
// four maps are still pending, skip profiling this frame and keep drawing.
export class DeviceTimer {
  constructor(device, profile) {
    this.profile = profile
    this.querySet = device.createQuerySet({ type: 'timestamp', count: 4 })
    this.resolve = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    })
    this.device = device
    this.slots = []
    this.closed = false
  }
  take(shadows) {
    let slot = this.slots.find(s => !s.busy)
    if (!slot) {
      if (this.slots.length >= 4) return null
      const buffer = this.device.createBuffer({
        size: 32,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      })
      slot = { buffer, busy: false }
      this.slots.push(slot)
    }
    slot.count = shadows ? 4 : 2
    return slot
  }
  pass(at) {
    return { querySet: this.querySet, beginningOfPassWriteIndex: at, endOfPassWriteIndex: at + 1 }
  }
  encode(encoder, { count, buffer }) {
    encoder.resolveQuerySet(this.querySet, 0, count, this.resolve, 0)
    encoder.copyBufferToBuffer(this.resolve, 0, buffer, 0, count * 8)
  }
  async collect(slot, id) {
    const { buffer, count } = slot
    const size = count * 8
    slot.busy = true
    try {
      await buffer.mapAsync(GPUMapMode.READ, 0, size)
      if (this.closed) return
      const ns = new BigUint64Array(buffer.getMappedRange(0, size))
      let sum = 0
      for (let i = 0; i < count; i += 2) {
        if (ns[i + 1] < ns[i]) return
        sum += Number(ns[i + 1] - ns[i])
      }
      this.profile.recordGPU(id, sum * 1e-6)
    } catch {
      // Device loss and closing a surface can cancel pending buffer maps.
    } finally {
      if (!this.closed) buffer.unmap()
      slot.busy = false
    }
  }
  dispose() {
    this.closed = true
    this.querySet.destroy()
    this.resolve.destroy()
    for (const s of this.slots) s.buffer.destroy()
    this.slots.length = 0
  }
}
