// Read only the structured outcome, unit-test totals and subcommand
// identities. Host paths, ports, local test payloads and logs stay local.
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const {
  values: { log, out },
} = parseArgs({ options: { log: { type: 'string' }, out: { type: 'string' } } })
assert.ok(log && out, 'Use --log FILE --out NEW_REPORT.json')
const raw = readFileSync(log, 'utf8').replaceAll('\r', '')
const completed = raw.match(/^(\d+) checks passed\. Report (\.tmp\/checks-[\w-]+\/report\.json)$/m)
assert.ok(completed, 'No complete run in this log')
const [, count, file] = completed
assert.ok(raw.includes('\nReport ' + file + '\n'))
const report = JSON.parse(readFileSync(resolve(file)))
assert.ok(report.suite === 'release' && report.passed && report.checks.length === +count)
const units = {}
for (const name of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) {
  const record = raw.match(new RegExp('^(?:ℹ|#) ' + name + ' (\\d+)$', 'm'))
  assert.ok(record, name)
  units[name] = +record[1]
}
assert.ok(
  units.tests > 0 &&
    units.pass === units.tests &&
    units.fail + units.cancelled + units.skipped + units.todo === 0,
)
const checks = report.checks.map(({ command, ok, ms }, i) => {
  assert.ok(ok && Number.isSafeInteger(ms) && ms >= 0)
  assert.ok(raw.includes('\n[' + (i + 1) + '] ' + command + '\n'))
  if (command.startsWith('node --test ')) {
    const files = command.split(' ').filter(v => v.endsWith('.test.mjs'))
    assert.ok(files.length && files.every(v => /^tests\/[\w.-]+\.test\.mjs$/.test(v)))
    return { step: i + 1, command: 'node --test', ms, ok, files }
  }
  const safe = command
    .replaceAll(/http:\/\/127\.0\.0\.1:\d+\//g, '<loopback>/')
    .replaceAll(/\.tmp\/checks-[\w-]+/g, '<results>')
  assert.match(
    safe,
    /^node (?:(?:tools|tests|packages)\/[\w/.-]+\.mjs|node_modules\/typescript(?:-compat)?\/bin\/tsc)(?: [\w .,=/<>-]+)?$/,
  )
  assert.doesNotMatch(safe, /(?:\/Users\/|\/private\/|\/home\/|[\r\n]|https?:|\.{2}\/)/)
  return { step: i + 1, command: safe, ms, ok }
})
writeFileSync(
  out,
  JSON.stringify({ suite: report.suite, passed: true, units, checks }, null, 2) + '\n',
)
console.log('Release', checks.length, 'checks', units.pass, 'unit tests')
