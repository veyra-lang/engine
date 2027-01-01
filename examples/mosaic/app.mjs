import { setup } from 'mosaic-renderer'
import { applyMoves, createGuide, levels } from './search.mjs'
const el = id => document.getElementById(id)
const root = document.documentElement,
  play = el('play'),
  canvas = el('canvas'),
  cells = el('cells')
const arrows = []
const icons = ['ромб', 'звезда', 'круг', 'плюс']
const title = ['вправо', 'влево', 'вниз', 'вверх']
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const table = new Uint8Array(16)
const batches = [0xff0000, 0x00ff00, 0x0000ff, 0xffffff].map(rgb => ({
  rgb,
  matrices: new Float32Array(1024 * 16),
}))
const rules = new WebAssembly.Instance(
  new WebAssembly.Module(Uint8Array.from(atob(__RULES__), c => c.charCodeAt(0))),
  { math: Math },
).exports
const guide = createGuide(rules)
const goal = rules.target()
let board = goal,
  stage = 0,
  history = [],
  minimum = 0,
  line = 0,
  stepFrame = 0,
  gesture = null
const sprites = []
const group = cmd => cmd >>> 2
const vertical = cmd => cmd >= 8
const delta = cmd => (cmd & 4 ? -1 : 1)
const slot = (i, cmd) => (vertical(cmd) ? i & 3 : i >>> 2)
const strip = cmd =>
  (vertical(cmd) ? 'Столбец ' : 'Строка ') + ((cmd & 3) + 1) + ' ' + title[group(cmd)]
const select = (s, i) => (s >>> (i * 2)) & 3
const description = s =>
  Array.from(
    { length: 4 },
    (_, y) =>
      'Строка ' +
      (y + 1) +
      '. ' +
      Array.from({ length: 4 }, (_, x) => icons[select(s, 4 * y + x)]).join(', '),
  ).join('. ')
