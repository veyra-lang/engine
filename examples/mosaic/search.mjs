// Breadth-first on both sides. At most two four-move neighbourhoods
// are needed for a shortest path through the supplied puzzles. Only
// the goal neighbourhood stays in memory between requests.
export function createGuide({ slide, target }) {
  let endings
  function layers(start, depth, visit) {
    const todo = [start]
    const seen = new Map([[start, 0]])
    let cursor = 0
    for (let d = 1; d <= depth; d++) {
      const boundary = todo.length
      while (cursor < boundary) {
        const state = todo[cursor++]
        const path = seen.get(state)
        for (let action = 0; action < 16; action++) {
          const next = slide(state, action)
          if (seen.has(next)) continue
          // High bits store the length, low 16 bits store four actions.
          const code = (d << 16) | ((path & 65535) << 4) | action
          seen.set(next, code)
          todo.push(next)
          visit?.(next, code)
        }
      }
    }
    return seen
  }
  const unpack = code =>
    Array.from({ length: code >>> 16 }, (_, i) => (code >>> (((code >>> 16) - 1 - i) * 4)) & 15)
  return state => {
    const goal = target()
    if (state === goal) return []
    endings ??= layers(goal, 4)
    let length = 9,
      front = 0,
      back
    function link(s, code) {
      const tail = endings.get(s)
      if (tail === undefined) return
      const n = (code >>> 16) + (tail >>> 16)
      if (n < length) {
        length = n
        front = code
        back = tail
      }
    }
    link(state, 0)
    if (length > 4) layers(state, 4, link)
    if (length > 8) return null
    return [
      ...unpack(front),
      ...unpack(back)
        .reverse()
        .map(n => n ^ 4),
    ]
  }
}
export function applyMoves(rules, history, start = rules.target()) {
  let state = start
  for (const action of history) state = rules.slide(state, action)
  return state
}
export const levels = [
  [0, 9],
  [14, 2, 8],
  [3, 8, 1, 14],
  [2, 11, 1, 8, 5],
  [9, 7, 12, 1, 14, 3],
  [6, 10, 0, 10, 6, 8, 7],
  [2, 12, 1, 11, 2, 14, 5, 8],
]
