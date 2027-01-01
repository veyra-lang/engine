import assert from 'node:assert/strict'

// Compare properties of the image, not GPU-specific rasterisation hashes.
export function assertOptics(row) {
  const { focus: f, mirror, history: h, cleanup, disposed } = row
  assert.equal(f.d0, 4)
  assert.equal(f.d1, 10)
  assert.ok(f.front[0] > f.front[1] * 2)
  assert.ok(f.back[1] > f.back[0] * 2)
  assert.equal(f.reset.changes, 0)
  assert.equal(f.halo.length, 2)
  for (const p of f.halo) {
    assert.equal(p.pixels, 9360)
    assert.equal(p.changed, 0)
    assert.ok(p.peak <= 3)
  }
  assert.equal(mirror.length, 3)
  for (const view of mirror) {
    assert.equal(view.passes, 1)
    assert.ok(view.visiblePixels > 300 && view.nearest < 1.5)
    assert.equal(view.hidden.changes, 0)
  }
  for (const [mode, bytes] of Object.entries({ mesh: 0, vertices: 288, instances: 128 })) {
    const t = row[mode]
    assert.equal(t.passes, 1)
    assert.ok(t.trail > 240 && t.rightEdge > 240)
    assert.equal(t.bytes, bytes)
    assert.equal(t.delta.right, 0)
    assert.equal(t.repeat.changes, 0)
    assert.equal(t.untrack.changes, 0)
    assert.equal(t.released, 0)
  }
  assert.deepEqual(h.size, [477, 237])
  assert.equal(h.repeat, 0)
  assert.ok(h.edge > 100)
  assert.deepEqual(h.hidden, [0, 0, 0])
  assert.deepEqual(h.revealed, [0, 0, 0, 0])
  assert.equal(h.release, 0)
  const zero = { buffers: 0, programs: 0, textures: 0, targets: 0, workspace: 0 }
  assert.equal(cleanup.length, 6)
  for (const snapshot of cleanup) assert.deepEqual({ ...snapshot, workspace: 0 }, zero)
  assert.deepEqual(disposed, zero)
}
