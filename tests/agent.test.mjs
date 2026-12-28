import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync as exec, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync as write, readFileSync as read, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { example, examples } from '../tools/ports-fixtures.mjs'
import { evaluate, tools } from '../packages/studio/agent/session.mjs'

const cli = 'packages/studio/agent/cli.mjs'
test('the game tools verify all six saved runs and select compact observations', async () => {
  for (const id of examples) {
    const tape = example(id)
    const data = JSON.stringify(tape)
    const view = await evaluate(data, 'game_summary', {})
    assert.equal(view.ok, true, id)
    assert.deepEqual(view.final, tape.state)
    const end = await evaluate(data, 'game_at', { tick: view.ticks, fields: ['won'] })
    assert.deepEqual(end.state, { won: true })
    const list = await evaluate(data, 'game_rule', { goal: 'score' })
    assert.ok(list.functions.length > 0)
    assert.ok(!JSON.stringify(view).includes('data:image'))
  }
})
test('a change is pinned, bounded and compared with the same commands', async () => {
  const rule = await evaluate(null, 'game_rule', { target: 'onEvent', goal: 'Light reward' })
  assert.ok(rule.prompt.includes('COLLECTED'))
  assert.ok(rule.declarations < rule.total)
  const config = {
    target: 'onEvent',
    revision: rule.revision,
    find: 'score += 100',
    replacement: 'score += 250',
    fields: ['score', 'playerY', 'won'],
  }
  const preview = await evaluate(null, 'game_compare', config)
  assert.equal(preview.first.tick, 45)
  assert.equal(preview.first.before.score, 100)
  assert.equal(preview.first.after.score, 250)
  assert.equal(preview.final.before.score, 500)
  assert.equal(preview.final.after.score, 950)
  assert.equal(preview.final.before.playerY, preview.final.after.playerY)
  assert.equal(preview.final.after.won, true)
  const stale = await evaluate(null, 'game_compare', { ...config, revision: '0'.repeat(64) })
  assert.equal(stale.ok, false)
  assert.equal((await evaluate(null, 'game_at', { tick: 45, fields: ['score'] })).state.score, 100)
  const original = await evaluate(null, 'game_timing', {})
  assert.ok(original.actions.some(a => a.id === 'jump'))
  const jump = n => evaluate(null, 'game_timing', { action: 'jump', pressBy: n, releaseBy: n })
  const early=await jump(-31)
  assert.equal(early.firstInput,59)
  assert.equal(early.firstObservation,59)
  assert.ok(early.fields.includes('playerY'))
  assert.ok(early.changedFields.some(row=>row.name==='playerY'))
  const falls=await evaluate(null,'game_timing',{action:'jump',pressBy:-31,releaseBy:-31,fields:['falls']})
  assert.equal(falls.firstInput,59)
  assert.equal(falls.firstObservation,null)
  assert.equal((await jump(-30)).proposed.state.won, true)
  assert.equal((await jump(-45)).proposed.state.won, false)
})
test('the fixed-hold sweep includes losing neighbours and can narrow a long search',async()=>{
  const sweep=await evaluate(null,'game_sweep',{action:'jump'})
  assert.equal(sweep.complete,true)
  assert.equal(sweep.tested,267)
  assert.equal(sweep.wins,74)
  assert.equal(sweep.hold,100)
  assert.deepEqual(sweep.spans,[
    {first:1,last:58,outcome:'open'},
    {first:59,last:132,outcome:'won'},
    {first:133,last:267,outcome:'open'},
  ])
  const slice=await evaluate(null,'game_sweep',{action:'jump',first:130,last:134})
  assert.equal(slice.tested,5)
  assert.equal(slice.complete,false)
  assert.equal(slice.wins,3)
  assert.equal((await evaluate(null,'game_sweep',{action:'jump',first:268})).ok,false)
})
test('the bridge declines an invalid recording and unknown fields and stops a cancelled worker', async () => {
  const tape = example('orchard')
  tape.state.won = false
  assert.equal((await evaluate(JSON.stringify(tape), 'game_summary', {})).ok, false)
  for (const args of [
    { tick: 0, path: 'play.json' },
    { tick: 2.5 },
    { tick: -1 },
    { tick: 1, fields: ['won', 'won'] },
  ])
    await assert.rejects(evaluate(null, 'game_at', args))
  assert.equal((await evaluate(null, 'game_at', { tick: 500 })).ok, false)
  assert.equal((await evaluate(null, 'game_at', { tick: 0, fields: ['unknown'] })).ok, false)
  const ctrl = new AbortController()
  const job = evaluate(null, 'game_summary', {}, ctrl.signal)
  ctrl.abort()
  await assert.rejects(job, /cancelled/)
})
test('stdio opens only its chosen recording and reports six tools', t => {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-tape-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'fixture.json'),
    start = JSON.stringify(example('sparks'))
  write(file, start)
  const requests = [
    {
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'manual', version: '1' },
      },
    },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'game_summary', arguments: {} } },
    { id: 4, method: 'tools/call', params: { name: 'game_summary', arguments: { file } } },
  ]
  const input = requests.map(r => JSON.stringify({ jsonrpc: '2.0', ...r })).join('\n') + '\n'
  const result = exec(process.execPath, [cli, '--stdio', '--recording', file], {
    encoding: 'utf8',
    input,
  })
  const answer = id =>
    result
      .trim()
      .split('\n')
      .map(line => JSON.parse(line))
      .find(x => x.id === id).result
  assert.equal(answer(1).serverInfo.name, 'veyra-playtest')
  assert.equal(answer(2).tools.length, 6)
  assert.deepEqual(answer(2).tools, tools)
  assert.equal(answer(3).structuredContent.final.lit, 5)
  assert.equal(answer(4).isError, true)
  assert.equal(read(file, 'utf8'), start)
  assert.notEqual(spawnSync(process.execPath, [cli, '--recording', dir]).status, 0)
})