const show = (node, code) => {
  node.className = 't' + code
  node.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#s' + code + '"/></svg>'
}
for (let i = 0; i < 16; i++) {
  const node = document.createElement('div')
  el('pieces').appendChild(node)
  sprites.push(node)
  const sample = el('goal').appendChild(document.createElement('div'))
  show(sample, select(goal, i))
}
el('goal').setAttribute('aria-label', 'Образец. ' + description(goal))
for (let cmd = 0; cmd < 16; cmd++) {
  const b = document.createElement('button')
  const k = (cmd & 3) + 2
  b.type = 'button'
  b.dataset.move = cmd
  b.style.gridColumn = String(vertical(cmd) ? k : cmd < 4 ? 1 : 6)
  b.style.gridRow = String(vertical(cmd) ? (cmd < 12 ? 1 : 6) : k)
  b.innerHTML =
    '<svg viewBox="0 0 32 32" aria-hidden="true" style="transform:rotate(' +
    [0, 180, 90, 270][group(cmd)] +
    'deg)"><use href="#arrow"/></svg>'
  b.setAttribute('aria-label', strip(cmd))
  b.title = strip(cmd)
  b.addEventListener('click', () => move(cmd))
  b.addEventListener('focus', () => {
    line = cmd & 3
  })
  play.appendChild(b)
  arrows.push(b)
}
let draw
const uploads = []
const counters = new Uint16Array(4)
function geometry(cmd = -1, offset = 0) {
  counters.fill(0)
  for (let i = 0; i < 16; i++) {
    const id = select(board, i)
    const step = cmd >= 0 && slot(i, cmd) === (cmd & 3) ? delta(cmd) * offset : 0
    const l = (i & 3) * 16 + (vertical(cmd) ? 0 : step)
    const t = (i >>> 2) * 16 + (vertical(cmd) ? step : 0)
    const a = batches[id].matrices
    let j = counters[id]
    for (let y = 0; y < 16; y++) {
      const py = 31.5 - (((t + y + 64.5) % 64) - 0.5)
      for (let x = 0; x < 16; x++, j += 16) {
        a[j] = a[j + 5] = a[j + 10] = 0.75
        a[j + 12] = ((l + x + 64.5) % 64) - 32
        a[j + 13] = py
        a[j + 15] = 1
      }
    }
    counters[id] = j
  }
  if (draw) {
    for (const upload of uploads) upload()
    draw()
  }
}
const status = message => {
  el('status').textContent = message
}
function clearHint() {
  for (const b of arrows) b.classList.remove('show')
}
function render(finish = true) {
  clearHint()
  root.dataset.state = String(board >>> 0)
  root.dataset.stage = String(stage + 1)
  root.dataset.moves = String(history.length)
  const win = board === goal
  root.dataset.won = String(win)
  cells.classList.toggle('won', win)
  cells.setAttribute('aria-label', description(board))
  for (let i = 0; i < 16; i++) {
    const code = select(board, i)
    if (table[i] !== code || !sprites[i].className) show(sprites[i], code)
    table[i] = code
    sprites[i].style.transform = ''
  }
  for (const button of arrows) button.disabled = win
  el('moves').textContent = history.length
  el('next').hidden = !win
  el('hint').hidden = win
  el('undo').disabled = !history.length
  el('next').textContent = stage + 1 === levels.length ? 'Играть снова' : 'Дальше →'
  if (win) {
    status(
      (history.length === minimum ? 'Кратчайшее решение! ' : 'Узор собран! ') +
        (stage + 1 === levels.length ? 'Пройдены все семь уровней.' : ''),
    )
    el('next').focus({ preventScroll: true })
  } else status('')
  if (finish) geometry()
  root.dataset.idle = '1'
}
function loadLevel(k, ready = true) {
  history = []
  stage = k
  board = applyMoves(rules, levels[k])
  minimum = k + 2
  line = 0
  el('course').textContent = 'УРОВЕНЬ 0' + (k + 1) + ' / 0' + levels.length
  el('rail').innerHTML = levels
    .map((_, i) => '<i class="' + (i <= k ? 'on' : '') + '"></i>')
    .join('')
  el('optimal').textContent = 'Минимум ' + minimum + ' ' + (minimum < 5 ? 'хода' : 'ходов')
  render(ready)
}
let finishMotion
function settle() {
  if (finishMotion) finishMotion()
}
function move(cmd, undo = false) {
  if (!root.dataset.ready) return
  settle()
  if (board === goal && !undo) return
  const next = rules.slide(board, cmd)
  if (next === board) {
    status('Эта линия уже одноцветная.')
    return
  }
  clearHint()
  root.dataset.idle = '0'
  const finish = () => {
    if (undo) history.pop()
    else history.push(cmd)
    board = next
    render()
  }
  if (reduced.matches || !draw) {
    finish()
    return
  }
  const verticalMove = vertical(cmd)
  const sign = delta(cmd)
  const moving = []
  for (let i = 0; i < 16; i++) {
    if (slot(i, cmd) !== (cmd & 3)) continue
    if ((verticalMove ? i >>> 2 : i & 3) === (sign > 0 ? 3 : 0)) {
      const clone = sprites[i].cloneNode(true)
      clone.style.gridRow = String((i >>> 2) + 1)
      clone.style.gridColumn = String((i & 3) + 1)
      clone.style.position = 'absolute'
      clone.style.inset = 0
      el('pieces').appendChild(clone)
      moving.push([clone, -4 * sign])
    }
    moving.push([sprites[i], 0])
  }
  const start = performance.now()
  finishMotion = () => {
    cancelAnimationFrame(stepFrame)
    finishMotion = null
    for (const [node, extra] of moving) if (extra) node.remove()
    finish()
  }
  function paint(now) {
    const percent = Math.max(0, (now - start) / 190)
    if (percent >= 1) {
      finishMotion()
      return
    }
    const distance = percent * percent * (3 - 2 * percent)
    for (const [node, extra] of moving)
      node.style.transform =
        (verticalMove ? 'translateY(' : 'translateX(') + (sign * distance + extra) * 100 + '%)'
    geometry(cmd, distance * 16)
    stepFrame = requestAnimationFrame(paint)
  }
  stepFrame = requestAnimationFrame(paint)
}
function undo() {
  settle()
  if (history.length) move(history.at(-1) ^ 4, true)
}
el('hint').onclick = () => {
  settle()
  if (board === goal) return
  clearHint()
  const plan = guide(board)
  if (!plan) {
    status('Отмените последний ход, чтобы вернуться ближе к образцу.')
    return
  }
  arrows[plan[0]].classList.add('show')
  status(strip(plan[0]) + '. До решения осталось ходов — ' + plan.length + '.')
}
el('undo').onclick = undo
el('again').onclick = () => {
  settle()
  loadLevel(stage)
}
el('next').onclick = () => {
  settle()
  loadLevel((stage + 1) % levels.length)
  arrows[0].focus({ preventScroll: true })
}
el('help').onclick = () => el('manual').showModal()
el('close').onclick = () => el('manual').close()
document.addEventListener('keydown', event => {
  if (el('manual').open || event.altKey || event.metaKey || event.ctrlKey || event.repeat) return
  if (event.code === 'KeyZ') {
    undo()
    return
  }
  if (board === goal) return
  const index = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].indexOf(event.key)
  if (index !== -1) {
    event.preventDefault()
    move(4 * index + line)
  }
  if (/^[1-4]$/.test(event.key)) {
    line = +event.key - 1
    status('Выбрана линия ' + (line + 1) + '. Нажмите стрелку.')
  }
})
cells.onpointerdown = e => {
  if (gesture || e.button !== 0) return
  const box = cells.getBoundingClientRect()
  gesture = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    col: Math.min(3, Math.max(0, Math.floor(((e.clientX - box.left) * 4) / box.width))),
    row: Math.min(3, Math.max(0, Math.floor(((e.clientY - box.top) * 4) / box.height))),
  }
  cells.setPointerCapture(e.pointerId)
}
cells.onpointerup = e => {
  if (gesture?.id !== e.pointerId) return
  const { x, y, col, row } = gesture
  gesture = null
  const u = e.clientX - x,
    v = e.clientY - y
  if (Math.max(Math.abs(u), Math.abs(v)) < 14) return
  move(Math.abs(u) >= Math.abs(v) ? row + (u > 0 ? 0 : 4) : col + (v > 0 ? 8 : 12))
}
cells.onpointercancel = cells.onlostpointercapture = e => {
  if (gesture?.id === e.pointerId) gesture = null
}
function flat() {
  draw = null
  cells.classList.add('flat')
  canvas.hidden = true
  el('platform').textContent = 'Режим без 3D'
  root.dataset.renderer = 'flat'
}
async function start() {
  loadLevel(0, false)
  geometry()
  const then = performance.now()
  try {
    draw = await setup(canvas, batches, true, uploads)
    draw()
    const gl = canvas.getContext('webgl2')
    if (!gl || gl.isContextLost()) throw Error('WebGL 2 unavailable')
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    if (gl.getError()) throw Error('WebGL readback failed')
    canvas.addEventListener('webglcontextlost', () => {
      flat()
      settle()
    })
    root.dataset.renderer = 'webgl2'
    el('platform').textContent = __BACKEND__ + ' · WebGL 2'
  } catch (e) {
    console.warn('Using the accessible board', String(e))
    flat()
  }
  const mark = performance.now()
  root.dataset.graphics = String(mark - then)
  root.dataset.ready = String(mark || 0.001)
}
start().catch(error => {
  status('Игра не открылась. Обновите страницу.')
  console.error(error)
})
