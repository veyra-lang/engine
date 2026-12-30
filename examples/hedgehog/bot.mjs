// Plays the game without a screen. It is called once per tick and returns
// the buttons to hold. `random` repeats for the same --seed.
import { createNav } from '@veyra-lang/engine/nav'

const walls = [1, 2, 9]
export default function createBot({ project, random, input }) {
  // The bot has a map of its own. It never touches the one in the rules.
  const nav = createNav({ width: 50, depth: 38, size: 0.5, x: -12.5, z: -9.5 })
  nav.build({
    boxes: [
      { position: [0, -0.5, 0], size: [25, 1, 19] },
      ...project.objects
        .filter(o => walls.includes(o.tag))
        .map(o => ({ position: [o.x, 0.5, o.y], size: [o.width || 0.3, 1, o.height || 0.3] })),
    ],
    climb: 0.3,
    radius: 0.6,
  })
  const heavy = project.objects.flatMap((o, i) =>
    o.tag === 3 || o.tag === 4 ? [{ i, id: nav.block({ position: [o.x, o.y], radius: 0.5 }) }] : [],
  )
  const lead = 0.25 + random() * 0.25,
    care = 0.12 + random() * 0.08
  return ({ vm, state, tick }) => {
    const lane = name => vm.arrays[name]
    const me = [state.x, state.z]
    if (tick % 15 === 0)
      for (const { i, id } of heavy) {
        const body = lane('thing.body')[i]
        nav.move(id, [lane('p3Body.x')[body], lane('p3Body.z')[body]])
      }
    // The beetle that is closest to the flower, unless another is at hand.
    let best = null,
      least = Infinity
    for (let i = 0; i < lane('bug.mode').length; i++) {
      if (lane('bug.mode')[i] !== 1) continue
      const id = lane('bug.body')[i]
      const x = lane('bug.x')[i] + lane('p3Body.vx')[id] * lead,
        z = lane('bug.z')[i] + lane('p3Body.vz')[id] * lead
      const score = Math.hypot(x, z) + 0.6 * Math.hypot(x - me[0], z - me[1])
      if (score < least) [least, best] = [score, [x, z]]
    }
    const goal = best ?? [0, 2]
    const next = nav.see(me, goal) ? goal : (nav.approach(me, goal)?.points[1] ?? goal)
    const vx = vm.exports.speedX.value,
      vz = vm.exports.speedZ.value
    const dx = next[0] - me[0] - vx * care,
      dz = next[1] - me[1] - vz * care
    const far = Math.hypot(dx, dz)
    if (!best && far < 0.8) return input()
    const dash =
      best &&
      next === goal &&
      far > 1 &&
      far < 4 &&
      (vx * dx + vz * dz) / far > 2 &&
      tick % 20 === 0
    return input(
      dx < -far * 0.38 && 'left',
      dx > far * 0.38 && 'right',
      dz < -far * 0.38 && 'up',
      dz > far * 0.38 && 'down',
      dash && 'dash',
    )
  }
}
