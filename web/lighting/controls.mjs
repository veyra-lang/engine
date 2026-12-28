const graphics = {
  play: '<path d="M7 4 20 12 7 20Z" fill="currentColor"/>',
  pause: '<path d="M8 5V19 M16 5V19" stroke-width="4"/>',
  compare: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 2V22"/>',
  center: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  expand: '<path d="M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15"/>',
  compress: '<path d="M9 3V9H3M15 3V9H21M9 21V15H3M15 21V15H21"/>',
}
export function icon(name) {
  const template = document.createElement('template')
  template.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    graphics[name] +
    '</svg>'
  return template.content.firstChild
}
export function bindOrbit(canvas, move) {
  const pointers = new Map()
  const distance = () => {
    const [a, b] = pointers.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  })
  canvas.addEventListener('pointermove', e => {
    const point = pointers.get(e.pointerId)
    if (!point) return
    const before = pointers.size === 2 ? distance() : 0
    const dx = e.clientX - point.x,
      dy = e.clientY - point.y
    point.x = e.clientX
    point.y = e.clientY
    if (pointers.size === 2) move(0, 0, (before - distance()) * 0.014)
    else move(-dx * 0.004, dy * 0.003, 0)
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(name, e => pointers.delete(e.pointerId))
  canvas.addEventListener(
    'wheel',
    e => {
      if (document.activeElement !== canvas) return
      e.preventDefault()
      move(0, 0, Math.sign(e.deltaY) * 0.18)
    },
    { passive: false },
  )
  canvas.addEventListener('keydown', e => {
    const key = {
      ArrowLeft: [-0.075, 0],
      ArrowRight: [0.075, 0],
      ArrowUp: [0, 0.045],
      ArrowDown: [0, -0.045],
      '+': [0, 0, -0.24],
      '=': [0, 0, -0.24],
      '-': [0, 0, 0.24],
    }[e.key]
    if (key) {
      e.preventDefault()
      move(...key)
    }
  })
}
