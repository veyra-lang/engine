import { parameterLimit } from '../render/surface-kernels.mjs'

// One vec4 per active node. This table is also the editor's public schema.
// Keep ids, UI positions and imported strings entirely out of shader source.
const range = (value, min = 0, max = 1, step = 0.01) => ({ value, min, max, step })
const detail = {
  scale: range(3, 0.1, 32, 0.1),
  slope: range(0.5, -2, 2),
  twist: range(0.6, 0, 3),
  phase: range(0, -1, 1),
}
const signal = 'number',
  colour = 'color'
const node = (output, inputs = {}, controls = {}) => ({ output, inputs, controls })
const schema = {
  color: node(colour, {}, { hex: { value: '#ffba68' } }),
  value: node(signal, {}, { amount: range(0.5) }),
  noise: node(
    signal,
    {},
    {
      scale: range(2, 0.1, 32, 0.01),
      detail: range(0.5, 0, 0.85),
      contrast: range(1.4, 0.1, 8, 0.1),
      offset: range(0, -10, 10, 0.05),
    },
  ),
  wave: node(signal, { warp: signal }, detail),
  strata: node(
    signal,
    { source: signal },
    { scale: range(8, 0.1, 24, 0.1), detail: range(0.65), phase: range(0, -1, 1) },
  ),
  rings: node(signal, { warp: signal }, detail),
  checks: node(signal, {}, { scale: range(8, 1, 64, 1) }),
  gradient: node(
    signal,
    {},
    { angle: range(0, -180, 180, 1), scale: range(0.5, 0.1, 8, 0.1), center: range(0, -2, 2) },
  ),
  edge: node(signal, {}, { power: range(2, 0.1, 12, 0.1) }),
  invert: node(signal, { source: signal }),
  contrast: node(
    signal,
    { source: signal },
    { center: range(0.5), width: range(0.2, 0.001, 1, 0.001) },
  ),
  add: node(signal, { a: signal, b: signal }),
  product: node(signal, { a: signal, b: signal }),
  mix: node(colour, { a: colour, b: colour, mask: signal }, { amount: range(0.5) }),
  tint: node(colour, { color: colour, mask: signal }, { strength: range(1) }),
  surface: node(
    'surface',
    { color: colour, roughness: signal, metalness: signal, glow: colour, height: signal },
    {
      roughness: range(0.33, 0.05, 1),
      metalness: range(0.12),
      glow: range(0.3, 0, 4),
      relief: range(0.02, 0, 0.15, 0.001),
    },
  ),
}
function freeze(value) {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) freeze(v)
    Object.freeze(value)
  }
  return value
}
export const materialNodes = freeze(schema)
function fields(obj, allowed, label) {
  if (
    !obj ||
    typeof obj !== 'object' ||
    Array.isArray(obj) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(obj))
  )
    throw TypeError('Expected ' + label + ' to be an object.')
  for (const k of Object.keys(obj))
    if (!Object.hasOwn(allowed, k))
      throw RangeError('Unknown ' + label + ' field ' + k.slice(0, 32) + '.')
}
export function validateValues(type, requested) {
  const specs = materialNodes[type].controls
  fields(requested, specs, 'parameter')
  const result = {}
  for (const [k, f] of Object.entries(specs)) {
    const x = Object.hasOwn(requested, k) ? requested[k] : f.value
    if (typeof f.value === 'string') {
      if (typeof x !== 'string' || !/^#[a-f0-9]{6}$/i.test(x))
        throw TypeError('Expected an sRGB #rrggbb color.')
      result[k] = x.toLowerCase()
    } else {
      if (!Number.isFinite(x) || x < f.min || x > f.max || (f.step === 1 && !Number.isInteger(x)))
        throw RangeError('Out of range parameter ' + k + '.')
      result[k] = x
    }
  }
  return result
}
const identifier = s => typeof s === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(s)
export function inspectMaterial(graph) {
  fields(graph, { version: 1, nodes: 1 }, 'material')
  if (
    graph.version !== 1 ||
    !Array.isArray(graph.nodes) ||
    !graph.nodes.length ||
    graph.nodes.length > parameterLimit
  )
    throw RangeError('Expected a version 1 graph with 1 to ' + parameterLimit + ' nodes.')
  const ids = new Map()
  let root
  for (const n of graph.nodes) {
    fields(n, { id: 1, type: 1, values: 1, inputs: 1, x: 1, y: 1 }, 'node')
    const { id, type, values = {}, inputs = {} } = n
    if (!identifier(id) || ids.has(id))
      throw RangeError('Use unique node names starting with a letter.')
    if (typeof type !== 'string' || !Object.hasOwn(materialNodes, type))
      throw TypeError('Unknown material node type.')
    if (type === 'surface') {
      if (root) throw RangeError('Only one surface output is allowed.')
      root = id
    }
    fields(inputs, materialNodes[type].inputs, 'connection')
    const next = { id, type, values: validateValues(type, values), inputs: { ...inputs } }
    for (const key of ['x', 'y'])
      if (Object.hasOwn(n, key)) {
        if (!Number.isFinite(n[key]) || Math.abs(n[key]) > 1e4)
          throw RangeError('Invalid node position.')
        next[key] = n[key]
      }
    ids.set(id, next)
  }
  if (!root) throw RangeError('Missing surface output.')
  const visited = new Set(),
    visiting = new Set(),
    order = []
  function visit(id) {
    if (visited.has(id)) return
    if (visiting.has(id)) throw RangeError('Cyclic material connection at ' + id + '.')
    visiting.add(id)
    const n = ids.get(id)
    for (const [port, kind] of Object.entries(materialNodes[n.type].inputs)) {
      if (!Object.hasOwn(n.inputs, port)) continue
      const ref = n.inputs[port]
      if (!identifier(ref) || !ids.has(ref))
        throw RangeError('Missing material input for ' + n.id + '.' + port + '.')
      if (materialNodes[ids.get(ref).type].output !== kind)
        throw TypeError('Wrong input type for ' + n.id + '.' + port + '.')
      visit(ref)
    }
    visiting.delete(id)
    visited.add(id)
    order.push(id)
  }
  visit(root)
  const active = order.slice()
  // Validate disconnected components too. They produce no instructions.
  for (const id of ids.keys()) visit(id)
  return { graph: { version: 1, nodes: Array.from(ids.values()) }, active }
}
