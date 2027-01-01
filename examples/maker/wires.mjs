import { materialNodes as spec } from '@veyra-lang/engine/material'

const $ = id => document.getElementById(id)
const board = $('board'),
  paper = $('paper'),
  wires = $('wires')
const swatch = { color: '#ffc376', number: '#8ebcff', surface: '#80eec8' }
const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
function element(parent, kind, cls, caption) {
  const el = document.createElement(kind)
  el.className = cls
  if (caption != null) el.textContent = caption
  parent.append(el)
  return el
}
export function wireEditor({ ui, get, active, choose, connect, report, begin, finish }) {
  let zoom = 1,
    dx = 0,
    dy = 0,
    drag,
    link
  const cards = new Map(),
    ports = new Map()
  const items = () => get().graph.nodes
  const key = (id, port = '') => id + '.' + port
  const model = id => items().find(n => n.id === id)
  function update() {
    paper.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + zoom + ')'
    board.style.backgroundPosition = dx + 'px ' + dy + 'px'
    board.style.backgroundSize = zoom * 24 + 'px ' + zoom * 24 + 'px'
    $('fit').textContent = Math.round(zoom * 100) + '%'
  }
  function center(n) {
    const el = cards.get(n.id)
    const x = dx + n.x * zoom,
      y = dy + n.y * zoom
    const w = el.offsetWidth * zoom,
      h = el.offsetHeight * zoom
    if (x < 9 || y < 9 || x + w > board.clientWidth - 9 || y + h > board.clientHeight - 30) {
      dx += (board.clientWidth - w) / 2 - x
      dy += (board.clientHeight - h) / 2 - y
      update()
    }
  }
  function fit() {
    if (!cards.size || !board.clientWidth) return
    const nodes = items()
    const left = Math.min(...nodes.map(n => n.x)),
      top = Math.min(...nodes.map(n => n.y))
    const w = Math.max(...nodes.map(n => n.x + cards.get(n.id).offsetWidth)) - left
    const h = Math.max(...nodes.map(n => n.y + cards.get(n.id).offsetHeight)) - top
    const width = board.clientWidth,
      height = board.clientHeight - 26
    zoom = clamp(Math.min((width - 44) / w, (height - 38) / h), 0.012, 1.2)
    dx = (width - w * zoom) / 2 - left * zoom
    dy = (height - h * zoom) / 2 - top * zoom
    update()
  }
  function scale(step, x = board.clientWidth / 2, y = board.clientHeight / 2) {
    const next = clamp(zoom * step, 0.012, 2.25)
    dx = x - ((x - dx) * next) / zoom
    dy = y - ((y - dy) * next) / zoom
    zoom = next
    update()
  }
  function free() {
    const x0 = (board.clientWidth / 2 - dx) / zoom - 84,
      y0 = (board.clientHeight / 2 - dy) / zoom - 55
    const point = n => Math.round(clamp(n, -9500, 9500))
    for (let r = 0; r <= 8; r++) {
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue
          const x = point(x0 + i * 194),
            y = point(y0 + j * 162)
          if (
            !items().some(
              n =>
                x < n.x + 191 &&
                x + 191 > n.x &&
                y < n.y + cards.get(n.id).offsetHeight + 14 &&
                y + 150 > n.y,
            )
          )
            return { x, y }
        }
    }
    return { x: point(x0), y: point(y0) }
  }
  function point(socket) {
    const { id, port } = socket.dataset,
      n = model(id)
    return [n.x + (port ? 0 : 168), n.y + (port ? socket.parentElement.offsetTop + 13 : 19)]
  }
  function curve(start, end, kind, ghost = false) {
    const [a, b] = start,
      [c, d] = end
    const k = clamp(Math.abs(c - a) * 0.55, 40, 210)
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute(
      'd',
      'M' + a + ' ' + b + ' C' + (a + k) + ' ' + b + ',' + (c - k) + ' ' + d + ',' + c + ' ' + d,
    )
    path.setAttribute('stroke', swatch[kind])
    if (ghost) path.setAttribute('stroke-dasharray', '5 5')
    wires.append(path)
  }
  function lines(pointer) {
    wires.replaceChildren()
    for (const n of items())
      for (const [port, id] of Object.entries(n.inputs)) {
        const from = ports.get(key(id)),
          to = ports.get(key(n.id, port))
        curve(point(from), point(to), from.dataset.kind)
      }
    if (link && pointer) {
      const p = point(link)
      curve(...(link.dataset.port ? [pointer, p] : [p, pointer]), link.dataset.kind, true)
    }
  }
  function cancel() {
    link?.classList.remove('armed')
    link = null
    $('hint').textContent =
      board.clientWidth < 480
        ? 'Связи можно менять в настройках узла'
        : 'Соедините выход справа со входом слева. Для отмены нажмите Esc'
    if (cards.size) lines()
  }
  function tap(socket) {
    if (socket === link) {
      cancel()
      return
    }
    if (link && !!link.dataset.port !== !!socket.dataset.port) {
      const from = link.dataset.port ? socket : link,
        to = link.dataset.port ? link : socket
      cancel()
      if (from.dataset.kind !== to.dataset.kind) {
        report(
          to.dataset.kind === 'color'
            ? 'На вход нужен цвет. Выберите жёлтый выход.'
            : 'На вход нужно число. Выберите голубой выход.',
          true,
        )
        return
      }
      connect(from.dataset.id, to.dataset.id, to.dataset.port)
    } else {
      cancel()
      link = socket
      link.classList.add('armed')
      $('hint').textContent =
        'Выберите ' + (socket.dataset.port ? 'выход' : 'вход') + ' того же цвета'
    }
  }
  function socket(n, parent, port, kind, title) {
    const b = element(
      parent,
      'button',
      'socket ' + (!port ? 'out' : n.inputs[port] ? 'connected' : ''),
    )
    b.title = title
    b.setAttribute('aria-label', title)
    b.style.setProperty('--socket', swatch[kind])
    Object.assign(b.dataset, { id: n.id, port, kind })
    ports.set(key(n.id, port), b)
    b.onclick = e => {
      if (e.detail === 0) tap(b)
    }
  }
  function sample(n) {
    const s = cards.get(n.id).querySelector('.sample')
    if (!s) return
    if (n.type === 'color') {
      const hex = n.values.hex
      s.style.background = hex
      const values = hex
        .slice(1)
        .match(/../g)
        .map(k => parseInt(k, 16))
      s.style.color =
        values[0] * 0.299 + values[1] * 0.587 + values[2] * 0.114 > 142 ? '#111829' : '#fff'
      s.textContent = hex.toUpperCase()
    } else {
      const k = Object.keys(n.values)[0]
      s.textContent = k ? ui[k] + '  ' + n.values[k] : 'По ракурсу'
    }
  }
  function place(n) {
    const el = cards.get(n.id)
    el.style.left = n.x + 'px'
    el.style.top = n.y + 'px'
  }
  function render(recenter) {
    ports.clear()
    cards.clear()
    link = null
    drag = null
    $('nodes').replaceChildren()
    for (const [i, n] of items().entries()) {
      const description = spec[n.type]
      const card = element(
        $('nodes'),
        'div',
        'node' + (n.type === 'surface' ? ' final' : '') + (active(n.id) ? '' : ' dim'),
      )
      cards.set(n.id, card)
      place(n)
      card.dataset.id = n.id
      const head = element(card, 'button', 'head')
      element(head, 'span', '', ui[n.type])
      element(head, 'small', '', String(i + 1).padStart(2, '0'))
      head.onclick = e => {
        if (!e.detail) {
          cancel()
          choose(n.id, true)
        }
      }
      head.onkeydown = e => {
        if (!e.key.startsWith('Arrow')) return
        e.preventDefault()
        cancel()
        choose(n.id)
        const delta = e.shiftKey ? 24 : 4
        begin()
        n.x = clamp(
          n.x + (e.key === 'ArrowLeft' ? -delta : e.key === 'ArrowRight' ? delta : 0),
          -10000,
          10000,
        )
        n.y = clamp(
          n.y + (e.key === 'ArrowUp' ? -delta : e.key === 'ArrowDown' ? delta : 0),
          -10000,
          10000,
        )
        place(n)
        lines()
        center(n)
        finish()
      }
      const label = ui[n.type] + ' ' + (i + 1)
      if (n.type !== 'surface') socket(n, card, '', description.output, 'Выход · ' + label)
      for (const [port, kind] of Object.entries(description.inputs)) {
        const row = element(card, 'div', 'port', ui[port])
        if (n.inputs[port])
          element(
            row,
            'small',
            '',
            String(items().findIndex(t => t.id === n.inputs[port]) + 1).padStart(2, '0'),
          )
        socket(n, row, port, kind, ui[port] + ' · ' + label)
      }
      if (!Object.keys(description.inputs).length) {
        element(card, 'div', 'sample')
        sample(n)
      }
    }
    cancel()
    if (recenter) fit()
  }
  function highlight(reveal) {
    for (const [id, el] of cards) el.classList.toggle('selected', id === get().id)
    if (reveal) center(model(get().id))
  }
  $('viewMap').onclick = () => {
    const shown = $('right').classList.toggle('expanded')
    $('viewMap').setAttribute('aria-expanded', String(shown))
    if (shown)
      requestAnimationFrame(() => {
        fit()
        center(model(get().id))
      })
  }
  const observer = new ResizeObserver(() => {
    fit()
    if (cards.size) cancel()
  })
  observer.observe(board)
  $('fit').onclick = fit
  $('minus').onclick = () => scale(0.8)
  $('plus').onclick = () => scale(1.25)
  board.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      const r = board.getBoundingClientRect()
      scale(Math.exp(-clamp(e.deltaY, -200, 200) * 0.0025), e.clientX - r.left, e.clientY - r.top)
    },
    { passive: false },
  )
  board.onpointerdown = e => {
    if (drag || e.button !== 0) return
    const b = e.target.closest('.socket')
    const n = model(e.target.closest('.node')?.dataset.id)
    board.setPointerCapture(e.pointerId)
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      a: n?.x ?? dx,
      b: n?.y ?? dy,
      node: n,
      wire: b,
    }
    if (b) {
      drag.before = link
      if (!link) tap(b)
    } else {
      cancel()
      if (n) {
        choose(n.id)
        begin()
      }
    }
  }
  board.onpointermove = e => {
    if (e.pointerId !== drag?.id) return
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y
    if (!drag.moved && Math.hypot(x, y) < 3) return
    drag.moved = true
    if (drag.wire) {
      if (link !== drag.wire) {
        cancel()
        tap(drag.wire)
      }
      const r = board.getBoundingClientRect()
      lines([(e.clientX - r.left - dx) / zoom, (e.clientY - r.top - dy) / zoom])
    } else if (drag.node) {
      const n = drag.node
      n.x = clamp(Math.round(drag.a + x / zoom), -10000, 10000)
      n.y = clamp(Math.round(drag.b + y / zoom), -10000, 10000)
      place(n)
      lines()
    } else {
      dx = drag.a + x
      dy = drag.b + y
      update()
    }
  }
  board.onpointerup = e => {
    if (e.pointerId !== drag?.id) return
    const stopped = drag
    drag = null
    if (stopped.wire) {
      if (stopped.moved) {
        const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.socket')
        if (b) tap(b)
        else cancel()
      } else if (stopped.before) tap(stopped.wire)
    } else if (stopped.node) finish()
  }
  board.onlostpointercapture = e => {
    if (e.pointerId !== drag?.id) return
    if (drag.node) finish()
    drag = null
    cancel()
  }
  return { render, cancel, fit, highlight, free, sample }
}
