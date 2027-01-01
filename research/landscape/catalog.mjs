import { checks } from './checks.mjs'
// Only record capabilities supported by the cited document or implementation.
// A missing tag is unreviewed, not a negative finding.
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')
const labels = { '+': 'Есть', '~': 'С условиями', '-': 'Нет', '?': 'Нет данных', '*': 'Добавлено' }
export function catalog() {
  const metrics = []
  let section
  for (const line of read('criteria.txt').trim().split(/\r?\n/)) {
    if (line.startsWith('# ')) {
      section = line.slice(2)
      continue
    }
    const [id, title, test, extra] = line.split('|')
    assert(
      section &&
        id &&
        title &&
        test &&
        !extra &&
        !metrics.some(m => m.id === id || m.title === title),
      line,
    )
    metrics.push({ id, title, section, test })
  }
  const items = JSON.parse(read('engines.json'))
  const ids = new Set(metrics.map(m => m.id))
  const refs = new Set()
  assert(ids.size >= 100 && new Set(items.map(e => e.name)).size === items.length)
  let checked = 0
  for (const e of items) {
    e.cells = {}
    for (const { ref, tags, note } of e.evidence) {
      if (e.name === 'Veyra') {
        assert(
          /^(?:README\.md|(?:manual|packages|tests|tools|web|vendor)\/[^:]+)$/.test(ref) &&
            !ref.includes('..') &&
            existsSync(new URL('../../' + ref, import.meta.url)),
          ref,
        )
      } else assert(new URL(ref).protocol === 'https:', ref)
      refs.add(ref)
      for (const word of tags.split(' ')) {
        const [, state, id] = /^([~*-]?)(\w+)$/.exec(word) ?? []
        assert(ids.has(id) && !e.cells[id], e.name + ' / ' + word)
        e.cells[id] = { state: state || '+', ref, note }
        checked++
      }
    }
    delete e.evidence
  }
  assert(items[0].name === 'Veyra')
  let traced = 0
  for (const { project, tags, path, study, result } of checks) {
    const item = items.find(row => row.name === project)
    const rawFile = result ? 'research/scale/' + result + '.json' : undefined
    for (const file of [path, rawFile].filter(Boolean)) {
      assert(
        /^[a-zA-Z0-9/._-]+$/.test(file) &&
          !file.includes('..') &&
          !file.startsWith('/') &&
          existsSync(new URL('../../' + file, import.meta.url)),
        file,
      )
    }
    for (const id of tags) {
      const cell = item?.cells[id]
      assert(cell && cell.state !== '-' && !cell.check, project + ' / ' + id)
      cell.check = { path, study, rawFile }
      traced++
    }
  }
  return { metrics, items, checked, traced, labels, references: refs.size }
}

export function csv(data, detail = false) {
  const { metrics, items } = data
  const rows = detail
    ? [
        [
          'Система',
          'Раздел',
          'Параметр',
          'Статус',
          'Источник',
          'Примечание',
          'Код проверки',
          'Пример данных',
          'Раздел отчёта',
        ],
        ...items.flatMap(({ name, cells }) =>
          metrics.flatMap(({ id, section, title }) =>
            cells[id]
              ? [
                  [
                    name,
                    section,
                    title,
                    data.labels[cells[id].state],
                    cells[id].ref,
                    cells[id].note ?? '',
                    cells[id].check?.path ?? '',
                    cells[id].check?.rawFile ?? '',
                    cells[id].check?.study
                      ? 'Veyra-Engine.html#results/' + cells[id].check.study
                      : '',
                  ],
                ]
              : [],
          ),
        ),
      ]
    : [
        ['Раздел', 'Параметр', 'Как проверить', ...items.map(e => e.name)],
        ...metrics.map(m => [
          m.section,
          m.title,
          m.test,
          ...items.map(e => data.labels[e.cells[m.id]?.state ?? '?']),
        ]),
      ]
  return (
    '\ufeff' +
    rows.map(row => row.map(s => '"' + s.replaceAll('"', '""') + '"').join(',')).join('\r\n') +
    '\r\n'
  )
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = catalog()
  console.log(
    data.items.length,
    'projects,',
    data.metrics.length,
    'criteria,',
    data.checked,
    'assessed,',
    data.references,
    'references',
  )
  if (process.argv[2]) {
    for (const [detail, name] of [
      [false, 'engines.csv'],
      [true, 'sources.csv'],
    ])
      writeFileSync(resolve(process.argv[2], name), csv(data, detail))
  }
}
