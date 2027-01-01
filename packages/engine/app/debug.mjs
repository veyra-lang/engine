// Breakpoints observe complete fixed steps. There is no mutable debugger
// state in the VM. Seeking, replaying and branching use the same predicate.
function value(state, key) {
  if (typeof key !== 'string' || !state || !Object.hasOwn(state, key))
    throw RangeError('Select a field present in the current game.')
  const item = state[key]
  if (typeof item !== 'boolean' && !Number.isFinite(item))
    throw TypeError('Watch a finite number or a boolean.')
  return item
}

function validate(state, rule) {
  if (!rule || typeof rule !== 'object') throw TypeError('Use a breakpoint condition.')
  const { field, when, value: target } = rule
  const sample = value(state, field)
  const numeric = typeof sample === 'number'
  if (when === 'change' || (numeric && (when === 'increase' || when === 'decrease'))) {
    if (target !== undefined) throw TypeError('A change condition takes no value.')
    return Object.freeze({ field, when })
  }
  if (when !== 'equal' && !(numeric && (when === 'minimum' || when === 'maximum')))
    throw RangeError('Choose a condition valid for this field.')
  if (typeof target !== typeof sample || (numeric && !Number.isFinite(target)))
    throw TypeError('Choose a value of the same type as the field.')
  if (field === 'tick' && (!Number.isSafeInteger(target) || target < 0))
    throw RangeError('A tick must be a non-negative integer.')
  return Object.freeze({ field, when, value: target })
}
function hit(row, from, to) {
  if (from === to) return false
  switch (row.when) {
    case 'change':
      return true
    case 'increase':
      return to > from
    case 'decrease':
      return to < from
    case 'minimum':
      return from < row.value && to >= row.value
    case 'maximum':
      return from > row.value && to <= row.value
    case 'equal':
      return to === row.value
  }
}
export function createBreakpoints(sample, conditions) {
  if (!Array.isArray(conditions) || conditions.length > 16)
    throw RangeError('Choose up to 16 breakpoints.')
  const rules = Object.freeze(Array.from(conditions, row => validate(sample, row)))
  const types = rules.map(row => typeof sample[row.field])
  const keys = new Set(rules.map(r => JSON.stringify(r)))
  if (keys.size !== rules.length) throw RangeError('This breakpoint is already active.')
  return Object.freeze({
    rules,
    check(before, after) {
      if (
        !Number.isSafeInteger(before?.tick) ||
        before.tick < 0 ||
        !Number.isSafeInteger(after?.tick) ||
        after.tick !== before.tick + 1
      )
        return null
      let stops
      for (let i = 0; i < rules.length; i++) {
        const r = rules[i]
        const from = value(before, r.field),
          to = value(after, r.field)
        if (typeof from !== types[i] || typeof to !== types[i])
          throw TypeError('The watched field changed type.')
        if (hit(r, from, to)) {
          stops ??= []
          stops.push({ index: i, field: r.field, from, to })
        }
      }
      return stops ? { tick: after.tick, stops } : null
    },
  })
}
