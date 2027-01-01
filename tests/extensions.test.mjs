import test from 'node:test'
import assert from 'node:assert/strict'
import {
  toolInput,
  runPositionTool,
  applyPositionTool,
  extensionLimits,
} from '@veyra-lang/engine/extensions'
import { positionExamples } from '../web/studio/position-examples.mjs'
import { sampleScene } from '@veyra-lang/engine'
import { templates, Board } from '../web/studio/games/project.mjs'
import { Document } from '../web/studio/document.mjs'

const program = body => 'pub fn arrange(count: int, selected: int, amount: double) { ' + body + ' }'

test('A Veyra tool receives numeric groups and parent indices, moves only the selected siblings and leaves labels untouched', () => {
  const a = [
    { id: 'house', x: 0, y: 1, z: 15, kind: 'group' },
    { id: 'a', x: -3, y: -5, z: 0.75, kind: 'tree', parent: 'house', name: 'Cedar' },
    { id: 'b', x: 0, y: 4, z: 1, kind: 'tree', parent: 'house' },
    { id: 'c', x: 17, y: 1, z: 1, kind: 'tree', parent: 'house' },
    { id: 'd', x: 61, y: 1, z: 1, kind: 'tree' },
  ]
  const prior = structuredClone(a)
  const input = toolInput(a, 'b')
  assert.deepEqual(input.rows[1], [-3, -5, 0.75, 1, 0])
  const { ids, ...data } = input
  assert.ok(!JSON.stringify(data).includes('Cedar') && !JSON.stringify(data).includes('house'))
  const record = runPositionTool(positionExamples[1][1], data, 5)
  assert.ok(record.used > 0 && record.used < extensionLimits.fuel)
  assert.deepEqual(record.moves, [
    { index: 1, axis: 'x', from: -3, to: -5 },
    { index: 3, axis: 'x', from: 17, to: 5 },
  ])
  const current = applyPositionTool(a, input, record)
  assert.deepEqual(
    current.map(r => r.x),
    [0, -5, 0, 5, 61],
  )
  assert.equal(current[1].name, 'Cedar')
  assert.deepEqual(a, prior)
  assert.deepEqual(
    ids,
    a.map(x => x.id),
  )
})
test('A failed, stale, ambiguous or oversized preview never changes the authoring scene', () => {
  const points = templates.sparks.create().objects
  const before = structuredClone(points),
    input = toolInput(points, 'lamp1', 2)
  const run = code => runPositionTool(code, input, 2)
  assert.throws(() => run(program('while true { points[0].x += amount }')), /ran out/)
  assert.throws(() => run(program('points[0].z=amount')), /depth/)
  assert.throws(() => run('pub fn arrange() {}'), /Define/)
  assert.throws(() => run(program('points[20].x = amount')), /bounds/)
  assert.throws(() => run(program('points[count].x = amount')))
  assert.throws(() => run('a'.repeat(extensionLimits.source + 1)), /16 KiB/)
  assert.throws(() => run('true'), /Expected|expected|definition|declaration/i)
  assert.throws(() => run(program('points[0].x=1.0e35f64')), /finite/)
  const result = run(program('points[0].x+=amount; points[1].y-=amount'))
  assert.equal(result.moves.length, 2)
  const tamper = move => ({ ...result, moves: [...result.moves, move] })
  assert.throws(() =>
    applyPositionTool(points, input, tamper({ ...result.moves[0], axis: 'source' })),
  )
  assert.throws(() => applyPositionTool(points, input, tamper(result.moves[0])))
  assert.throws(() =>
    applyPositionTool(
      points,
      input,
      tamper({ index: 2, axis: 'y', from: points[2].y, to: Infinity }),
    ),
  )
  assert.throws(() => applyPositionTool(points, input, result, { limit: 1 }))
  for (const patch of [{ x: 0 }, { id: 'reused' }]) {
    const stale = structuredClone(points)
    Object.assign(stale[3], patch)
    assert.throws(() => applyPositionTool(stale, input, result), /changed/)
  }
  assert.deepEqual(points, before)
  assert.deepEqual(run(program('points[0].x+=amount; points[1].y-=amount')), result)
})
test('All built-in tools support the full point capacity and a single undo restores both editor formats', () => {
  const rows = Array.from({ length: 4096 }, (_, i) => ({
    id: 'p' + i,
    x: 3 * i + 0.26,
    y: 1,
    z: 0,
    kind: 'beam',
  }))
  for (const [, tool] of positionExamples) {
    const input = toolInput(rows, 'p2050')
    const result = runPositionTool(tool, input, 2)
    assert.ok(result.used <= extensionLimits.fuel && result.moves.length)
    assert.equal(applyPositionTool(rows, input, result).length, rows.length)
  }
  assert.throws(() => toolInput([...rows, rows[0]], 'p0'))
  const scene = new Document(sampleScene('orchard'))
  const old = scene.level
  const input = toolInput(old.nodes, scene.id)
  const first = runPositionTool(positionExamples[2][1], input, 0.5)
  assert.ok(first.moves.length > 10)
  assert.ok(
    scene.edit((_, level) => {
      level.nodes = applyPositionTool(level.nodes, input, first)
    }),
  )
  assert.equal(scene.past.length, 1)
  assert.ok(scene.undo())
  assert.deepEqual(scene.level, old)
  const doc = new Board(templates.sparks.create())
  const initial = doc.project,
    board = toolInput(initial.objects, 'lamp1', 2)
  const second = runPositionTool(positionExamples[1][1], board, 73)
  assert.ok(
    doc.edit(p => {
      p.objects = applyPositionTool(p.objects, board, second)
    }),
  )
  assert.deepEqual(
    doc.project.objects.map(p => p.x),
    [94, 167, 240, 313, 386],
  )
  assert.ok(doc.undo())
  assert.deepEqual(doc.project, initial)
  doc.dispose()
  scene.game.dispose()
})
