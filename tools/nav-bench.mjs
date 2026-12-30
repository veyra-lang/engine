// Measure navigation on square maps with 25 % scattered walls.
// node tools/nav-bench.mjs [side ...]
import { cpus } from 'node:os'
import { compile, instantiate } from '../vendor/veyra/src/index.mjs'
import { bindNav, navSource } from '../packages/engine/nav/index.mjs'

const sides = process.argv.slice(2).map(Number).filter(Boolean)
const at = (list, share) =>
  [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))]
const ms = value => value.toFixed(value < 1 ? 3 : 2)
function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}
function map(side) {
  const { bytes } = compile(navSource('', { cells: side * side, points: 1024 }), {
    simd: false,
    maxBytes: 64 << 20,
  })
  const nav = bindNav(instantiate(new WebAssembly.Module(bytes))),
    { exports: e } = nav.vm,
    random = dice(7)
  nav.reset({ width: side, depth: side })
  for (let i = 0; i < side * side; i++) if (random() < 0.25) nav.set(i, 0)
  const spot = () => random() * side
  const time = (runs, work) => {
    for (let i = 0; i < 20; i++) work()
    return Array.from({ length: runs }, () => {
      const start = performance.now()
      work()
      return performance.now() - start
    })
  }
  let found = 0,
    visited = 0
  const paths = time(300, () => {
    found += e.nvPath(spot(), spot(), spot(), spot()) > 0
    visited += e.nvVisited.value
  })
  const floods = time(100, () => {
    e.nvFieldClear(0)
    e.nvFieldGoal(0, side / 2, side / 2)
    e.nvFieldFlood(0)
  })
  const crowd = Array.from({ length: 1000 }, () => [spot(), spot()])
  const steers = time(100, () => {
    for (const [x, z] of crowd) e.nvSteer(0, x, z)
  })
  return {
    map: side + ' × ' + side,
    'path median': ms(at(paths, 0.5)),
    'path p95': ms(at(paths, 0.95)),
    'cells visited': Math.round(visited / 320),
    'flow field': ms(at(floods, 0.5)),
    '1000 agents steer': ms(at(steers, 0.5)),
  }
}
console.log(cpus()[0].model + ', Node ' + process.version + ', milliseconds')
console.table((sides.length ? sides : [64, 128, 256, 512]).map(map))
