// Optional adapters that own a group of bodies cannot rely on reusable
// integer slots. Only allocate a map for a VM that uses such an adapter.
const active = new WeakMap()
const kept = new WeakMap()
export function own(vm, id, identity) {
  if (!active.has(vm)) active.set(vm, new Map())
  active.get(vm).set(id, identity)
}
export function owned(vm, id, identity) {
  return active.get(vm)?.get(id) === identity
}
export function release(vm, id) {
  active.get(vm)?.delete(id)
}
export function resetOwners(vm) {
  active.delete(vm)
}
export function saveOwners(vm, snapshot) {
  const slots = active.get(vm)
  if (slots?.size) kept.set(snapshot, { vm, slots: new Map(slots) })
  return snapshot
}
export function restoreOwners(vm, snapshot) {
  const saved = kept.get(snapshot)
  if (saved?.vm === vm) active.set(vm, new Map(saved.slots))
  else active.delete(vm)
}
