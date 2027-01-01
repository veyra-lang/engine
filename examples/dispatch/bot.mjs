// Feed the same integer pointer inputs as a hand-played route. No changes
// to game state. The demonstration and headless test share this script.
export const solution = [
  [1, 0],
  [44, 116],
  [164, 58],
  [224, 12],
]
export const pointer = cell => ({
  x: ((cell % 13) + 0.5) / 13,
  y: (Math.floor(cell / 13) + 0.5) / 9,
  down: true,
})
export default function bot({ input }) {
  const route = new Map(solution.map(([time, cell]) => [time, input(pointer(cell))]))
  return ({ tick }) => route.get(tick + 1) ?? 0
}
