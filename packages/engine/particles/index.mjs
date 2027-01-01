import { integer, counts, scalar, settings, spawn, createPool } from './pool.mjs'
import { createComputeField } from '../compute.mjs'
import { effectDevice, attachEffect, reserveEffect } from '../render/effects.mjs'
import { Node } from '../render/scene.mjs'
import { glDraw, gpuDraw } from './draw.mjs'

// One fixed Veyra field is both the CPU reference and the source of WGSL.
// Only the live prefix is drawn. The pool is rounded to a compiled size.
export function createEmitter(
  renderer,
  { count = 4096, seed = 7, lifetime = 2, burst = false, nozzles = 0, ...initial } = {},
) {
  integer(count, 1, counts.at(-1))
  integer(seed, 0, 0xffffffff)
  integer(nozzles, -1, 64)
  scalar(lifetime, 0.025, 30)
  if (typeof burst !== 'boolean') throw TypeError('Use a boolean for burst.')
  const capacity = counts.find(n => n >= count)
  const node = new Node()
  let config = settings(initial)
  let surface = renderer ? effectDevice(renderer) : null
  const size = () =>
    Math.ceil((capacity * 48) / 65536) * 65536 + (surface?.device ? 224 : count * 36)
  let vm, budget, finalStats, finalBackend
  let clock = 0,
    version = 0,
    closed = false,
    restarts = 0,
    draw,
    field,
    unlink
  function check() {
    if (closed) throw Error('Particle emitter is closed.')
  }
  function begin() {
    spawn(vm, capacity, config.s, seed, lifetime, burst, nozzles)
    field = createComputeField(vm, 'drift', { renderer })
    draw = !surface
      ? null
      : surface.device
        ? gpuDraw(surface, field, vm)
        : glDraw(surface, vm, count)
    clock = 0
    version++
  }
  function dispose() {
    if (closed) return
    closed = true
    budget?.(0)
    unlink?.()
    field?.dispose()
    finalBackend = field?.backend
    finalStats = { ...field?.stats, vertexUploads: draw?.uploaded ?? 0, restarts }
    draw?.dispose()
    vm = draw = field = surface = null
    node.parent?.remove(node)
    node.unlisten(dispose)
  }
  const effect = {
    node,
    dispose,
    fallback(next) {
      if (closed) return
      draw?.dispose()
      field.dispose()
      surface = next
      restarts++
      try {
        budget(size())
        begin()
      } catch (e) {
        dispose()
        throw e
      }
    },
    draw(pass, camera) {
      if (closed || !config.style.opacity) return 0
      draw.draw(pass, camera, node, config.style, count, version)
      return count * 2
    },
  }
  try {
    if (renderer) budget = reserveEffect(renderer, size())
    vm = createPool(capacity)
    begin()
    if (renderer) unlink = attachEffect(renderer, effect)
    node.listen(dispose)
  } catch (e) {
    dispose()
    throw e
  }
  return Object.freeze({
    node,
    count,
    capacity,
    get tick() {
      return clock
    },
    get backend() {
      return closed ? finalBackend : field.backend
    },
    get stats() {
      if (closed) return { ...finalStats }
      return { ...field.stats, vertexUploads: draw?.uploaded ?? 0, restarts }
    },
    configure(patch) {
      check()
      if (!patch || typeof patch !== 'object' || Array.isArray(patch))
        throw TypeError('Expected particle settings.')
      config = settings({ ...config.s, ...patch })
    },
    reset() {
      check()
      spawn(vm, capacity, config.s, seed, lifetime, burst, nozzles)
      field.upload()
      draw?.reset?.()
      clock = 0
      version++
    },
    step(ticks = 1) {
      check()
      integer(ticks, 1, 1024)
      if (!Number.isSafeInteger(clock + ticks)) throw RangeError('Emitter clock overflow.')
      const chunk = Math.floor(67108864 / capacity)
      for (let i = 0; i < ticks; i += chunk)
        field.repeat(Math.min(chunk, ticks - i), ...config.args)
      clock += ticks
      version++
    },
    async read(
      first = 0,
      length = count - first,
      columns = ['x', 'y', 'z', 'age', 'life', 'vx', 'vy', 'vz', 'tint'],
    ) {
      check()
      integer(first, 0, count - 1)
      integer(length, 1, count - first)
      const rows = await field.read(
        columns.map(k => 'spark.' + k),
        first,
        length,
      )
      return Object.fromEntries(Object.entries(rows).map(([key, col]) => [key.slice(6), col]))
    },
    dispose,
  })
}
