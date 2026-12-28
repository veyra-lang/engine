// The site selects three small workloads. Keep the underlying timings and
// the parent digest so readers can check every value against the Lab.
import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { fileURLToPath } from 'node:url'

const path = 'research/physics/observations.json'
const ids = ['impulses', 'gravity', 'pendulum']
const methods = {
  web: ['Veyra', 'Rust', 'C++', 'Go', 'TypeScript'],
  native: ['Veyra', 'Rust', 'C++', 'Go'],
}
export function checkStudy(data = JSON.parse(read(path))) {
  assert.match(data.parent, /^[a-f0-9]{64}$/)
  assert.equal(data.protocol, 'atlas/2')
  assert.equal(data.rounds, 21)
  assert.deepEqual(
    data.rows.map(r => r.id),
    ids,
  )
  const rows = []
  for (const { id, title, web, native } of data.rows) {
    for (const [mode, series] of Object.entries({ web, native })) {
      const medians = []
      for (const name of methods[mode]) {
        const sample = series.results[name]
        const { elapsedNs, raw, batch, median } = sample
        assert.equal(elapsedNs.length, data.rounds)
        assert(batch >= 1 && Number.isSafeInteger(batch))
        assert(elapsedNs.every(n => n > 0 && Number.isSafeInteger(n)))
        assert.deepEqual(
          elapsedNs.map(n => Math.round((n * 1000) / batch) / 1000),
          raw,
        )
        assert.equal(raw.toSorted((a, b) => a - b)[10], median)
        assert(elapsedNs.toSorted((a, b) => a - b)[10] >= data.calibration.floorNs)
        medians.push({ name, ns: median })
      }
      const ratio = medians[1].ns / medians[0].ns
      assert.equal(ratio, series.ratio)
      assert(series.ci.length === 2 && series.ci[0] > 0 && series.ci[1] >= series.ci[0])
      rows.push({
        id,
        title,
        mode,
        values: medians.sort((a, b) => a.ns - b.ns),
        ratio,
        ci: series.ci,
      })
    }
  }
  return { data, rows }
}
export function extract(bytes) {
  const report = JSON.parse(bytes)
  const { when, cpu, os, rounds, protocol, calibration, tools, timedInput, timedSeed } = report
  return {
    parent: createHash('sha256').update(bytes).digest('hex'),
    when,
    protocol,
    calibration,
    cpu,
    os,
    rounds,
    tools,
    timedInput,
    timedSeed,
    rows: ids.map(id => report.rows.find(row => row.id === id)),
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [action, source] = process.argv.slice(2)
  if (source) {
    const fresh = extract(read(source))
    checkStudy(fresh)
    if (action === '--import') write(path, JSON.stringify(fresh, null, 2) + '\n')
    else if (action === '--compare') assert.deepEqual(JSON.parse(read(path)), fresh)
    else throw Error('Use --import or --compare followed by the primary Atlas JSON report.')
  } else if (action) throw Error('Missing Atlas result path')
  const { data, rows } = checkStudy()
  console.log(rows.length, 'series checked against elapsed time, source', data.parent)
}
