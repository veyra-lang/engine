// Measure 3D physics. A walled pit fills with spheres, capsules and boxes
// and is kept awake, which is the expensive case. Then the same pile sleeps.
// node tools/physics3-bench.mjs [bodies ...] [--fuel]
import { cpus } from 'node:os'
import { compile, instantiate } from '../vendor/veyra/src/index.mjs'
import { bindPhysics3, physics3Source } from '../packages/engine/physics3/index.mjs'

const metered = process.argv.includes('--fuel')
const counts = process.argv.slice(2).map(Number).filter(Boolean)
const at = (list, share) =>
  [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))]
const ms = value => value.toFixed(value < 1 ? 3 : 2)

function pit(count) {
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
  const step = () => {
    if (metered) vm.exports.$fuel.value = full
    const start = performance.now()
    vm.exports.p3Step()
    return performance.now() - start
  }
  // Four seconds to fall and settle, then two measured seconds.
  for (let i = 0; i < 240; i++) step()
  const busy = [],
    work = []
  let contacts = 0
  for (let i = 0; i < 120; i++) {
    for (const id of bodies) vm.arrays['p3Body.rest'][id] = 0
    busy.push(step())
    if (metered) work.push(full - vm.exports.$fuel.value)
    contacts = Math.max(contacts, world.stats.contacts)
  }
  const { awake, pairs, overflow } = world.stats
  let ticks = 0
  while (world.stats.awake && ticks < 3000) {
    step()
    ticks++
  }
  const quiet = Array.from({ length: 120 }, step)
  return {
    bodies: count,
    awake,
    touching: pairs,
    contacts,
    median: ms(at(busy, 0.5)),
    p95: ms(at(busy, 0.95)),
    asleep: world.stats.awake ? 'never' : ms(at(quiet, 0.5)),
    ...(metered && { fuel: at(work, 0.5) }),
    ...(overflow && { overflow }),
  }
}
console.log(cpus()[0].model + ', Node ' + process.version + ', milliseconds per step of 1/60 s')
console.table((counts.length ? counts : [200, 1000, 4000]).map(pit))
