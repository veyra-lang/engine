import { Group, Node } from './scene.mjs'

function check(n, min, max) {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw RangeError('Invalid terrain streaming capacity or index.')
  return n
}
const coord = (x, z) => x + ',' + z
// Tile centres are integer multiples of tileSize. A resource belongs to one
// request, including an aborted request which finishes after a newer one.
export function createTerrainStream({
  tileSize,
  load,
  radius = 1,
  concurrency = 3,
  maxTiles = (2 * radius + 1) ** 2 + 8,
  maxBytes = 64 * 1024 * 1024,
}) {
  if (!Number.isFinite(tileSize) || tileSize <= 0 || tileSize > 1e6)
    throw RangeError('Expected a positive tile size.')
  if (typeof load !== 'function') throw TypeError('Supply a terrain loader.')
  check(radius, 0, 16)
  check(concurrency, 1, 16)
  check(maxTiles, 1, 4096)
  check(maxBytes, 1, Number.MAX_SAFE_INTEGER)
  const group = new Group(),
    cache = new Map(),
    pending = new Set(),
    failed = new Map()
  const running = new Map(),
    limited = new Set()
  let waiting, settle
  let wanted = new Map(),
    x,
    z,
    closed = false,
    bytes = 0,
    loaded = 0,
    released = 0,
    cancelled = 0,
    lastDisposalError = null
  function dispose(tile) {
    released++
    try {
      tile.dispose()
    } catch (error) {
      lastDisposalError = error
    }
  }
  function drop(id) {
    const item = cache.get(id)
    if (!item) return
    cache.delete(id)
    bytes -= item.bytes
    item.holder.removeFromParent()
    item.holder.remove(item.tile.group)
    dispose(item.tile)
  }
  function cancel(job) {
    if (job.signal.aborted) return
    cancelled++
    running.delete(job.id)
    job.controller.abort()
  }
  function accept(job, tile) {
    const { id } = job
    if (
      !tile ||
      typeof tile.dispose !== 'function' ||
      !(tile.group instanceof Node) ||
      tile.group.parent ||
      tile.group === group
    )
      throw TypeError('Expected a unique detached group, its byte count and a disposer.')
    if (closed || job.signal.aborted || running.get(id) !== job || !wanted.has(id)) {
      dispose(tile)
      return
    }
    const size = tile.bytes
    if (!Number.isSafeInteger(size) || size < 0) {
      dispose(tile)
      throw RangeError('Tile byte count must be a non-negative integer.')
    }
    // Late far-away loads must never evict a closer tile. Prove that the
    // new tile fits before releasing any currently resident resources.
    const priority = wanted.get(id).rank
    const victims = []
    let free = maxBytes - bytes
    if (size > maxBytes || priority >= maxTiles) {
      limited.add(id)
      dispose(tile)
      return
    }
    if (size > free || cache.size >= maxTiles) {
      const candidates = [...cache.keys()].filter(k => (wanted.get(k)?.rank ?? Infinity) > priority)
      candidates.sort(
        (a, b) => (wanted.get(b)?.rank ?? Infinity) - (wanted.get(a)?.rank ?? Infinity),
      )
      for (const k of candidates) {
        victims.push(k)
        free += cache.get(k).bytes
        if (size <= free && cache.size - victims.length < maxTiles) break
      }
      if (size > free || cache.size - victims.length >= maxTiles) {
        limited.add(id)
        dispose(tile)
        return
      }
    }
    for (const victim of victims) {
      if (wanted.has(victim)) limited.add(victim)
      drop(victim)
    }
    const holder = new Group()
    holder.position.set(job.x * tileSize, 0, job.z * tileSize)
    holder.add(tile.group)
    group.add(holder)
    cache.set(id, { tile, holder, bytes: size })
    loaded++
    bytes += size
  }
  function stats() {
    let visible = 0,
      queued = 0
    for (const { id, rank } of wanted.values()) {
      if (cache.get(id)?.holder.parent === group) visible++
      else if (rank < maxTiles && !running.has(id) && !failed.has(id) && !limited.has(id)) queued++
    }
    return {
      x,
      z,
      visible,
      queued,
      retained: cache.size,
      bytes,
      pending: pending.size,
      limited: limited.size,
      failures: failed.size,
      loaded,
      released,
      cancelled,
      closed,
      lastDisposalError,
    }
  }
  async function run(job) {
    pending.add(job)
    running.set(job.id, job)
    try {
      // Also defer a synchronous failure. Re-entering the pump inline
      // would recurse through all missing tiles at once.
      await Promise.resolve()
      if (job.signal.aborted || closed) return
      const tile = await load(job.x, job.z, job.signal)
      accept(job, tile)
    } catch (error) {
      if (!job.signal.aborted && !closed && wanted.has(job.id)) failed.set(job.id, error)
    } finally {
      pending.delete(job)
      if (running.get(job.id) === job) running.delete(job.id)
      request()
    }
  }
  function request() {
    if (!closed)
      for (const dest of wanted.values()) {
        if (pending.size >= concurrency) break
        const { id, rank } = dest
        if (cache.has(id) || running.has(id) || failed.has(id) || limited.has(id)) continue
        if (rank >= maxTiles) {
          limited.add(id)
          continue
        }
        const controller = new AbortController()
        void run({ ...dest, controller, signal: controller.signal })
      }
    if (!pending.size && settle) {
      settle(stats())
      settle = waiting = null
    }
  }
  function alive() {
    if (closed) throw Error('This stream was disposed.')
  }
  function move(worldX, worldZ) {
    alive()
    if (!Number.isFinite(worldX) || !Number.isFinite(worldZ))
      throw RangeError('Invalid terrain position.')
    const a = check(Math.floor(worldX / tileSize + 0.5), -1e7, 1e7)
    const b = check(Math.floor(worldZ / tileSize + 0.5), -1e7, 1e7)
    if (x === a && z === b) return false
    x = a
    z = b
    const plan = []
    for (let j = -radius; j <= radius; j++)
      for (let i = -radius; i <= radius; i++)
        plan.push({ id: coord(x + i, z + j), x: x + i, z: z + j, distance: i * i + j * j })
    plan.sort((a, b) => a.distance - b.distance)
    wanted = new Map(plan.map((tile, rank) => [tile.id, { ...tile, rank }]))
    limited.clear()
    for (const id of failed.keys()) if (!wanted.has(id)) failed.delete(id)
    for (const job of pending)
      if (!wanted.has(job.id) || wanted.get(job.id).rank >= maxTiles) cancel(job)
    for (const { id, rank } of wanted.values()) if (rank >= maxTiles) limited.add(id)
    for (const [id, item] of cache)
      if (!wanted.has(id) || limited.has(id)) item.holder.removeFromParent()
    for (const { id } of wanted.values()) {
      if (limited.has(id)) continue
      const item = cache.get(id)
      if (!item) continue
      cache.delete(id)
      cache.set(id, item)
      if (!item.holder.parent) group.add(item.holder)
    }
    request()
    return true
  }
  return {
    group,
    move,
    get stats() {
      return stats()
    },
    failures() {
      return new Map(failed)
    },
    idle() {
      if (!pending.size) return Promise.resolve(stats())
      return (waiting ??= new Promise(resolve => (settle = resolve)))
    },
    retry() {
      alive()
      failed.clear()
      request()
    },
    invalidate(i, j) {
      alive()
      const id = coord(check(i, -1e8, 1e8), check(j, -1e8, 1e8))
      const job = running.get(id)
      if (job) cancel(job)
      drop(id)
      failed.delete(id)
      limited.clear()
      request()
    },
    dispose() {
      if (closed) return
      closed = true
      wanted.clear()
      failed.clear()
      limited.clear()
      group.removeFromParent()
      for (const job of pending) cancel(job)
      for (const id of cache.keys()) drop(id)
      request()
    },
  }
}
