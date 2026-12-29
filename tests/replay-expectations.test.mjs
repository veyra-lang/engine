import test from 'node:test'
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { Game } from '@veyra-lang/engine/play'
import { evaluate, serve } from '../packages/studio/agent/session.mjs'

// A tap on the fourth tick collects a note. Vertical movement is a separate
// exposed observation and returns to zero on the next step.
function record({ tap = true, ticks = 8, extra = 0 } = {}) {
  const keys = Array.from({ length: extra }, (_, i) => 'meter' + i)
  const project = {
    format: 'veyra.game.1',
    name: 'Paper chime',
    width: 256,
    height: 128,
    hz: 60,
    actions: [{ id: 'tap', keys: ['Space'] }],
    values: ['score', 'lift', ...keys].map(id => ({ id })),
    outcome: { read: 'resultCode' },
    source: `state score = 0
state lift = 0
state resultCode = 0
${keys.map(name => 'state ' + name + ' = 0').join('\n')}

fn credit(perfect: bool) -> int = perfect ? 4 : 1
fn start() {
    score = 0
    lift = 0
    resultCode = 0
}
fn advance(command: int) {
    lift = 0
    if playHeld(command, ACT_tap) { score += credit(playTick == 4) }
}

test "ordinary credit" { assert credit(false) == 1 }
`,
  }
  const game = new Game(project)
  try {
    for (let i = 1; i <= ticks; i++) assert.equal(game.step(tap && i === 4 ? 1 : 0), true)
    return JSON.stringify(game.replay())
  } finally {
    game.dispose()
  }
}

async function proposal(tape) {
  const focus = await evaluate(tape, 'game_rule', { target: 'credit' })
  assert(focus.ok)
  return {
    target: 'credit',
    revision: focus.revision,
    replacement: '= perfect ? 7 : 1',
    tests: 'test "clean note" { assert credit(true) == 7 }',
    only: ['score'],
  }
}

test('only checks exact differences while preserving field inspection', async () => {
  const tape = record()
  const { only, ...edit } = await proposal(tape)
  const bad = { ...edit, replacement: '{ if perfect { lift = 9 } return perfect ? 7 : 1 }' }
  const observed = await evaluate(tape, 'game_compare', { ...edit, fields: ['score'] })
  const hidden = await evaluate(tape, 'game_compare', { ...bad, fields: ['score'] })
  assert.deepEqual(observed, hidden)
  const result = await evaluate(tape, 'game_compare', { ...edit, only })
  assert.equal(result.ok, true)
  assert.equal(result.fieldsChecked, 5)
  assert.equal(result.ticks, 8)
  assert.equal(result.checks.distinguished, 1)
  assert.deepEqual(result.changes, [
    { name: 'score', first: 4, ticks: 5, before: 4, after: 7, final: [4, 7] },
  ])
  const fail = await evaluate(tape, 'game_compare', { ...bad, only })
  assert.equal(fail.ok, false)
  assert.equal(fail.diagnostic.code, 'V_REPLAY_EXPECTATION')
  assert.equal(fail.unexpected, 1)
  assert.deepEqual(fail.firstUnexpected, {
    name: 'lift',
    first: 4,
    ticks: 1,
    before: 0,
    after: 9,
    final: [0, 0],
  })
})

test('an unchanged recording is evidence only when the caller asks for it', async () => {
  const tape = record({ tap: false })
  const edit = await proposal(tape)
  const miss = await evaluate(tape, 'game_compare', edit)
  assert.equal(miss.ok, false)
  assert.deepEqual(miss.missing, ['score'])
  const same = await evaluate(tape, 'game_compare', { ...edit, only: [] })
  assert.equal(same.ok, true)
  assert.equal(same.changed, true)
  assert.deepEqual(same.changes, [])
})

test('stop times must match even when every changed scalar was allowed', async () => {
  const tape = record()
  const result = await evaluate(tape, 'game_compare', {
    ...(await proposal(tape)),
    replacement: '{ if perfect { resultCode = 1 } return perfect ? 7 : 1 }',
    only: ['score', 'won', 'tick'],
  })
  assert.equal(result.ok, false)
  assert.deepEqual(result.stoppedAt, [null, 4])
  assert.equal(result.unexpected, 0)
  assert.deepEqual(result.missing, [])
})

test('a malformed expectation or stale revision cannot produce a receipt', async () => {
  const tape = record()
  const p = await proposal(tape)
  for (const extra of [
    { fields: ['score'] },
    { only: true },
    { only: ['score', 'score'] },
    { only: Array.from({ length: 17 }, (_, i) => 'm' + i) },
  ])
    await assert.rejects(evaluate(tape, 'game_compare', { ...p, ...extra }))
  const unknown = await evaluate(tape, 'game_compare', { ...p, only: ['something'] })
  assert.equal(unknown.ok, false)
  const stale = await evaluate(tape, 'game_compare', { ...p, revision: '0'.repeat(64) })
  assert.equal(stale.ok, false)
  assert.equal(stale.phase, 'revision')
  const broken = await evaluate(tape, 'game_compare', {
    ...p,
    tests: 'test "reject" { assert false }',
  })
  assert.equal(broken.ok, false)
  assert.equal(broken.phase, 'candidate tests')
})

test('a field at the end of the observation list cannot escape a long replay check', async () => {
  const tape = record({ ticks: 17000, extra: 58 })
  const result = await evaluate(tape, 'game_compare', {
    ...(await proposal(tape)),
    replacement: '{ if perfect { meter57 = 1 } return perfect ? 7 : 1 }',
  })
  assert.equal(result.ok, false)
  assert.equal(result.fieldsChecked, 63)
  assert.equal(result.firstUnexpected.name, 'meter57')
  assert.equal(result.firstUnexpected.first, 4)
  assert.equal(result.firstUnexpected.ticks, 16997)
})

test('the rules profile advertises and accepts only its three operations', async () => {
  const input = new PassThrough(),
    output = new PassThrough()
  let text = ''
  output.setEncoding('utf8').on('data', data => {
    text += data
  })
  const events = serve(input, output, record(), { rulesOnly: true })
  const request = (id, method, args) =>
    JSON.stringify({
      jsonrpc: '2.0',
      id,
      method,
      params: {
        ...args,
        _meta: {
          'io.modelcontextprotocol/protocolVersion': '2026-07-28',
          'io.modelcontextprotocol/clientCapabilities': {},
        },
      },
    }) + '\n'
  input.end(
    request(1, 'tools/list', {}) +
      request(2, 'tools/call', { name: 'game_at', arguments: { tick: 4 } }),
  )
  await events
  const [list, rejected] = text
    .trim()
    .split('\n')
    .map(line => JSON.parse(line))
  assert.deepEqual(
    list.result.tools.map(tool => tool.name),
    ['game_summary', 'game_rule', 'game_compare'],
  )
  assert.equal(list.result._meta['io.modelcontextprotocol/serverInfo'].name, 'veyra-playtest-rules')
  assert.equal(rejected.error.code, -32602)
})

test('the changed name alone cannot establish the amount', async () => {
  const tape = record()
  const { tests, ...shape } = await proposal(tape)
  const wrongAmount = { ...shape, replacement: '= perfect ? 9 : 1' }
  const scope = await evaluate(tape, 'game_compare', wrongAmount)
  assert.equal(scope.ok, true)
  assert.equal(scope.changes[0].after, 9)
  const guarded = await evaluate(tape, 'game_compare', { ...wrongAmount, tests })
  assert.equal(guarded.ok, false)
  assert.equal(guarded.phase, 'candidate tests')
})
