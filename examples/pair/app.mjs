import { applyScenePatch } from '@veyra-lang/engine/coedit'
import { readProject, prefabLimits } from '@veyra-lang/engine/prefabs'
import { ordered } from '@veyra-lang/engine/scene'
import { Stage } from '@veyra-lang/engine/runtime'
import { StageView } from '@veyra-lang/engine/view'
import { connectDesk, mode } from './transport.mjs'
import { gestures } from './drag.mjs'

const $ = id => document.getElementById(id)
const labels = {
  name: 'Название',
  color: 'Цвет',
  x: 'X',
  y: 'Y',
  z: 'Z',
  width: 'Ширина',
  height: 'Высота',
  depth: 'Глубина',
}
const kinds = {
  group: 'Группа',
  player: 'Игрок',
  floor: 'Площадка',
  light: 'Огонь',
  portal: 'Портал',
  hazard: 'Ловушка',
  pad: 'Трамплин',
  flag: 'Флаг',
  switch: 'Кнопка',
  door: 'Ворота',
  tree: 'Дерево',
  grass: 'Трава',
  wall: 'Стена',
  decor: 'Декор',
}
const palette = {
  '#dc7556': 'Терракота',
  '#e2b354': 'Охра',
  '#85aa62': 'Листва',
  '#469c8c': 'Нефрит',
  '#6190c6': 'Василёк',
  '#a375aa': 'Сирень',
}
const hint = $('hint').textContent
const view = new StageView($('stage'), {
  label: 'Совместный просмотр',
  quality: 2,
  onLost: () => draw(),
})
let session,
  snapshot,
  id,
  author,
  people,
  history,
  alive = false,
  pending = false,
  base = 0
let objects = [],
  buttons = new Map(),
  timer,
  preview,
  grid = false,
  lastSave = 0
const draft = new Map(),
  clashes = new Set()
