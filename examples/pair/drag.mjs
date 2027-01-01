import { bases, localVector } from '../../packages/engine/transforms.mjs'

// Preview a subtree in the editor VM while dragging. The authoring document
// is modified only when the user applies the draft.
export function gestures(view, { current, select, draft, draw, rebuild, editable }) {
  const stage = view.host
  let drag = null
  const position = e => {
    const rect = stage.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  const zoom = n => {
    view.zoom *= n
    draw()
  }
  stage.addEventListener(
    'wheel',
    e => {
      if (!view.game) return
      e.preventDefault()
      zoom(Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.0017))
    },
    { passive: false },
  )
  stage.addEventListener('keydown', e => {
    if (!view.game) return
    if (e.key === '+' || e.key === '=') zoom(1.15)
    else if (e.key === '-') zoom(1 / 1.15)
    else if (e.key === 'Home') view.home()
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
      view.orbit(
        e.key === 'ArrowLeft' ? 0.15 : e.key === 'ArrowRight' ? -0.15 : 0,
        e.key === 'ArrowUp' ? 0.12 : e.key === 'ArrowDown' ? -0.12 : 0,
      )
    else return
    e.preventDefault()
    draw()
  })
  stage.addEventListener('contextmenu', e => e.preventDefault())
  stage.addEventListener('pointerdown', e => {
    if (!view.game || drag) return
    const point = position(e)
    const i = view.pick(point.x, point.y)
    if (e.button !== 0 || i < 0) {
      drag = { owner: e.pointerId, orbit: true, point }
    } else {
      if (!editable()) return
      const objects = view.game.objects
      const node = objects[i]
      if (!node || !select(node.id)) return
      const vm = view.game.vm
      const side = view.game.level.mode === '2d'
      const y = vm.arrays['item.y'][i]
      const start = view.point(point.x, point.y, y)
      if (!start) return
      const members = new Set([node.id])
      const parts = []
      for (const [index, n] of objects.entries()) {
        if (!members.has(n.id) && !members.has(n.parent)) continue
        members.add(n.id)
        const a = vm.arrays
        parts.push({
          index,
          player: n.kind === 'player',
          x: a['item.x'][index],
          y: a['item.y'][index],
          z: a['item.z'][index],
        })
      }
      drag = {
        owner: e.pointerId,
        vm,
        point,
        node,
        parts,
        side,
        y,
        start,
        parent: bases(objects, side).get(node.parent),
        vertical: e.shiftKey,
      }
    }
    stage.setPointerCapture(e.pointerId)
  })
  stage.addEventListener('pointermove', e => {
    const d = drag
    if (!d || d.owner !== e.pointerId) return
    const p = position(e),
      dx = p.x - d.point.x,
      dy = p.y - d.point.y
    if (d.orbit) {
      view.orbit(-dx * 0.006, dy * 0.006)
      d.point = p
      draw()
      return
    }
    if (d.vm !== view.game.vm || (!d.delta && Math.hypot(dx, dy) < 4)) return
    const end = view.point(p.x, p.y, d.y)
    if (!end) return
    const delta = (d.delta = { x: end.x - d.start.x, y: 0, z: 0 })
    if (d.side) delta.y = end.y - d.start.y
    else if (d.vertical || e.shiftKey) {
      delta.x = 0
      delta.y = -dy / Math.max(1, view.project(0, 0, 0).y - view.project(0, 1, 0).y)
    } else delta.z = end.z - d.start.z
    for (const part of d.parts)
      for (const field of ['x', 'y', 'z']) {
        d.vm.arrays['item.' + field][part.index] = part[field] + delta[field]
        if (part.player)
          d.vm.exports['player' + field.toUpperCase()].value = part[field] + delta[field]
      }
    draw()
  })
  function finish(e) {
    if (drag?.owner !== e.pointerId) return
    const d = drag
    drag = null
    if (!d.delta || d.vm !== view.game.vm) return
    if (e.type === 'pointerup' && current() === d.node.id && editable()) {
      const change = localVector(d.parent, d.delta)
      for (const key of ['x', 'y', 'z'])
        if (Math.abs(change[key]) > 1e-8) draft(key, +(d.node[key] + change[key]).toFixed(3))
    }
    rebuild()
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stage.addEventListener(event, finish)
}
