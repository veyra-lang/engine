import test from 'node:test'
import assert from 'node:assert/strict'
import { make } from './prefabs-fixture.mjs'
import { node } from '../packages/engine/scene.mjs'
import { Stage } from '../packages/engine/runtime.mjs'
import * as P from '@veyra-lang/engine/prefabs'
const source = (mode = '3d') => P.capture(P.capture(make(mode), 'tree', 'Oak'), 'outer', 'Fence')
const members = [
  { key: 'base', template: 'component2' },
  { key: 'left', template: 'component1', parent: 'base', at: { x: -2 } },
  { key: 'right', template: 'component1', parent: 'base', at: { x: 2 } },
]
const pair = [
  { key: 'one', template: 'component3' },
  { key: 'two', template: 'component3', parent: 'one', at: { z: 2 } },
]
const assemble = mode => P.compose(P.compose(source(mode), 'Pair', members), 'Grove', pair)
const get = (p, id) => p.level.nodes.find(n => n.id === id)
const child = (instance, key) => new Map(instance.parts).get(key)
const error = code => err => err instanceof P.PrefabError && err.code === code
for (const mode of ['2d', '3d'])
  test(
    'Nested updates in ' +
      mode +
      ' retain local edits across two dependency levels, stable part references and repeated members',
    () => {
      let p = P.place(assemble(mode), 'component4', { count: 2, step: { x: 6 } })
      assert.deepEqual(P.readProject(JSON.stringify(p)), p)
      const first = p.instances[2],
        second = p.instances[3]
      const one = 'one_right_part2',
        two = 'two_right_part2'
      const custom = child(first, one),
        common = child(second, one)
      get(p, custom).height = 1.77
      get(p, 'grass').height = 2.17
      get(p, 'grass').color = '#bc1b2f'
      const report = P.preview(p, { kind: 'publish', root: 'grass' })
      assert.equal(report.copies.length, 2)
      assert.ok(report.kept >= 1)
      const after = P.apply(p, report)
      assert.notEqual(get(p, common).height, 2.17)
      assert.deepEqual(
        after.templates.map(t => t.version),
        [2, 1, 2, 2],
      )
      assert.equal(get(after, custom).height, 1.77)
      assert.equal(get(after, custom).color, '#bc1b2f')
      assert.equal(get(after, common).height, 2.17)
      assert.equal(get(after, child(first, two)).height, 2.17)
      assert.equal(P.inspect(after, custom).overrides.length, 1)
      assert.equal(P.inspect(after, common).overrides.length, 0)
      assert.equal(get(P.revert(after, custom), custom).height, 2.17)
      assert.equal(get(after, child(second, 'two_left_part1')).x, -2)
      assert.throws(() => P.publish(after, custom), error('dependency'))
      assert.throws(() => P.forget(after, 'component1'), error('dependency'))
      const exportFile = P.exportPrefab(after, 'component4')
      assert.ok(!('members' in exportFile.template))
      assert.equal(P.readPrefab(JSON.stringify(exportFile)).template.nodes.length, 10)
      const portable = P.importPrefab(make(mode), exportFile)
      assert.equal(P.place(portable, 'component1').level.nodes.length, make(mode).nodes.length + 10)
      const stage = new Stage(P.bakeLevel(after))
      assert.ok(stage)
      stage.dispose?.()
    },
  )
test('Publication across multiple nested levels propagates additions and removals transactionally', () => {
  let p = P.place(assemble(), 'component4')
  const extra = node('grass', { id: 'newGrass', parent: 'tree' })
  p.level.nodes.push(extra)
  const after = P.publish(p, 'tree')
  assert.equal(after.level.nodes.length, p.level.nodes.length + 4)
  const latest = after.instances.at(-1)
  const key = 'one_left_part3',
    local = child(latest, key)
  get(after, local).width = 3.4
  after.level.nodes = after.level.nodes.filter(n => n.id !== 'newGrass')
  const removed = P.reconcile(P.publish(p, 'tree'), after.level)
  const snapshot = JSON.stringify(removed)
  assert.throws(() => P.publish(removed, 'tree'), error('reference'))
  assert.equal(JSON.stringify(removed), snapshot)
  get(removed, local).width = extra.width
  const pruned = P.publish(removed, 'tree')
  assert.equal(pruned.level.nodes.length, p.level.nodes.length - 1)
  assert.ok(!get(pruned, local))
})
test('Nested events and ports keep independent prefixes and remapped local channels', () => {
  const scene = make()
  scene.nodes.push(node('wall', { id: 'roadTarget' }))
  const a = P.capture(scene, 'arch')
  let p = P.compose(a, 'Two gates', [
    { key: 'g1', template: 'component1' },
    { key: 'g2', template: 'component1', parent: 'g1', channels: [[3, 5]], at: { x: 6 } },
  ])
  const both = p.templates[1]
  const sources = both.nodes.filter(n => n.kind === 'switch')
  assert.deepEqual(
    sources.map(n => n.channel),
    [3, 5],
  )
  assert.deepEqual(
    both.ports.map(n => n.key),
    ['g1_socket1', 'g2_socket1'],
  )
  assert.equal(both.actions.length, 6)
  assert.throws(() => P.place(p, both.id), error('target'))
  p = P.place(p, both.id, {
    targets: [
      ['g1_socket1', 'roadTarget'],
      ['g2_socket1', 'outer'],
    ],
  })
  const gates = p.instances.at(-1)
  const lamps = p.level.actions.filter(
    a =>
      a.do === 'disable' && [child(gates, 'g1_part4'), child(gates, 'g2_part4')].includes(a.source),
  )
  assert.deepEqual(
    lamps.map(a => a.target),
    ['roadTarget', 'outer'],
  )
  assert.equal(new Set(gates.channels.map(([, v]) => v)).size, 2)
})
test('Nested files reject forged flat nodes, missing dependencies, cycles and excessive expansion', () => {
  const p = assemble()
  for (const edit of [
    t => (t[2].nodes[1].width = 99),
    t => (t[2].members[1].template = 'missing'),
    t => (t[2].members[0].template = t[3].id),
    t => (t[2].members[1].key = 'base'),
    t => (t[2].members[1].at.x = Infinity),
    t => (t[2].members[2].parent = 'right'),
    t => (t[2].members[1].part = 'missing'),
    t => (t[2].members[0].data = 'extra'),
    t => (t[2].members[0].key = 'a_b'),
    t => (t[2].members = []),
  ]) {
    const q = structuredClone(p)
    edit(q.templates)
    assert.throws(() => P.readProject(q))
  }
  const repeat = (id, n) =>
    Array.from({ length: n }, (_, i) => ({
      key: 'b' + i,
      template: id,
      ...(i ? { parent: 'b0' } : {}),
    }))
  const many = P.compose(p, 'Many', repeat('component4', 40))
  assert.throws(() => P.compose(many, 'Too many', repeat('component5', 6)), error('budget'))
  assert.deepEqual(P.readProject(p), p)
})
