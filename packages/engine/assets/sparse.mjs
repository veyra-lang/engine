// A sparse accessor is a stream of replacements for a dense view or zeroes.
// Keep offsets into the input. Never expand a sparse description into a
// second dense array just to read it. Reads in a stream are sequential.
import { fail } from './bounds.mjs'
function invalid() {
  fail('Invalid sparse GLB data. Check counts, alignment, ranges and increasing indices.')
}

function slice(views, item, count, width, components = 1) {
  if (!item || !Number.isInteger(item.bufferView)) invalid()
  const part = views[item.bufferView],
    at = item.byteOffset === undefined ? 0 : item.byteOffset
  if (
    !part ||
    part.target !== undefined ||
    part.stride ||
    !Number.isInteger(at) ||
    at < 0 ||
    at % width ||
    (part.start + at) % width ||
    at + count * width * components > part.n
  )
    invalid()
  return part.start + at
}
export function replacements(view, views, input, count, width, components, budget) {
  const n = input?.count
  if (!Number.isInteger(n) || n < 1 || n > count) invalid()
  // Bound validation work even when many accessors share a view.
  budget.left -= n
  if (budget.left < 0) fail('Use at most 1,048,576 sparse replacements across the model.')
  const type = input.indices?.componentType
  if (![5121, 5123, 5125].includes(type)) invalid()
  const step = type === 5121 ? 1 : type === 5123 ? 2 : 4
  const idx = slice(views, input.indices, n, step)
  const begin = slice(views, input.values, n, width, components)
  const index = i =>
    step === 1
      ? view.getUint8(idx + i)
      : step === 2
        ? view.getUint16(idx + i * 2, true)
        : view.getUint32(idx + i * 4, true)
  let previous = -1
  for (let i = 0; i < n; i++) {
    const id = index(i)
    if (id <= previous || id >= count) invalid()
    previous = id
  }
  let last = -1,
    cursor = 0,
    at = index(0)
  return i => {
    if (i < last) {
      cursor = 0
      at = index(0)
    }
    last = i
    while (at < i) at = ++cursor < n ? index(cursor) : count
    return at === i ? begin + cursor * width * components : -1
  }
}