function notice(message = '') {
  clearTimeout(timer)
  $('notice').textContent = message
  if (message && alive)
    timer = setTimeout(() => {
      $('notice').textContent = ''
    }, 4000)
}
const selected = () => objects.find(n => n.id === id)
function draw() {
  if (view.game)
    view.render({ editing: true, grid, selection: objects.findIndex(n => n.id === id) })
}
function rebuild() {
  clearTimeout(preview)
  if (!snapshot) return
  const { level } = snapshot.project
  const changed = Object.fromEntries(draft)
  const plan = draft.size
    ? { ...level, nodes: level.nodes.map(n => (n.id === id ? { ...n, ...changed } : n)) }
    : level
  let game
  try {
    game = new Stage(plan)
  } catch {
    if (!draft.size) throw Error('Invalid level.')
    return
  }
  const old = view.game
  view.setup(game)
  old?.dispose()
  draw()
  document.body.dataset.ready = 'true'
}
function tree() {
  const depth = new Map(),
    list = document.createDocumentFragment(),
    menu = document.createDocumentFragment()
  buttons.clear()
  for (const n of objects) {
    const d = (depth.get(n.parent) ?? -1) + 1
    depth.set(n.id, d)
    const b = document.createElement('button')
    b.style.setProperty('--depth', d)
    b.dataset.id = n.id
    if (n.kind === 'group') b.className = 'group'
    const icon = document.createElement('i'),
      caption = document.createElement('span')
    icon.style.background = n.color
    caption.textContent = n.name
    b.append(icon, caption)
    b.title = n.name
    b.onclick = () => select(n.id)
    buttons.set(n.id, b)
    list.append(b)
    menu.append(new Option('· '.repeat(Math.min(4, d)) + n.name, n.id))
  }
  const top = $('library').scrollTop
  $('tree').replaceChildren(list)
  $('chooser').replaceChildren(menu)
  $('library').scrollTop = top
  $('count').textContent = objects.length
}
function fill() {
  const n = selected()
  $('chooser').value = id
  $('kind').textContent = kinds[n.kind]
  for (const [key, b] of buttons) b.setAttribute('aria-pressed', String(key === id))
  for (const field of Object.keys(labels)) {
    const input = $(field)
    input.disabled = n.kind === 'player' && ['width', 'height', 'depth'].includes(field)
    if (!draft.has(field) && input.value !== String(n[field])) input.value = n[field]
  }
}
const editable = () => alive && !pending
function state() {
  const active = editable(),
    dirty = draft.size > 0
  $('fields').disabled = !active
  $('invite').hidden = mode === 'guest'
  $('invite').disabled = !alive || (mode === 'host' && people > 1)
  $('load').hidden = mode !== 'host'
  $('load').disabled = !active || dirty || people > 1
  $('chooser').disabled = dirty || pending
  $('save').disabled = !snapshot || pending || (alive && dirty)
  $('cancel').disabled = !dirty || pending
  $('apply').disabled = !active || !dirty || clashes.size > 0
  for (const key of ['undo', 'redo'])
    $(key).disabled = !active || dirty || history?.[key] !== 'ready'
  $('protection').textContent =
    history?.undo === 'blocked'
      ? 'Отмена изменила бы чужую правку.'
      : history?.redo === 'blocked'
        ? 'Повтор изменил бы чужую правку.'
        : ''
  for (const [key, button] of buttons) button.disabled = (dirty || pending) && key !== id
  if (!snapshot) return
  document.body.dataset.people = people
  document.body.dataset.revision = snapshot.revision
  document.body.dataset.author = author
  $('badge').textContent = author
  $('who').textContent = !alive
    ? 'Нет связи'
    : people === 1
      ? 'Только вы'
      : people === 2
        ? 'Вдвоём'
        : 'В работе · ' + people
  $('version').textContent =
    'Версия ' +
    snapshot.revision +
    (pending ? ' · отправка' : dirty ? ' · мой черновик' : ' · ' + view.path)
  $('hint').textContent = !alive
    ? 'Можете сохранить последнюю общую версию. Черновик в файл не попадёт.'
    : dirty
      ? 'Изменения пока видны только вам. Примените или сбросьте их перед выбором другого объекта.'
      : hint
  for (const key of Object.keys(labels)) {
    $(key).toggleAttribute('data-edited', draft.has(key))
    $(key).toggleAttribute('data-clash', clashes.has(key))
  }
  for (const b of $('palette').children)
    b.setAttribute('aria-pressed', String(b.dataset.color === $('color').value))
  $('conflict').hidden = !clashes.size
  $('overwrite').disabled = !active
  $('accept').disabled = !active
  const rows = []
  for (const key of clashes)
    rows.push(labels[key] + ' · общее ' + selected()[key] + ' · моё ' + draft.get(key))
  $('diff').textContent = rows.join('\n')
}
function select(next) {
  if (id === next) return true
  if (pending || draft.size) {
    notice('Сначала примените или сбросьте черновик.')
    $('chooser').value = id
    return false
  }
  id = next
  fill()
  state()
  draw()
  return true
}
function change(key, value) {
  if (!editable()) return
  const input = $(key)
  if (value !== undefined) input.value = value
  value = input.type === 'number' ? input.valueAsNumber : input.value
  if (!draft.size) base = snapshot.revision
  if (value === selected()[key]) {
    draft.delete(key)
    clashes.delete(key)
  } else draft.set(key, value)
  state()
  clearTimeout(preview)
  preview = setTimeout(rebuild, 90)
}
for (const key of Object.keys(labels)) $(key).oninput = () => change(key)
for (const [color, description] of Object.entries(palette)) {
  const b = document.createElement('button')
  b.type = 'button'
  b.title = description
  b.style.background = color
  b.dataset.color = color
  b.setAttribute('aria-label', description)
  b.onclick = () => change('color', color)
  $('palette').append(b)
}
function log(label, message, remote = false) {
  const li = document.createElement('li'),
    tag = document.createElement('b'),
    body = document.createElement('span')
  tag.textContent = label
  body.textContent = message
  li.title = message
  li.toggleAttribute('data-remote', remote)
  li.append(tag, body)
  const list = $('log')
  list.prepend(li)
  while (list.childElementCount > 24) list.lastChild.remove()
  list.scrollTop = 0
}
function ack() {
  draft.clear()
  clashes.clear()
  pending = false
}
function receive(message) {
  const { type, patch } = message
  if (message.history) history = message.history
  if (message.size !== undefined) people = message.size
  if (type === 'ready') {
    const fresh = !snapshot || author !== message.id || mode === 'host'
    snapshot = message.snapshot
    author = message.id
    alive = true
    pending = false
    objects = ordered(snapshot.project.level)
    if (fresh) {
      ack()
      lastSave = snapshot.revision
      id = (
        objects.find(n => n.id === 'apricot') ??
        objects.find(n => n.kind === 'tree') ??
        objects[0]
      ).id
      $('log').replaceChildren()
      log('№' + snapshot.revision, 'Открыта общая версия')
    } else {
      for (const key of draft.keys()) clashes.add(key)
      notice('Получена новая копия. Сверьте черновик с общей версией.')
    }
    $('title').textContent = snapshot.project.level.name
    tree()
    fill()
    rebuild()
    if (fresh) {
      view.home()
      draw()
    }
  } else if (type === 'presence') {
    log('•', people > 1 ? 'Участников в комнате — ' + people : 'Вы остались в комнате одни')
  } else if (type === 'patch') {
    if (snapshot.revision !== patch.revision - 1) {
      session.send({ type: 'sync' })
      return
    }
    snapshot = applyScenePatch(snapshot, patch)
    objects = ordered(snapshot.project.level)
    if (patch.author === author) ack()
    else {
      for (const row of patch.edits) {
        if (row.id !== id || !draft.has(row.field)) continue
        if (draft.get(row.field) === row.value) {
          draft.delete(row.field)
          clashes.delete(row.field)
        } else clashes.add(row.field)
      }
      if (!clashes.size) base = snapshot.revision
    }
    const who = patch.author === author ? 'Вы' : 'Участник ' + patch.author
    const action =
      patch.type === 'undo'
        ? 'отмена'
        : patch.type === 'redo'
          ? 'повтор'
          : objects.find(o => o.id === patch.edits[0].id).name
    log(
      '№' + patch.revision,
      who + ' · ' + action + ' · ' + patch.edits.map(r => labels[r.field]).join(', '),
      patch.author !== author,
    )
    tree()
    fill()
    rebuild()
  } else if (type === 'conflict') {
    pending = false
    if (message.action === 'edit') {
      for (const row of message.conflicts) if (draft.has(row.field)) clashes.add(row.field)
      notice('Есть совпадающие правки. Выберите нужное значение.')
    } else notice('Это действие изменило бы чужую правку.')
  } else if (type === 'same') {
    ack()
    fill()
    rebuild()
    notice('Эти значения уже в общей версии.')
  } else if (type === 'invalid') {
    pending = false
    notice('Проверьте название и допустимые значения свойств.')
  }
  state()
}
function send(type, overwrite = false) {
  if (!editable()) return
  let command = { type }
  if (type === 'edit') {
    if (!draft.size || (clashes.size && !overwrite) || !$('form').reportValidity()) return
    if (draft.has('name') && !draft.get('name').trim()) {
      notice('Введите название.')
      return
    }
    command = {
      type,
      base: overwrite ? snapshot.revision : base,
      edits: [...draft].map(([field, value]) => ({ id, field, value })),
    }
  } else if ($(type).disabled) return
  pending = true
  state()
  session.send(command)
}
$('form').onsubmit = e => {
  e.preventDefault()
  send('edit')
}
$('overwrite').onclick = () => send('edit', true)
$('accept').onclick = () => {
  for (const key of clashes) draft.delete(key)
  clashes.clear()
  base = snapshot.revision
  fill()
  state()
  rebuild()
}
$('cancel').onclick = () => {
  ack()
  fill()
  state()
  rebuild()
}
$('chooser').onchange = () => select($('chooser').value)
$('undo').onclick = () => send('undo')
$('redo').onclick = () => send('redo')
$('home').onclick = () => {
  if (view.game) {
    view.home()
    draw()
  }
}
$('in').onclick = () => {
  if (view.game) {
    view.zoom *= 1.2
    draw()
  }
}
$('out').onclick = () => {
  if (view.game) {
    view.zoom /= 1.2
    draw()
  }
}
$('grid').onclick = () => {
  grid = !grid
  $('grid').setAttribute('aria-pressed', String(grid))
  draw()
}
window.addEventListener('keydown', e => {
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === 'z' &&
    !e.target.matches('input,select')
  ) {
    e.preventDefault()
    send(e.shiftKey ? 'redo' : 'undo')
  }
})
new ResizeObserver(draw).observe($('stage'))
gestures(view, { current: () => id, select, draft: change, draw, rebuild, editable })
$('invite').onclick = () => session.invite()
$('load').onclick = () => $('file').click()
$('file').onchange = async () => {
  const file = $('file').files[0]
  $('file').value = ''
  if (!file) return
  try {
    if (file.size > prefabLimits.projectBytes) throw RangeError()
    const project = readProject(await file.text())
    const test = new Stage(project.level)
    test.dispose()
    if ($('load').disabled) return
    if (
      lastSave !== snapshot.revision &&
      !confirm('Открыть другой проект и оставить текущую версию без сохранения?')
    )
      return
    session.load(project)
    notice('Проект открыт.')
  } catch {
    notice('Выберите сцену или проект Studio в JSON до 8 МиБ с рабочим сценарием.')
  }
}
$('save').onclick = () => {
  const project = snapshot.project
  const linked = project.templates.length > 0
  const blob = new Blob([JSON.stringify(linked ? project : project.level)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.download = linked ? 'studio-project.json' : 'scene.json'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  lastSave = snapshot.revision
}
if (mode === 'server')
  $('guide').textContent =
    'Откройте этот адрес в другом браузере на том же устройстве. Локальный сервер хранит общую сцену в памяти. В комнате могут работать до восьми человек.'
if (mode === 'guest')
  $('guide').textContent = 'Это второе окно. Оставьте первое открытым до сохранения проекта.'
function lost() {
  alive = pending = false
  state()
  $('who').textContent = 'Нет связи'
  notice(
    snapshot
      ? 'Связь прервалась. Последнюю общую версию можно сохранить.'
      : 'Откройте второе окно из действующего редактора.',
  )
}
state()
session = connectDesk({ receive, lost, warning: notice })
