import { effectDevice, attachEffect, fieldStorage, reserveEffect } from './render/effects.mjs'

// Non-authoritative visual work. A dispatch never synchronizes all particles
// with JavaScript. The caller chooses when to upload or sample named columns.
const integer = (n, min, max) => {
  if (!Number.isSafeInteger(n) || n < min || n > max) throw RangeError('Invalid compute extent.')
  return n
}
export function createComputeField(vm, name, { renderer, backend = 'auto' } = {}) {
  if (!['auto', 'webgpu', 'wasm'].includes(backend)) throw RangeError('Use auto, webgpu or wasm.')
  const k = vm?.manifest?.compute?.find(row => row.name === name)
  const fn = vm?.manifest?.functions?.find(row => row.name === name)
  if (
    !fn ||
    typeof vm.exports[name] !== 'function' ||
    !k?.range ||
    k.range.axis !== 'row' ||
    vm.manifest.growth ||
    vm.exports.$fuel
  )
    throw TypeError('Expected an unmetered fixed-row Veyra compute kernel.')
  const keys = [...new Set([...k.reads, ...k.writes])]
  if (!keys.length) throw TypeError('Provide at least one kernel column.')
  const rows = integer(k.range.rows, 1, 1 << 26)
  let bytes = 0
  const arrays = new Map()
  for (const key of keys) {
    const col = vm.arrays[key]
    if (
      !(col instanceof Float32Array) ||
      col.length !== rows ||
      col.buffer !== vm.exports.memory.buffer
    )
      throw TypeError('Use real columns of equal length in a single memory.')
    bytes = Math.max(bytes, col.byteOffset + col.byteLength)
    arrays.set(key, col)
  }
  const surface = renderer ? effectDevice(renderer) : null
  const device = backend === 'wasm' ? null : surface?.device
  if (!device && backend === 'webgpu') throw Error('Supply a WebGPU scene renderer.')
  const resources = []
  let storage,
    group,
    params,
    uniform,
    pipeline,
    detach,
    reservation,
    readback,
    staging,
    closed = false,
    reading = false
  let iterations = 0,
    uploaded = 0,
    downloaded = 0
  const make = (size, usage) => {
    const buffer = device.createBuffer({ size, usage })
    resources.push(buffer)
    return buffer
  }
  function check() {
    if (closed) throw Error('Compute field is closed.')
    if (!vm.exports.memory.buffer.byteLength || !arrays.get(keys[0]).length)
      throw Error('Compute memory was replaced.')
  }
  function upload() {
    check()
    if (!device) return
    for (const col of arrays.values()) {
      device.queue.writeBuffer(storage, col.byteOffset, col)
      uploaded += col.byteLength
    }
  }
  const args = Array(fn.params.length)
  const inputs = k.params.map(p => {
    if (p.global) return () => vm.exports[p.global].value
    const index = fn.params.findIndex(a => a.name === p.arg)
    return () => args[index]
  })
  function repeat(count, ...values) {
    check()
    integer(count, 1, 1024)
    if (count * rows > 67108864)
      throw RangeError('Limit each compute submission to 64 Mi row updates.')
    if (values.length > args.length) throw TypeError('Too many kernel arguments.')
    for (let i = 0; i < args.length; i++) {
      const raw = values[i] === undefined ? fn.params[i].default : values[i]
      if (typeof raw !== 'number' || !Number.isFinite((args[i] = Math.fround(raw))))
        throw TypeError('Expected a finite real argument.')
    }
    if (!device) {
      for (let i = 0; i < count; i++) vm.exports[name](...args)
    } else {
      if (params) {
        for (let i = 0; i < inputs.length; i++) {
          const x = inputs[i]()
          if (!Number.isFinite(x)) throw TypeError('Expected a finite kernel parameter.')
          params[i] = x
        }
        device.queue.writeBuffer(uniform, 0, params)
        uploaded += params.byteLength
      }
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      for (let i = 0; i < count; i++) pass.dispatchWorkgroups(...k.groups)
      pass.end()
      device.queue.submit([encoder.finish()])
    }
    iterations += count
  }
  async function read(columns = keys, first = 0, count = rows - first) {
    check()
    integer(first, 0, rows - 1)
    integer(count, 1, rows - first)
    if (
      !Array.isArray(columns) ||
      !columns.length ||
      columns.length > keys.length ||
      new Set(columns).size !== columns.length ||
      !columns.every(n => arrays.has(n))
    )
      throw TypeError('Read distinct named columns of this kernel.')
    const names = columns.slice()
    if (!device)
      return Object.fromEntries(
        names.map(key => [key, arrays.get(key).slice(first, first + count)]),
      )
    if (reading) throw Error('Await the previous field read.')
    reading = true
    const width = count * 4,
      size = names.length * width
    let mapped = false
    try {
      if (!staging || staging.size < size) {
        readback(size)
        staging?.destroy()
        staging = null
        try {
          staging = device.createBuffer({
            size,
            usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
          })
        } catch (e) {
          readback(0)
          throw e
        }
      }
      const encoder = device.createCommandEncoder()
      for (let i = 0; i < names.length; i++)
        encoder.copyBufferToBuffer(
          storage,
          arrays.get(names[i]).byteOffset + first * 4,
          staging,
          i * width,
          width,
        )
      device.queue.submit([encoder.finish()])
      await staging.mapAsync(GPUMapMode.READ, 0, size)
      mapped = true
      check()
      const data = new Float32Array(staging.getMappedRange(0, size))
      downloaded += size
      return Object.fromEntries(
        names.map((key, i) => [key, data.slice(i * count, (i + 1) * count)]),
      )
    } finally {
      if (mapped && !closed) staging.unmap()
      reading = false
    }
  }
  function dispose() {
    if (closed) return
    closed = true
    detach?.()
    reservation?.(0)
    readback?.(0)
    fieldStorage.delete(field)
    staging?.destroy()
    for (const buffer of resources.splice(0)) buffer.destroy()
  }
  const field = {
    rows,
    columns: Object.freeze(keys),
    backend: device ? 'webgpu' : 'wasm',
    repeat,
    run: (...v) => repeat(1, ...v),
    upload,
    read,
    dispose,
    get stats() {
      return {
        iterations,
        uploaded,
        downloaded,
        storageBytes: device && !closed ? bytes : 0,
        readbackBytes: !closed && staging ? staging.size : 0,
      }
    },
  }
  try {
    if (device) {
      if (
        bytes > Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize) ||
        k.groups.some(n => n > device.limits.maxComputeWorkgroupsPerDimension)
      )
        throw RangeError('Compute field exceeds the device limit.')
      reservation = reserveEffect(renderer, bytes + Math.ceil(inputs.length / 4) * 16)
      readback = reserveEffect(renderer, 0)
      const shader = device.createShaderModule({ code: k.wgsl, label: 'Veyra · ' + name })
      pipeline = device.createComputePipeline({
        layout: 'auto',
        compute: { module: shader, entryPoint: 'main' },
      })
      storage = make(
        bytes,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
      )
      const entries = [{ binding: 0, resource: { buffer: storage } }]
      if (inputs.length) {
        params = new Float32Array(4 * Math.ceil(inputs.length / 4))
        uniform = make(params.byteLength, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST)
        entries.push({ binding: 1, resource: { buffer: uniform } })
      }
      group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries })
      fieldStorage.set(field, storage)
      upload()
    }
    if (renderer)
      detach = attachEffect(renderer, { dispose, fallback: device ? dispose : undefined })
    return Object.freeze(field)
  } catch (e) {
    dispose()
    throw e
  }
}
