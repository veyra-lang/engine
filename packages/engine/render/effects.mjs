// Features in separate entry points share a renderer without handing
// application code its command encoder or owning a second GPU device.
export const fieldStorage = new WeakMap()
const hosts = new WeakMap()
export function bindEffects(view, surface, effects, budget) {
  hosts.set(view, { surface, effects, budget, used: 0 })
}
export const effectBytes = view => hosts.get(view)?.used ?? 0
// Each owner replaces a reservation atomically. A failed growth keeps
// the previous reservation live so the caller can still use that buffer.
export function reserveEffect(view, bytes) {
  const host = hosts.get(view)
  if (!host) throw Error('Expected a live scene renderer.')
  let size = 0
  function resize(next) {
    if (!Number.isSafeInteger(next) || next < 0 || host.used + next - size > host.budget)
      throw RangeError('Compute and particle buffers exceed the effect memory budget.')
    host.used += next - size
    size = next
  }
  resize(bytes)
  return resize
}
export function effectDevice(view) {
  const host = hosts.get(view)
  if (!host) throw Error('Expected a live scene renderer.')
  return host.surface()
}
export function attachEffect(view, effect) {
  const host = hosts.get(view)
  if (!host) throw Error('Expected a live scene renderer.')
  if (host.effects.size >= 128) throw RangeError('Use at most 128 effects per renderer.')
  host.effects.add(effect)
  return () => host.effects.delete(effect)
}
export function disposeEffects(view) {
  const host = hosts.get(view)
  if (!host) return
  hosts.delete(view)
  for (const effect of host.effects) effect.dispose()
  host.effects.clear()
}
export function drawEffects(effects, pass, scene, camera) {
  let calls = 0,
    triangles = 0
  for (const effect of effects) {
    if (!effect.node || !effect.node.layers.test(camera.layers)) continue
    let item = effect.node
    while (item && item !== scene && item.visible) item = item.parent
    if (item !== scene || !scene.visible) continue
    const count = effect.draw(pass, camera)
    if (count) {
      calls++
      triangles += count
    }
  }
  return { calls, triangles }
}
