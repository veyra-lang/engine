import assert from 'node:assert/strict'
import test from 'node:test'
import { createSceneRoom, applyScenePatch } from '@veyra-lang/engine/coedit'
import { sampleScene } from '@veyra-lang/engine/templates'
import { capture, inspect, readProject } from '@veyra-lang/engine/prefabs'
import { Stage } from '@veyra-lang/engine/runtime'

const one = (field, value, id = 'apricot') => ({ field, value, id })
const edit = (peer, base, ...edits) => peer.commit({ base, edits })
const tree = room => room.snapshot().project.level.nodes.find(n => n.id === 'apricot')
test('Edits rebase by node and field, preserve linked copies and run as normal saved projects', () => {
  const source = capture(sampleScene(), 'grove')
  const room = createSceneRoom(source)
  const a = room.join(),
    b = room.join()
  let view = room.snapshot()
  const original = tree(room)
  const first = edit(a, 0, one('x', 1.1), one('color', '#090b42'))
  const second = edit(b, 0, one('name', 'Ольха'), one('x', 5, 'maple'))
  assert.equal(second.revision, 2)
  assert.throws(() => applyScenePatch(view, second.patch), /Out-of-order/)
  view = applyScenePatch(view, first.patch)
  assert.throws(() => applyScenePatch(view, first.patch), /Out-of-order/)
  view = applyScenePatch(view, second.patch)
  assert.deepEqual(view, room.snapshot())
  assert.deepEqual(view.project.instances, source.instances)
  assert.deepEqual(
    inspect(view.project, 'grove')
      .overrides.map(c => c.field)
      .sort(),
    ['color', 'name', 'x'],
  )
  const stage = new Stage(readProject(JSON.stringify(view.project)).level)
  assert.equal(stage.objects.find(n => n.id === 'apricot').name, 'Ольха')
  stage.dispose()
  view.project.level.nodes.length = 0
  first.patch.edits[0].value = 23
  assert.equal(tree(room).x, 1.1)
  assert.equal(a.undo().patch.type, 'undo')
  assert.deepEqual(tree(room), { ...original, name: 'Ольха' })
  assert.equal(a.redo().patch.edits[0].value, 1.1)
  assert.equal(tree(room).name, 'Ольха')
})
test('Stale conflicts reject the whole transaction. Equal goals and no-op writes do not claim ownership', () => {
  const room = createSceneRoom(sampleScene())
  const a = room.join(),
    b = room.join()
  edit(a, 0, one('y', 1))
  const stable = room.snapshot()
  const stale = edit(b, 0, one('y', 3), one('name', 'B'))
  assert.deepEqual(stale, { ok: false, revision: 1, conflicts: [{ ...one('y', 3), current: 1 }] })
  assert.deepEqual(edit(b, 0, one('y', 1)), { ok: true, revision: 1, patch: null })
  assert.deepEqual(room.snapshot(), stable)
  assert.equal(b.state().undo, 'empty')
  a.undo()
  assert.equal(edit(b, 0, one('y', 3)).ok, false)
  assert.equal(edit(b, 2, one('y', 3)).ok, true)
  assert.equal(a.state().redo, 'blocked')
  assert.equal(a.redo().ok, false)
  assert.equal(tree(room).y, 3)
  b.undo()
  assert.equal(a.redo().ok, true)
  assert.equal(tree(room).y, 1)
})
test('Undo and redo inspect every ownership token, even when a different editor writes back an identical value', () => {
  const room = createSceneRoom(sampleScene())
  const a = room.join(),
    b = room.join()
  edit(a, 0, one('x', 1), one('y', 4))
  edit(a, 1, one('y', 5))
  edit(b, 2, one('y', 8))
  edit(b, 3, one('y', 5))
  assert.equal(a.state().undo, 'blocked')
  assert.equal(a.undo().ok, false)
  b.undo()
  b.undo()
  a.undo()
  assert.deepEqual([tree(room).x, tree(room).y], [1, 4])
  a.undo()
  assert.deepEqual([tree(room).x, tree(room).y], [-2.4, 0])
  assert.equal(b.state().redo, 'blocked')
  a.redo()
  a.redo()
  assert.equal(b.redo().ok, true)
  assert.deepEqual([tree(room).x, tree(room).y], [1, 8])
  b.leave()
  assert.equal(a.undo().ok, false)
  assert.throws(() => b.undo(), /left/)
  assert.equal(room.join().state().undo, 'empty')
})
test('Malformed, oversized and out-of-budget transactions leave scene and histories untouched', () => {
  const room = createSceneRoom(sampleScene(), { capacity: 2, history: 2 })
  const a = room.join(),
    b = room.join()
  assert.throws(() => room.join(), /full/)
  assert.throws(() => createSceneRoom(sampleScene(), { history: 0 }))
  b.leave()
  b.leave()
  assert.equal(room.size, 1)
  assert.equal(room.join().id, 3)
  const stable = room.snapshot()
  for (const bad of [
    one('script', ''),
    one('__proto__', {}),
    one('height', 3, 'pilot'),
    one('name', null),
    one('x', null),
    one('z', '5'),
    one('width', -1),
    one('name', ''),
    one('color', '#00'),
    one('x', Infinity),
    one('height', 180),
    one('x', 2, 'missing'),
    one('channel', 4),
    one('x', {}),
    null,
  ]) {
    assert.throws(() => edit(a, 0, one('name', 'A', 'grove'), bad))
  }
  for (const base of [1, -1, NaN, 1.2, null]) assert.throws(() => edit(a, base, one('x', 1)))
  assert.throws(() => edit(a, 0))
  assert.throws(() => edit(a, 0, one('x', 1), one('x', 2)))
  assert.throws(() => edit(a, 0, ...Array(33).fill(one('y', 2))))
  assert.deepEqual(stable, room.snapshot())
  assert.equal(a.state().undo, 'empty')
  for (let i = 0; i < 3; i++) edit(a, i, one('x', i))
  a.undo()
  a.undo()
  assert.equal(a.undo().patch, null)
  assert.equal(tree(room).x, 0)
  edit(a, 5, one('name', 'Клён'))
  assert.equal(a.state().redo, 'empty')
})
test('Four interleaved editors converge after every accepted patch and recover after loss', () => {
  const room = createSceneRoom(sampleScene(), { history: 4 })
  const editors = Array.from({ length: 4 }, () => room.join())
  const clients = editors.map(() => room.snapshot())
  let seed = 70841
  const int = n =>
    Math.floor(((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * n)
  let gaps = 0,
    changed = 0,
    conflicts = 0
  for (let i = 0; i < 480; i++) {
    const peer = editors[int(4)],
      action = int(10)
    const result =
      action < 2
        ? peer.undo()
        : action < 4
          ? peer.redo()
          : edit(
              peer,
              Math.max(room.revision - int(7), 0),
              one(['x', 'y', 'z'][int(3)], int(20), int(2) ? 'apricot' : 'sign'),
            )
    if (!result.ok) {
      conflicts++
      continue
    }
    if (!result.patch) continue
    changed++
    const ref = room.snapshot()
    for (let i = 0; i < clients.length; i++) {
      if (int(20) === 0) continue
      if (clients[i].revision !== ref.revision - 1) {
        assert.throws(() => applyScenePatch(clients[i], result.patch), /Out-of-order/)
        clients[i] = room.snapshot()
        gaps++
      } else clients[i] = applyScenePatch(clients[i], result.patch)
      assert.deepEqual(clients[i], ref)
    }
  }
  assert.ok(gaps > 20 && changed > 200 && conflicts > 60)
})
