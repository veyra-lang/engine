import { compile, instantiate } from '@veyra-lang/veyra'

// Only the numeric rows are sent to a worker. The stable identifiers
// in the host copy make even equal-looking object replacements stale.
export const extensionLimits = Object.freeze({
  objects: 4096,
  source: 16384,
  bytes: 1048576,
  fuel: 250000,
})
export const pointFields =
  'field points[4096] { x: double, y: double, z: double, group: int, parent: int }'
const axes = ['x', 'y', 'z']
const budget = extensionLimits
function finite(value, limit = 1e8) {
  if (!Number.isFinite(value) || Math.abs(value) > limit)
    throw RangeError('Use a finite coordinate within the scene limits.')
  return value
}
export function toolInput(items, selected, dimensions = 3) {
  if (!Array.isArray(items) || !items.length || items.length > budget.objects)
    throw RangeError('Choose a scene with 1 to 4096 objects.')
  if (dimensions !== 2 && dimensions !== 3)
    throw RangeError('A scene needs two or three dimensions.')
  const ids = new Map(),
    groups = new Map()
  for (const [index, item] of items.entries()) {
    if (!item || typeof item.id !== 'string' || !item.id.length || ids.has(item.id))
      throw TypeError('Each item needs a distinct identifier.')
    ids.set(item.id, index)
  }
  if (!ids.has(selected)) throw RangeError('Select one object in the scene.')
  const rows = items.map(item => {
    const kind = item.kind ?? item.tag ?? 0
    if (!groups.has(kind)) groups.set(kind, groups.size)
    const parent = item.parent == null ? -1 : ids.get(item.parent)
    if (parent === undefined) throw RangeError('Unknown parent in the scene.')
    return [
      finite(item.x),
      finite(item.y),
      dimensions === 3 ? finite(item.z) : 0,
      groups.get(kind),
      parent,
    ]
  })
  return { ids: [...ids.keys()], dimensions, selected: ids.get(selected), rows }
}
function validate(input) {
  const n = input?.rows?.length
  if (
    !Array.isArray(input?.rows) ||
    n < 1 ||
    n > budget.objects ||
    !Number.isInteger(input.selected) ||
    input.selected < 0 ||
    input.selected >= n ||
    ![2, 3].includes(input.dimensions)
  )
    throw RangeError('Invalid scene tool input.')
  for (const row of input.rows) {
    if (!Array.isArray(row) || row.length !== 5) throw TypeError('Invalid point.')
    for (let i = 0; i < 3; i++) finite(row[i])
    if (
      !Number.isInteger(row[3]) ||
      row[3] < 0 ||
      row[3] >= n ||
      !Number.isInteger(row[4]) ||
      row[4] < -1 ||
      row[4] >= n
    )
      throw RangeError('Invalid group or parent.')
  }
}
// A fresh instance isolates a failed preview from the next one.
export function runPositionTool(source, input, amount) {
  validate(input)
  finite(amount)
  if (
    typeof source !== 'string' ||
    source.length > budget.source ||
    !source.trim() ||
    new TextEncoder().encode(source).length > budget.source
  )
    throw RangeError('Choose Veyra code up to 16 KiB.')
  const packet = compile(
    [
      { name: 'points.vey', source: pointFields.replace('[4096]', '[' + input.rows.length + ']') },
      { name: 'tool.vey', source },
    ],
    {
      simd: false,
      fuel: budget.fuel,
      maxBytes: budget.bytes,
    },
  )
  const fn = packet.manifest.functions.find(f => f.name === 'arrange')
  if (!fn || fn.result !== 'void' || fn.params.map(p => p.type).join() !== 'int,int,double')
    throw TypeError('Define pub fn arrange(count: int, selected: int, amount: double).')
  const vm = instantiate(packet)
  const columns = [...axes, 'group', 'parent'].map(k => vm.arrays['points.' + k])
  const { rows, selected, dimensions } = input
  for (let i = 0; i < rows.length; i++)
    for (let c = 0; c < columns.length; c++) columns[c][i] = rows[i][c]
  try {
    vm.call('arrange', rows.length, selected, amount)
  } catch (error) {
    if (vm.exports.$fuel.value <= 0)
      throw RangeError('The tool ran out of steps. Shorten its loops.')
    throw error
  }
  const moves = []
  for (let i = 0; i < rows.length; i++) {
    if (dimensions === 2 && columns[2][i] !== 0) throw RangeError('A 2D tool cannot change depth.')
    for (let c = 0; c < dimensions; c++) {
      const from = rows[i][c],
        to = finite(columns[c][i])
      if (to !== from) moves.push({ index: i, axis: axes[c], from, to })
    }
  }
  return { moves, used: budget.fuel - vm.exports.$fuel.value }
}

// Validate the full change list before returning it. The editor applies
// that list through ordinary project validation and undo history.
export function applyPositionTool(items, preview, result, { limit = 1e8 } = {}) {
  validate(preview)
  if (
    !Array.isArray(items) ||
    items.length !== preview.rows.length ||
    !Array.isArray(preview.ids) ||
    !Array.isArray(result?.moves) ||
    result.moves.length > items.length * preview.dimensions ||
    !(limit > 0 && limit <= 1e8)
  )
    throw RangeError('The scene or preview is invalid.')
  const actual = toolInput(items, items[preview.selected]?.id, preview.dimensions)
  if (
    actual.rows.some(
      (row, i) => items[i].id !== preview.ids[i] || row.some((n, k) => n !== preview.rows[i][k]),
    )
  )
    throw Error('The scene changed. Preview the tool again.')
  const seen = new Set(),
    copy = items.slice()
  for (const { index, axis, from, to } of result.moves) {
    const c = axes.indexOf(axis),
      key = index * 3 + c
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= items.length ||
      c < 0 ||
      c >= preview.dimensions ||
      from !== preview.rows[index][c] ||
      seen.has(key)
    )
      throw RangeError('Unexpected move in the preview.')
    seen.add(key)
    if (copy[index] === items[index]) copy[index] = { ...items[index] }
    copy[index][axis] = finite(to, limit)
  }
  return copy
}
