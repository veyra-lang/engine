import { cast, ink } from './cast.mjs'
import { rounds } from './skins.mjs'

// dies.vey carves the raised garnish of a wheel onto its rind.
export function carveRind(vm, recipe, coarse = false) {
  if (!Number.isInteger(recipe) || !rounds[recipe]) throw RangeError('Unknown cheese')
  const [, wax, accent] = rounds[recipe].colors
  vm.e.carveGarnish(recipe, coarse, ink(wax), ink(accent))
  return cast(vm).computeVertexNormals()
}
