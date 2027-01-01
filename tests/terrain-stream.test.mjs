import test from 'node:test'
import assert from 'node:assert/strict'
import { createTerrainStream, createHeightfield } from '@veyra-lang/engine/terrain'
import { Group, Flat } from '@veyra-lang/engine/render'

const settle = () => new Promise(resolve => setImmediate(resolve))
const names = stream => stream.group.children.map(n => n.children[0].name).sort()
function scene() {
  const alive = new Set(),
    removed = []
  function tile(name, bytes = 10) {
    const group = new Group()
    group.name = name
    alive.add(group)
    return {
      group,
      bytes,
      dispose() {
        if (!alive.delete(group)) throw Error('double release')
        removed.push(name)
      },
    }
  }
  return { alive, removed, tile }
}
test('terrain stays local to the nearest tiles with bounded queue and storage', async () => {
  const { alive, tile } = scene()
  let active = 0,
    peak = 0
  const s = createTerrainStream({
    tileSize: 8,
    radius: 1,
    maxTiles: 7,
    maxBytes: 50,
    concurrency: 3,
    async load(x, z) {
      active++
      peak = Math.max(active, peak)
      await settle()
      active--
      return tile(x + ',' + z)
    },
  })
  const root = new Group().add(s.group)
  assert.ok(s.move(0, 0))
  assert.equal(s.idle(), s.idle())
  assert.equal(s.move(3.9, -4), false)
  const initial = await s.idle()
  assert.equal(peak, 3)
  assert.equal(initial.retained, 5)
  assert.equal(initial.limited, 4)
  assert.deepEqual(names(s), ['-1,0', '0,-1', '0,0', '0,1', '1,0'])
  for (let step = -20; step < 25; step++) {
    s.move(step * 8, step * 8)
    const r = await s.idle()
    assert.equal(r.visible, 5)
    assert.equal(r.queued, 0)
    assert.equal(r.bytes, 50)
    assert.equal(alive.size, 5)
    assert.ok(names(s).includes(step + ',' + step))
    for (const node of s.group.children) {
      const [i, j] = node.children[0].name.split(',').map(Number)
      assert.equal(node.position.x, i * 8)
      assert.equal(node.position.z, j * 8)
    }
  }
  s.dispose()
  s.dispose()
  assert.equal(root.children.length, 0)
  assert.equal(alive.size, 0)
  assert.equal(s.stats.lastDisposalError, null)
  assert.throws(() => s.move(2, 3))
})
test('late results are released after a turn, invalidation or disposal, even when the loader ignores abort', async () => {
  const { alive, removed, tile } = scene()
  const calls = []
  const s = createTerrainStream({
    tileSize: 1,
    radius: 0,
    concurrency: 2,
    maxTiles: 1,
    load: (x, z, signal) => new Promise(done => calls.push({ done, x, z, signal })),
  })
  s.move(0, 0)
  await settle()
  s.move(1, 1)
  await settle()
  s.move(0, 0)
  await settle()
  assert.equal(calls.length, 2)
  assert.ok(calls.every(r => r.signal.aborted))
  calls[0].done(tile('stale-root'))
  await settle()
  assert.equal(calls.length, 3)
  calls[2].done(tile('new-root'))
  calls[1].done(tile('stale-far'))
  await s.idle()
  assert.deepEqual(names(s), ['new-root'])
  assert.deepEqual(removed, ['stale-root', 'stale-far'])
  s.invalidate(0, 0)
  await settle()
  assert.equal(alive.size, 0)
  s.invalidate(0, 0)
  await settle()
  assert.equal(calls.length, 5)
  s.dispose()
  const done = s.idle()
  calls[4].done(tile('disposed'))
  calls[3].done(tile('replaced'))
  assert.equal((await done).closed, true)
  assert.equal(s.stats.bytes, 0)
  assert.equal(s.stats.cancelled, 4)
  assert.equal(alive.size, 0)
  assert.equal(s.stats.lastDisposalError, null)
})
test('completion order never knocks out a closer tile; oversize results and failures have explicit states', async () => {
  const { tile, alive } = scene()
  let finish,
    good = false
  const s = createTerrainStream({
    tileSize: 100,
    maxBytes: 25,
    concurrency: 9,
    load(x, z) {
      if (x === 0 && z === 0) return new Promise(done => (finish = done))
      if (x === 0 && z === -1 && !good) throw Error('tile 0,-1 unavailable')
      return tile(x + ',' + z, z === 1 ? 30 : 10)
    },
  })
  s.move(0, 0)
  await settle()
  finish(tile('centre'))
  await s.idle()
  assert.deepEqual(names(s), ['-1,0', 'centre'])
  assert.equal(s.stats.failures, 1)
  assert.equal(s.failures().get('0,-1').message, 'tile 0,-1 unavailable')
  good = true
  s.retry()
  await s.idle()
  assert.equal(s.stats.failures, 0)
  assert.deepEqual(names(s), ['0,-1', 'centre'])
  assert.equal(alive.size, 2)
  s.dispose()
  assert.equal(alive.size, 0)
})
test('a cached generated terrain tile reattaches without loading and releases its geometry on eviction', async () => {
  const m = new Flat(),
    h = createHeightfield(new Float32Array(17 ** 2))
  const seen = [],
    disposed = []
  const stream = createTerrainStream({
    tileSize: 16,
    radius: 0,
    maxTiles: 2,
    load(i, j) {
      seen.push(i)
      const l = h.lod(m, [{ distance: 0 }, { distance: 25, error: 0.1 }])
      l.meshes[0].geometry.listen(() => disposed.push(i))
      return l
    },
  })
  for (const x of [0, 16, 0, 32]) {
    stream.move(x, 0)
    await stream.idle()
  }
  assert.deepEqual(seen, [0, 1, 2])
  assert.deepEqual(disposed, [1])
  assert.equal(stream.stats.visible, 1)
  assert.ok(stream.stats.bytes > 0)
  stream.dispose()
  assert.equal(disposed.length, 3)
})
test('malformed tile responses are bounded and synchronous failures cannot overflow the call stack', async () => {
  const stream = createTerrainStream({
    tileSize: 1,
    radius: 16,
    load() {
      throw Error('missing')
    },
  })
  stream.move(1, 1)
  assert.equal((await stream.idle()).failures, 1089)
  stream.dispose()
  assert.equal(stream.stats.failures, 0)
  const bad = createTerrainStream({
    tileSize: 1,
    radius: 0,
    load: () => ({ group: new Group(), bytes: NaN, dispose() {} }),
  })
  bad.move(0, 0)
  assert.equal((await bad.idle()).failures, 1)
  assert.equal(bad.stats.released, 1)
  bad.dispose()
  assert.throws(() => createTerrainStream({ tileSize: 0, load() {} }))
  assert.throws(() => createTerrainStream({ tileSize: 256, load() {}, radius: 17 }))
})
