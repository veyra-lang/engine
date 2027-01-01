import { Standard } from '../render/paint.mjs'
import { RGB, Vec4 } from '../render/math.mjs'
import { surfaceKernels } from '../render/surface-kernels.mjs'
import { inspectMaterial, validateValues } from './schema.mjs'
import { compile } from './shader.mjs'
export { materialNodes, inspectMaterial } from './schema.mjs'
function pack(v, n) {
  if (n.type === 'color') {
    const c = new RGB(n.values.hex)
    return v.set(c.r, c.g, c.b, 1)
  }
  const [x = 0, y = 0, z = 0, w = 0] = Object.values(n.values)
  return v.set(x, y, z, w)
}
export function createSurfaceMaterial(source) {
  const { graph, active } = inspectMaterial(source)
  const nodes = new Map(graph.nodes.map(n => [n.id, n]))
  const plan = active.map(id => nodes.get(id))
  const gl = compile(plan, false),
    gpu = compile(plan, true)
  const uniforms = {},
    values = new Map()
  for (let i = 0; i < plan.length; i++) {
    const v = pack(new Vec4(), plan[i])
    values.set(plan[i].id, v)
    uniforms['vg' + i] = { value: v }
  }
  function patch(program) {
    program.vertex = program.vertex.replace(
      'void main(){',
      'out vec3 vgLocal;\nvoid main(){\nvgLocal=position;',
    )
    program.fragment = program.fragment
      .replace('void main(){', gl.common + '\nvoid main(){')
      .replace('// surface', gl.code)
  }
  surfaceKernels.set(
    patch,
    Object.freeze({ code: gpu.code, common: gpu.common, count: plan.length }),
  )
  const material = new Standard({ metalness: 1, uniforms, patch })
  let disposed = false
  function update(id, delta) {
    if (disposed) throw Error('Surface material was disposed.')
    const node = nodes.get(id)
    if (!node) throw RangeError('Missing material node.')
    if (!delta || Array.isArray(delta) || typeof delta !== 'object')
      throw TypeError('Expected a parameter update.')
    const next = validateValues(node.type, { ...node.values, ...delta })
    node.values = next
    if (values.has(id)) pack(values.get(id), node)
  }
  return {
    material,
    active: Object.freeze(active),
    snapshot() {
      return {
        version: 1,
        nodes: graph.nodes.map(n => ({ ...n, inputs: { ...n.inputs }, values: { ...n.values } })),
      }
    },
    update,
    dispose() {
      if (!disposed) {
        disposed = true
        material.dispose()
      }
    },
  }
}
