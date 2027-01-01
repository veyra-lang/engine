// A single clock selects the same atlas cell on redraw, seek and replay.
export function spriteFrame(sheet, tick, value) {
  const { first, count, ticks, mode } = sheet
  if (count === 1) return first
  if (mode === 'value') return first + Math.min(count - 1, Math.max(0, Math.trunc(value)))
  const step = Math.floor(tick / ticks)
  if (mode === 'once') return first + Math.min(count - 1, step)
  if (mode === 'pingpong') {
    const span = 2 * (count - 1),
      at = step % span
    return first + Math.min(at, span - at)
  }
  return first + (step % count)
}
