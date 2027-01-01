// The same local positions drive the renderer and the collision tests.
import { createVehicleWorld } from '@veyra-lang/engine/vehicle'
export const span = 1.46,
  radius = 0.42
export const parts = [
  { shape: 'box', size: [0.54, 2.5, 0.76], offset: [-span, 1.25, 0], weight: 1 },
  { shape: 'box', size: [0.54, 2.5, 0.76], offset: [span, 1.25, 0], weight: 1 },
  { shape: 'box', size: [3.46, 0.46, 0.76], offset: [0, 2.73, 0], weight: 1.36 },
]
export function impactModel() {
  const world = createVehicleWorld()
  let arch, shot, part, peak, tick
  function reset(x, speed) {
    world.reset()
    world.configure({ hz: 120, substeps: 6 })
    world.plane({ friction: 0.48 })
    const h = parts.reduce((s, p) => s + p.offset[1] * p.weight, 0) / 3.36
    arch = world.compound({
      parts,
      position: [0, h + 0.001, 0],
      mass: 19,
      friction: 0.72,
      linearDamping: 0.09,
    })
    world.step(96)
    shot = world.sphere({
      position: [x, radius + 0.002, 3.4],
      radius,
      mass: 7,
      friction: 0.33,
      restitution: 0.3,
      velocity: [0, 0, -speed],
    })
    peak = tick = 0
    part = -1
  }
  function step() {
    if (tick >= 300) return false
    world.step()
    tick++
    if (part === -1)
      for (const event of world.events()) {
        if (event.a === arch && event.b === shot) part = event.partA
        if (event.b === arch && event.a === shot) part = event.partB
      }
    peak = Math.max(peak, Math.hypot(...world.spin(arch)))
    return true
  }
  return {
    reset,
    step,
    world,
    get arch() {
      return arch
    },
    get shot() {
      return shot
    },
    get tick() {
      return tick
    },
    get part() {
      return part
    },
    get peak() {
      return peak
    },
  }
}
