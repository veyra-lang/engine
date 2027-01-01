import { load } from '@veyra-lang/veyra'
import { stateParts, stateHash, saveState, loadState } from '../app/state.mjs'
import { behaviorKernel } from './behavior-source.mjs'

// Branches are compiled once into ordinary Veyra. The path to the one
// running leaf is implicit in its preorder number. No stack per agent.
function layout(options) {
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    Object.keys(options).some(k => k !== 'agents' && k !== 'tree')
  )
    throw TypeError('Expected a tree and an optional agent capacity.')
  const { agents = 1024, tree } = options
  if (!Number.isInteger(agents) || agents < 1 || agents > 262144)
    throw RangeError('Use 1–262144 agents.')
  let count = 0
  const facts = Object.create(null),
    actions = Object.create(null)
  const names = [null]
  const bodies = []
  function id(key) {
    if (
      typeof key !== 'string' ||
      !/^[a-zA-Z][a-zA-Z0-9_]{0,38}$/.test(key) ||
      key === 'constructor' ||
      key === 'prototype'
    )
      throw TypeError('Use a short identifier for each fact and action.')
    return key
  }
  function visit(node, depth) {
    if (++count > 255 || depth > 24) throw RangeError('Limit a tree to 255 nodes and 24 levels.')
    if (!node || typeof node !== 'object' || Array.isArray(node))
      throw TypeError('Expected a behavior node.')
    const keys = Object.keys(node).filter(k => k !== 'memory')
    if (keys.length !== 1) throw TypeError('Use one behavior operation per node.')
    const type = keys[0],
      value = node[type],
      number = count
    const prefix = 'fn btNode' + number + '(prev: int, result: int, facts: int, age: int) -> int '
    const group = type === 'sequence' || type === 'selector'
    if ('memory' in node && (!group || typeof node.memory !== 'boolean'))
      throw TypeError('Memory is a boolean option for a composite node.')
    if (group) {
      if (!Array.isArray(value) || value.length === 0 || value.length > 254)
        throw RangeError('Expected a nonempty list of branches.')
      const children = []
      for (const child of value) children.push(visit(child, depth + 1))
      const pass = type === 'sequence' ? 'BT_SUCCESS' : 'BT_FAILURE'
      const lines = ['{', '    var out = ' + pass]
      for (let j = 0; j < children.length; j++) {
        const skip = node.memory && j + 1 < children.length
        const indent = skip ? '        ' : '    '
        if (skip)
          lines.push(
            '    if prev < ' + (children[j + 1] << 8) + ' || prev >= ' + ((count + 1) << 8) + ' {',
          )
        lines.push(indent + 'out = btNode' + children[j] + '(prev, result, facts, age)')
        if (j + 1 < children.length) lines.push(indent + 'if out != ' + pass + ' { return out }')
        if (skip) lines.push('    }')
      }
      lines.push('    return out', '}')
      bodies.push(prefix + lines.join('\n'))
    } else if (type === 'if' || type === 'unless') {
      const key = id(value)
      if (!facts[key]) {
        const bit = Object.keys(facts).length
        if (bit >= 31) throw RangeError('Use at most 31 distinct facts.')
        facts[key] = 2 ** bit
      }
      bodies.push(
        prefix +
          '= (facts & BT_IF_' +
          key +
          ') ' +
          (type === 'if' ? '!=' : '==') +
          ' 0 ? BT_SUCCESS : BT_FAILURE',
      )
    } else if (type === 'action') {
      const key = id(value)
      if (!actions[key]) {
        actions[key] = names.length
        names.push(key)
      }
      const leaf = (number << 8) | actions[key]
      bodies.push(prefix + '= prev == ' + leaf + ' && result != BT_RUNNING ? result : ' + leaf)
    } else if (type === 'wait') {
      if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647)
        throw RangeError('Use a positive whole number of wait ticks.')
      const leaf = number << 8
      bodies.push(prefix + '= prev == ' + leaf + ' && age >= ' + value + ' ? BT_SUCCESS : ' + leaf)
    } else throw TypeError('Unknown behavior node.')
    return number
  }
  visit(tree, 1)
  const program = [
    ...Object.keys(facts).map(k => 'const BT_IF_' + k + ' = ' + facts[k]),
    ...Object.keys(actions).map(k => 'const BT_DO_' + k + ' = ' + actions[k]),
    ...bodies,
  ].join('\n')
  let signature = 0
  for (let i = 0; i < program.length; i++)
    signature = (Math.imul(signature, 31) + program.charCodeAt(i)) | 0
  const source = behaviorKernel
    .replace('const BT_AGENTS = 1024', 'const BT_AGENTS = ' + agents)
    .replace('const BT_BITS = 0', 'const BT_BITS = ' + (2 ** Object.keys(facts).length - 1))
    .replace(
      /\/\/ tree program[\s\S]*?\/\/ end program/,
      program + '\npub fn btLayout() -> int = ' + (signature & 2147483647),
    )
  return {
    source,
    signature: signature & 2147483647,
    agents,
    names,
    facts: Object.freeze(facts),
    actions: Object.freeze(actions),
  }
}
export function behaviorSource(logic = '', options) {
  if (typeof logic !== 'string') throw TypeError('Expected game rules.')
  return layout(options).source + '\n' + logic
}
export function createBehavior(options, logic = '') {
  return bindBehavior(load(behaviorSource(logic, options), { simd: false }), options)
}
export function bindBehavior(vm, options) {
  const { agents, facts, actions, names, signature } = layout(options)
  const { arrays: a, exports: e } = vm
  if (!e.btStep || a.btCursor?.length !== agents || e.btLayout?.() !== signature)
    throw TypeError('Mismatched behavior program.')
  const check = i => {
    if (!Number.isInteger(i) || i < 0 || i >= agents) throw RangeError('Unknown behavior agent.')
    return i
  }
  const parts = stateParts(vm),
    snapshots = new WeakMap()
  return {
    vm,
    agents,
    facts,
    actions,
    get hash() {
      return stateHash(vm, parts)
    },
    reset(i) {
      e.btReset(check(i))
    },
    step(i, flags = [], response = 'running') {
      check(i)
      let bits = 0
      if (!Array.isArray(flags)) throw TypeError('Use an array of true facts.')
      for (const flag of flags) {
        if (typeof flag !== 'string' || !facts[flag]) throw RangeError('Unknown behavior fact.')
        bits |= facts[flag]
      }
      const result =
        response === 'running'
          ? -2
          : response === 'success'
            ? 0
            : response === 'failure'
              ? -1
              : null
      if (result === null) throw RangeError('Expected running, success or failure.')
      const status = e.btStep(i, bits, result)
      if (status === -3) throw RangeError('Only a pending action accepts a response.')
      return {
        status: status === -1 ? 'failure' : status === 0 ? 'success' : 'running',
        action: names[status] ?? null,
        leaf: a.btCursor[i] >>> 8,
        age: a.btAge[i],
        cancelled: names[a.btCancel[i]] ?? null,
      }
    },
    snapshot() {
      const key = Object.freeze({})
      snapshots.set(key, saveState(parts))
      return key
    },
    restore(token) {
      if (!snapshots.has(token)) throw TypeError('Use a snapshot from this behavior world.')
      loadState(parts, snapshots.get(token))
    },
  }
}
