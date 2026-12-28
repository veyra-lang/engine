#!/usr/bin/env node
import { openSync, closeSync, constants, readSync, fstatSync, lstatSync } from 'node:fs'
import { evaluate, serve } from './session.mjs'

const usage =
  'veyra-playtest [--stdio] [--sample orchard | --recording run.json]\nveyra-playtest --self-test'
function readRecording(file) {
  if (!file.endsWith('.json') || !lstatSync(file).isFile())
    throw Error('Attach a regular JSON recording.')
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const before = fstatSync(fd)
    if (!before.isFile() || before.size < 2 || before.size > 16 * 1024 * 1024)
      throw Error('Use a recording up to 16 MiB.')
    const bytes = Buffer.alloc(before.size + 1)
    let pos = 0
    while (pos < bytes.length) {
      const n = readSync(fd, bytes, pos, bytes.length - pos, null)
      if (!n) break
      pos += n
    }
    const after = fstatSync(fd)
    if (pos !== before.size || after.size !== pos || after.mtimeMs !== before.mtimeMs)
      throw Error('The recording changed while opening.')
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, pos))
  } finally {
    closeSync(fd)
  }
}

try {
  const args = process.argv.slice(2)
  if (args[0] === '--stdio') args.shift()
  if (args.length === 1 && args[0] === '--help') console.log(usage)
  else if (args.length === 1 && args[0] === '--self-test') {
    const rule = await evaluate(null, 'game_rule', { target: 'onEvent' })
    if (!rule.ok) throw Error(rule.diagnostic.message)
    const result = await evaluate(null, 'game_compare', {
      target: 'onEvent',
      revision: rule.revision,
      find: 'score += 100',
      replacement: 'score += 250',
      fields: ['score', 'won', 'playerY'],
    })
    if (!result.ok) throw Error(result.diagnostic.message)
    if (
      result.first?.tick !== 45 ||
      result.first.before.score !== 100 ||
      result.first.after.score !== 250 ||
      result.changedFields.length !== 1 ||
      result.changedFields[0].name !== 'score' ||
      result.changedTicks !== 322 ||
      result.final.tick !== 366 ||
      result.final.before.score !== 500 ||
      result.final.after.score !== 950 ||
      !result.final.before.won ||
      !result.final.after.won
    )
      throw Error('Unexpected game result.')
    console.log(JSON.stringify(result, null, 2))
  } else {
    let source = null
    if (args.length === 2 && args[0] === '--recording') source = readRecording(args[1])
    else if (args.length && !(args.length === 2 && args[0] === '--sample' && args[1] === 'orchard'))
      throw Error(usage)
    await serve(process.stdin, process.stdout, source)
  }
} catch (e) {
  console.error(e.code ? 'Could not open the recording.' : e.message)
  process.exitCode = 1
}
