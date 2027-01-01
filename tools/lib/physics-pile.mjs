import { compile, instantiate } from '../../vendor/veyra/src/index.mjs'

// Shared by the long single-version timing and the alternating
// identical-state comparison against a reference kernel.
export function createPit(count, physics3Source, bindPhysics3, metered = false) {
  const { bytes } = compile(physics3Source('', { bodies: count + 8, pairs: count * 8 }), {
    simd: false,
    maxBytes: 128 << 20,
    ...(metered && { fuel: 1 }),
  })
  const vm = instantiate(new WebAssembly.Module(bytes))
  const full = 2147483647
  if (metered) vm.exports.$fuel.value = full
  const world = bindPhysics3(vm)
  world.reset()
  const side = Math.max(4, Math.round(Math.cbrt(count / 1.5)))
  const wall = side * 0.62 + 0.6
  world.box({ position: [0, -1, 0], size: [80, 2, 80], mass: 0 })
  for (const [x, z, w, d] of [
    [wall, 0, 1, wall * 2],
    [-wall, 0, 1, wall * 2],
    [0, wall, wall * 2, 1],
    [0, -wall, wall * 2, 1],
  ])
    world.box({ position: [x, 10, z], size: [w, 22, d], mass: 0 })
  const bodies = []
  for (let i = 0; i < count; i++) {
    if (metered) vm.exports.$fuel.value = full
    const place = [i % side, Math.floor(i / side / side), Math.floor(i / side) % side]
    const options = {
      position: [
        (place[0] - side / 2 + 0.5) * 1.2,
        0.7 + place[1] * 1.15,
        (place[2] - side / 2 + 0.5) * 1.2,
      ],
      rotation: [Math.sin(i), (i % 3) / 3, Math.cos(i), 1],
    }
    if (i % 4 === 0) bodies.push(world.sphere({ ...options, radius: 0.45 }))
    else if (i % 4 === 1) bodies.push(world.capsule({ ...options, radius: 0.25, height: 1.1 }))
    else bodies.push(world.box({ ...options, size: [0.9, 0.6 + (i % 5) * 0.08, 0.8] }))
  }
  return { vm, bodies, world, full }
}
