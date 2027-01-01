import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from '@veyra-lang/veyra'
import { createBehavior, bindBehavior, behaviorSource } from '@veyra-lang/engine/behavior'
import { ecsSource, bindECS } from '@veyra-lang/engine/ecs'
import { navSource } from '@veyra-lang/engine/nav'

const options = {
  agents: 3,
  tree: {
    selector: [
      { sequence: [{ if: 'visible' }, { action: 'chase' }] },
      { sequence: [{ if: 'lost' }, { wait: 2 }, { action: 'search' }], memory: true },
      { action: 'patrol' },
    ],
  },
}
test('priority decisions interrupt a patrol, wait exactly two ticks and resume a search', () => {
  const b = createBehavior(options)
  assert.deepEqual(b.step(0), {
    status: 'running',
    leaf: 9,
    action: 'patrol',
    age: 1,
    cancelled: null,
  })
  assert.equal(b.step(0).age, 2)
  assert.equal(b.step(1, ['visible']).action, 'chase')
  assert.deepEqual(b.step(0, ['visible']), {
    status: 'running',
    leaf: 4,
    action: 'chase',
    age: 1,
    cancelled: 'patrol',
  })
  assert.equal(b.step(0, ['lost']).cancelled, 'chase')
  const snap = b.snapshot()
  const hash = b.hash
  const replay = () => {
    assert.equal(b.step(0).age, 2)
    assert.equal(b.step(0).action, 'search')
    assert.equal(b.step(0).age, 2)
    assert.equal(b.step(0, ['visible']).cancelled, 'search')
    assert.equal(b.step(0, ['visible'], 'failure').action, 'patrol')
    assert.equal(b.step(0, [], 'success').status, 'success')
    assert.equal(b.step(0).age, 1)
    assert.equal(b.step(1, ['visible']).age, 2)
    assert.equal(b.step(2, []).age, 1)
    return b.hash
  }
  const result = replay()
  b.restore(snap)
  assert.equal(b.hash, hash)
  assert.equal(replay(), result)
  b.reset(1)
  assert.equal(b.step(1, ['visible']).age, 1)
})
test('remembered sequence distinguishes repeated actions and the selector can retain a fallback', () => {
  const same = createBehavior({
    tree: { sequence: [{ action: 'call' }, { wait: 1 }, { action: 'call' }], memory: true },
  })
  assert.equal(same.step(0).leaf, 2)
  assert.equal(same.step(0, [], 'success').leaf, 3)
  assert.equal(same.step(0).leaf, 4)
  assert.equal(same.step(0, [], 'success').status, 'success')
  assert.equal(same.step(0).leaf, 2)
  assert.equal(same.step(0, [], 'failure').status, 'failure')
  const memory = createBehavior({
    tree: { selector: [{ unless: 'lost' }, { action: 'idle' }], memory: true },
  })
  assert.equal(memory.step(0, ['lost']).action, 'idle')
  assert.equal(memory.step(0).action, 'idle')
  assert.equal(memory.step(0, [], 'failure').status, 'failure')
  assert.equal(memory.step(0).status, 'success')
  const nested = createBehavior({
    tree: {
      selector: [
        { sequence: [{ if: 'danger' }, { action: 'cover' }], memory: true },
        { sequence: [{ action: 'watch' }, { action: 'report' }], memory: true },
      ],
    },
  })
  assert.equal(nested.step(0).action, 'watch')
  assert.equal(nested.step(0, [], 'success').action, 'report')
  assert.equal(nested.step(0, ['danger']).cancelled, 'report')
  assert.equal(nested.step(0).action, 'cover')
  assert.equal(nested.step(0, [], 'failure').action, 'watch')
})
test('behavior, components and pathfinding share a single deterministic VM and restore together', () => {
  const entities = {
    capacity: 3,
    components: { actor: { x: 'real', z: 'real' } },
    groups: { guards: { include: ['actor'] } },
  }
  const kernel = navSource(
    ecsSource(
      behaviorSource(
        `
pub fn setup() {
  nvReset(8, 8, 0.0, 0.0, 1.0)
  nvSet(3, 0)
  ecSpawn(EC_actor)
  ec_actor[0].x = 0.5
  ec_actor[0].z = 0.5
}
pub fn run(px:real,pz:real) -> int {
    let i=ecRows_guards[0]
    let x=ec_actor[i].x
    let z=ec_actor[i].z
    let seen=nvSee(x,z,px,pz)
    let task=btStep(i,seen ? BT_IF_visible : 0,BT_RUNNING)
    if task == BT_DO_chase && nvPath(x,z,px,pz) > 1 {
        ec_actor[i].x=nvPoint[1].x
        ec_actor[i].z=nvPoint[1].z
    }
    return task
}
`,
        options,
      ),
      entities,
    ),
    { cells: 64, fields: 1, blockers: 1, points: 32 },
  )
  for (const optimize of [true, false]) {
    const vm = load(kernel, { optimize })
    const team = bindECS(vm, entities),
      decisions = bindBehavior(vm, options)
    vm.exports.setup()
    const saved = team.snapshot()
    const execute = () => {
      assert.equal(vm.exports.run(5.5, 0.5), decisions.actions.patrol)
      assert.equal(vm.exports.run(0.5, 4.5), decisions.actions.chase)
      assert.equal(team.lanes.actor.z[0], 4.5)
      assert.equal(vm.arrays.btCancel[0], decisions.actions.patrol)
      return decisions.hash
    }
    const hash = execute()
    team.restore(saved)
    assert.equal(execute(), hash)
  }
})
test('unknown facts, invalid trees, agents, outcomes and mismatched bindings are rejected', () => {
  const b = createBehavior(options)
  const clean = b.hash
  for (const call of [
    () => b.step(3),
    () => b.step(1.2),
    () => b.step(1, ['alien']),
    () => b.step(1, [], 'ended'),
    () => b.step(0, [], 'success'),
    () => b.reset(-1),
    () => b.restore({}),
    () => bindBehavior(b.vm, { agents: 3, tree: { action: 'chase' } }),
  ])
    assert.throws(call)
  assert.equal(b.hash, clean)
  assert.equal(b.vm.exports.btStep(0, 4, -2), -3)
  assert.equal(b.vm.exports.btReset(3), 0)
  const circular = { sequence: [] }
  circular.sequence.push(circular)
  const many = Array.from({ length: 32 }, (_, i) => ({ if: 'flag' + i }))
  for (const tree of [
    undefined,
    circular,
    { if: 'no()' },
    { unless: '' },
    { if: 'x', action: 'y' },
    { actions: [] },
    { selector: [] },
    { wait: 0 },
    { wait: 1.5 },
    { wait: 1, memory: true },
    { sequence: many },
    { selector: Array(255).fill({ action: 'idle' }) },
  ])
    assert.throws(() => createBehavior({ tree }))
  const upper = createBehavior({ tree: { sequence: many.slice(0, 31) } })
  assert.equal(upper.step(0, Object.keys(upper.facts)).status, 'success')
  assert.equal(upper.step(0, ['flag30']).status, 'failure')
})
