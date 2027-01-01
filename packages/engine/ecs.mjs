import { load } from '@veyra-lang/veyra'
import { ecsKernel } from './gen/ecs.mjs'
import { loadState, saveState, stateHash, stateParts } from './app/state.mjs'

function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw TypeError('Supply named components and columns.')
  return value
}
function names(o) {
  const keys = Object.keys(record(o)).sort()
  for (const name of keys)
    if (
      !/^[a-zA-Z][A-Za-z0-9_]{0,38}$/.test(name) ||
      ['constructor', 'prototype', '__proto__'].includes(name)
    )
      throw RangeError('Use a short identifier for each component or column.')
  return keys
}
function mask(masks, keys) {
  let bits = 0
  if (!Array.isArray(keys)) throw TypeError('Use an array of component names.')
  for (const k of keys) {
    if (typeof k !== 'string' || masks[k] === undefined) throw RangeError('Unknown component.')
    bits |= masks[k]
  }
  return bits
}
// A hot query can opt into two dense integer lanes. Store 1-based ranks
// so the all-zero VM image already represents a valid empty group.
function indexSource({ name, include, exclude }) {
  return `buffer ecRows_${name}: int[EC_CAPACITY]
buffer ecRank_${name}: int[EC_CAPACITY]
state ecSize_${name} = 0
pub fn ecWant_${name}() -> int = ${include}
pub fn ecSkip_${name}() -> int = ${exclude}
fn ecTrack_${name}(i: int, wanted: int) {
    let rank = ecRank_${name}[i]
    if (wanted & ${include | exclude}) == ${include} {
        if rank == 0 {
            ecRows_${name}[ecSize_${name}] = i
            ecSize_${name} += 1
            ecRank_${name}[i] = ecSize_${name}
        }
    } else if rank != 0 {
        ecSize_${name} -= 1
        let last = ecRows_${name}[ecSize_${name}]
        ecRows_${name}[rank - 1] = last
        ecRank_${name}[last] = rank
        ecRows_${name}[ecSize_${name}] = 0
        ecRank_${name}[i] = 0
    }
}`
}
function layout(options) {
  const { capacity = 4096, components } = record(options)
  if (Object.keys(options).some(key => !['components', 'capacity', 'groups'].includes(key)))
    throw RangeError('Unexpected ECS option.')
  const kinds = names(components)
  if (
    !Number.isInteger(capacity) ||
    capacity < 1 ||
    capacity > 262144 ||
    !kinds.length ||
    kinds.length > 31
  )
    throw RangeError('Use 1–31 components and a capacity from 1 to 262144.')
  let total = 0,
    bytes = 12
  const masks = Object.create(null),
    fields = [],
    reset = [],
    contract = []
  for (let i = 0; i < kinds.length; i++) {
    const name = kinds[i],
      desc = components[name]
    if (['ALL', 'CAPACITY', 'WORDS', 'SETS', 'KINDS'].includes(name))
      throw RangeError('Reserved ECS constant.')
    const columns = names(desc)
    const bit = (masks[name] = 2 ** i)
    fields.push('const EC_' + name + ' = ' + bit)
    contract.push('pub fn ecTag_' + name + '() -> int = EC_' + name)
    if (!columns.length) continue
    const spec = []
    const init = []
    for (const key of columns) {
      const type = desc[key]
      if (!['int', 'real', 'double'].includes(type))
        throw TypeError('Use int, real or double lanes.')
      bytes += type === 'double' ? 8 : 4
      total++
      spec.push(key + ': ' + type)
      init.push('ec_' + name + '[i].' + key + ' = ' + (type === 'int' ? '0' : '0.0'))
    }
    fields.push('field ec_' + name + '[EC_CAPACITY] { ' + spec.join(', ') + ' }')
    reset.push(
      'if (wanted & EC_' + name + ') != 0 {\n        ' + init.join('\n        ') + '\n    }',
    )
  }
  const groups = names(options.groups ?? {}).map(name => {
    const optionsForGroup = record(options.groups[name])
    if (Object.keys(optionsForGroup).some(k => k !== 'include' && k !== 'exclude'))
      throw RangeError('Expected include and optional exclude for a group.')
    const include = mask(masks, optionsForGroup.include)
    const exclude = mask(masks, optionsForGroup.exclude ?? [])
    if (!include || include & exclude)
      throw RangeError('Include one or more components, with no overlap.')
    return { name, include, exclude }
  })
  if (groups.length > 16) throw RangeError('Use at most 16 indexed groups.')
  bytes += 8 * groups.length
  for (const group of groups) {
    fields.push(indexSource(group))
    reset.push(
      'if (wanted & ' +
        (group.include | group.exclude) +
        ') != 0 { ecTrack_' +
        group.name +
        '(i, ecBits[i] ^ wanted) }',
    )
  }
  if (total > 256 || capacity * bytes > 48 * 1024 * 1024)
    throw RangeError('Limit component data to 256 columns and 48 MiB.')
  const source = ecsKernel
    .replace('const EC_CAPACITY = 4096', 'const EC_CAPACITY = ' + capacity)
    .replace('const EC_KINDS = 1', 'const EC_KINDS = ' + kinds.length)
    .replace('const EC_ALL = 1', 'const EC_ALL = ' + (2 ** kinds.length - 1))
    .replace('// component fields', fields.concat(contract).join('\n'))
    .replace('// component reset', reset.join('\n    '))
  return { source, masks: Object.freeze(masks), kinds, capacity, groups }
}
// Keep only validated identifiers and storage types in the generated
// declarations. The optional logic string is the game's own Veyra program.
export function ecsSource(logic = '', options) {
  if (typeof logic !== 'string') throw TypeError('Expected Veyra rules.')
  const { source } = layout(options)
  return logic.trim() ? source.trimEnd() + '\n\n' + logic : source
}
const column = { int: Int32Array, real: Float32Array, double: Float64Array }
export function createECS(options, logic = '') {
  return bindECS(load(ecsSource(logic, options), { maxBytes: 64 << 20, simd: false }), options)
}
export function bindECS(vm, options) {
  const { masks, kinds, capacity, groups } = layout(options)
  const { exports: e, arrays: a } = vm
  const lanes = Object.create(null)
  if (
    !e.ecNext ||
    a.ecId?.length !== capacity ||
    a.ecSets?.length !== Math.ceil(capacity / 32) * kinds.length
  )
    throw TypeError('Mismatched entity capacity or component count.')
  let total = 0
  for (const k of kinds) {
    if (e['ecTag_' + k]?.() !== masks[k]) throw TypeError('Component does not match the program.')
    const fields = (lanes[k] = Object.create(null))
    for (const [name, type] of Object.entries(options.components[k])) {
      const lane = (fields[name] = a['ec_' + k + '.' + name])
      if (!(lane instanceof column[type]) || lane.length !== capacity)
        throw TypeError('Mismatched entity field.')
      total++
    }
    Object.freeze(fields)
  }
  if (Object.keys(a).filter(key => key.startsWith('ec_') && key.includes('.')).length !== total)
    throw TypeError('Unexpected ECS fields. The prefix ec_ is reserved.')
  const snapshots = new WeakMap(),
    parts = stateParts(vm)
  if (Object.keys(a).filter(name => name.startsWith('ecRows_')).length !== groups.length)
    throw TypeError('Mismatched ECS groups.')
  const indexed = Object.create(null)
  for (const { name, include, exclude } of groups) {
    if (
      e['ecWant_' + name]?.() !== include ||
      e['ecSkip_' + name]?.() !== exclude ||
      a['ecRows_' + name]?.length !== capacity
    )
      throw TypeError('Mismatched ECS group filter.')
    indexed[name] = () =>
      Array.from(a['ecRows_' + name].subarray(0, e['ecSize_' + name].value), i => a.ecId[i])
  }
  const bitsFor = keys => mask(masks, keys)
  function slot(id) {
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return -1
    return e.ecIndex(id)
  }
  function requireId(id) {
    const index = slot(id)
    if (index < 0) throw RangeError('Unknown or expired entity handle.')
    return index
  }
  function edit(id, entries) {
    // Validate the entire patch before changing membership or any lane.
    const writes = []
    const all = Object.keys(record(entries))
    const bits = bitsFor(all)
    for (const k of all) {
      const data = entries[k]
      if (data === true) continue
      for (const [name, v] of Object.entries(record(data))) {
        const field = lanes[k][name]
        if (!field) throw RangeError('Unknown component field.')
        if (
          !Number.isFinite(v) ||
          (field instanceof Int32Array && v !== (v | 0)) ||
          (field instanceof Float32Array && !Number.isFinite(Math.fround(v)))
        )
          throw RangeError('Invalid component value.')
        writes.push([field, v])
      }
    }
    if (id === null) {
      id = e.ecSpawn(bits)
      if (!id) throw RangeError('No free entity slots.')
    } else {
      requireId(id)
      e.ecGive(id, bits)
    }
    const index = e.ecIndex(id)
    for (const [field, v] of writes) field[index] = v
    return id
  }
  return {
    vm,
    masks,
    capacity,
    lanes: Object.freeze(lanes),
    groups: Object.freeze(indexed),
    get count() {
      return e.ecCount.value
    },
    get hash() {
      return stateHash(vm, parts)
    },
    spawn(values = {}) {
      return edit(null, values)
    },
    update(id, values) {
      requireId(id)
      edit(id, values)
    },
    remove(id, keys) {
      requireId(id)
      e.ecDrop(id, bitsFor(keys))
    },
    clear() {
      e.ecClear()
    },
    destroy(id) {
      return slot(id) >= 0 && !!e.ecDestroy(id)
    },
    has(id, keys = []) {
      return slot(id) >= 0 && !!e.ecHas(id, bitsFor(keys))
    },
    indexOf: slot,
    query(include = [], exclude = []) {
      const yes = bitsFor(include),
        no = bitsFor(exclude)
      const ids = []
      for (let i = e.ecNext(0, yes, no); i >= 0; i = e.ecNext(i + 1, yes, no)) ids.push(a.ecId[i])
      return ids
    },
    snapshot() {
      const token = Object.freeze({})
      snapshots.set(token, saveState(parts))
      return token
    },
    restore(saved) {
      if (!snapshots.has(saved)) throw TypeError('Use a snapshot of this ECS instance.')
      loadState(parts, snapshots.get(saved))
    },
  }
}
