import { dimensions, contains } from './geometry.mjs'
import { shapePath } from './shapes.mjs'

function finite(v, lo = -1e8, hi = 1e8) {
  if (!Number.isFinite(v) || v < lo || v > hi) throw RangeError('Invalid mask dimension.')
  return v
}
function prepare(input) {
  if (!input || !['disc', 'rect', 'path', 'polygon'].includes(input.kind))
    throw TypeError('Use a disc, rectangle, polygon or path for a mask.')
  const result = {
    kind: input.kind,
    x: finite(input.x),
    y: finite(input.y),
    angle: finite(input.angle ?? 0),
  }
  if (input.kind === 'disc') {
    result.radius = finite(input.radius, 0)
    return result
  }
  result.width = finite(input.width, 0)
  result.height = finite(input.height, 0)
  if (input.kind === 'rect') result.radius = finite(input.radius ?? 0, 0)
  if (input.kind === 'polygon') {
    if (!Number.isInteger(input.sides) || input.sides < 3 || input.sides > 12)
      throw RangeError('A polygon needs 3–12 sides.')
    result.sides = input.sides
  }
  if (input.kind === 'path') {
    if (
      !Array.isArray(input.points) ||
      input.points.length < 6 ||
      input.points.length > 1024 ||
      input.points.length % 2
    )
      throw RangeError('Use 3–512 point pairs for the mask path.')
    result.points = Array.from(input.points, v => finite(v, -1, 1))
  }
  return result
}
// Keep the precise shapes used by the last draw. An author may change the
// options for the next frame without changing hit tests or PNG export.
export function masks(input) {
  if (input == null) return null
  if (typeof input !== 'object' || Array.isArray(input))
    throw TypeError('Use a mapping of layer IDs to masks.')
  const result = Object.create(null)
  for (const [id, entry] of Object.entries(input)) {
    const group = Array.isArray(entry) ? entry : [entry]
    if (!group.length || group.length > 8) throw RangeError('Use up to eight masks per layer.')
    result[id] = Array.from(group, prepare)
  }
  return result
}
export function drawClipped(ctx, ink, item, unit, stack) {
  ctx.save()
  try {
    for (const s of stack) {
      const { w, h, r } = dimensions(s)
      if (!w || !h) return
      ctx.save()
      try {
        ctx.translate(s.x, s.y)
        if (s.angle) ctx.rotate(s.angle)
        shapePath(ctx, s, w, h, r)
      } finally {
        ctx.restore()
      }
      ctx.clip('evenodd')
    }
    ink.draw(ctx, item, unit)
  } finally {
    ctx.restore()
  }
}
export function insideMasks(stack, x, y) {
  return !stack || stack.every(s => contains(s, x, y))
}
