// Independent replay fixture. The array model has no dependency on the
// game's bit packing, WebAssembly, solver, DOM or animation code.
export const solved = [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3]
export const solutions = [
  [13, 4],
  [10, 7, 12],
  [10, 5, 12, 7],
  [1, 15, 12, 6, 5],
  [3, 10, 5, 8, 13, 4],
  [3, 5, 12, 2, 14, 2, 15],
  [1, 2, 8, 6, 15, 4, 10, 6],
]
export function slide(board, cmd) {
  const next = board.slice()
  const select = i => (cmd < 8 ? (cmd % 4) * 4 + i : (cmd % 4) + 4 * i)
  const sign = cmd % 8 < 4 ? 1 : 3
  for (let i = 0; i < 4; i++) next[select((i + sign) % 4)] = board[select(i)]
  return next
}
export const pack = board => board.reduce((v, c, i) => v | (c << (2 * i)), 0)
export function start(level) {
  return level.reduce(slide, solved)
}
