// Measure 3D physics. A walled pit fills with spheres, capsules and boxes
// and is kept awake, which is the expensive case. Then the same pile sleeps.
// node tools/physics3-bench.mjs [bodies ...] [--fuel]
import { cpus } from 'node:os'
import { createPit } from './lib/physics-pile.mjs'
import { bindPhysics3, physics3Source } from '../packages/engine/physics3/index.mjs'

const metered = process.argv.includes('--fuel')
const counts = process.argv.slice(2).map(Number).filter(Boolean)
const at = (list, share) =>
  [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))]
const ms = value => value.toFixed(value < 1 ? 3 : 2)

function pit(count) {
  const { vm, bodies, world, full } = createPit(count, physics3Source, bindPhysics3, metered)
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
