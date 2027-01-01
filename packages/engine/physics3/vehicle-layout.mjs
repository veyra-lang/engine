import { assemble } from './layout.mjs'
// Replace explicit build-time hooks only in this optional distribution.
// The ordinary 3D solver carries no controller storage or per-tick loop.
export function withVehicles(kernel, addition, logic = '', limits = {}) {
  if (typeof logic !== 'string') throw TypeError('Expected Veyra rules.')
  for (const [where, call] of [
    ['reset', 'rvReset()'],
    ['removal', 'rvDetach(i)'],
    ['forces', 'rvForces()'],
  ]) {
    const mark = '// optional vehicle ' + where
    if (kernel.split(mark).length !== 2) throw Error('Missing vehicle hook ' + mark)
    kernel = kernel.replace(mark, call)
  }
  return assemble(kernel, addition + '\n' + logic, limits)
}
