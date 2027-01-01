import { moduleBytes } from '../app/binary.mjs'
import { instantiate } from '@veyra-lang/veyra'
import { bindPhysics3 } from './index.mjs'
import { assemble } from './layout.mjs'
import { bytes } from './compound-bytes.mjs'
import { fullKernel } from './compound-source.mjs'
let module
export function compoundSource(logic = '', limits = {}) {
  return assemble(fullKernel, logic, limits)
}
export function bindCompoundWorld(vm) {
  if (!vm?.exports?.p3Compound) throw TypeError('Expected the compound 3D physics kernel.')
  return bindPhysics3(vm)
}
export function createCompoundWorld(options) {
  module ??= new WebAssembly.Module(moduleBytes(bytes))
  const world = bindCompoundWorld(instantiate(module))
  world.reset()
  if (options) world.configure(options)
  return world
}
