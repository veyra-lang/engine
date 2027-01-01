import { moduleBytes } from '../app/binary.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { bindNav, navSource } from './index.mjs'
import { routesKernel } from './routes-source.mjs'
import { bytes } from './routes-bytes.mjs'

export function routesSource(logic = '', limits = {}) {
  if (typeof logic !== 'string') throw TypeError('Expected game rules.')
  return navSource(routesKernel + '\n' + logic, limits)
}
export function bindRoutes(vm) {
  const grid = bindNav(vm),
    e = vm.exports
  if (!e.rtCellPath || !e.rtReady) throw TypeError('Use an indexed navigation program.')
  return Object.defineProperties(grid, {
    prepareRoutes: { enumerable: true, value: () => !!e.rtBuild() },
    routesReady: { enumerable: true, get: () => !!e.rtReady() },
    routeBytes: { enumerable: true, value: 20 * grid.capacity.cells },
    cellPath: {
      enumerable: true,
      value: (from, to) => {
        const n = grid.width * grid.depth
        if (
          !Number.isInteger(from) ||
          from < 0 ||
          from >= n ||
          !Number.isInteger(to) ||
          to < 0 ||
          to >= n
        )
          throw RangeError('Use cell IDs inside the grid.')
        const count = e.rtCellPath(from, to)
        return count ? vm.arrays.nvTrail.slice(0, count) : null
      },
    },
  })
}
let module
export function createRouteGrid(options = {}) {
  module ??= new WebAssembly.Module(moduleBytes(bytes))
  const grid = bindRoutes(instantiate(module))
  grid.reset({ diagonal: 'never', ...options })
  return grid
}
