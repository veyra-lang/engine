import { icon, findIcons, menuIcons, mountMenu, menuRoute } from '@veyra-lang/engine/ui'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { harbour } from '../dispatch/harbour.mjs'
import { baseMenu, actions, types, effects } from './default.mjs'
import { dispatchMenu } from './validate.mjs'

const $ = id => document.getElementById(id)
const doc = document,
  main = doc.querySelector('main')
const labels = {
  title: 'pencil-fill',
  text: 'list',
  badge: 'star-fill',
  button: 'play-fill',
  switch: 'sliders',
  range: 'speedometer',
  divider: 'arrow-right',
}
for (const btn of doc.querySelectorAll('[data-icon]')) btn.prepend(icon(btn.dataset.icon))
const clone = data => JSON.parse(JSON.stringify(data))
let data = dispatchMenu(baseMenu),
  page = 'home',
  selected = 'play',
  ui,
  testing = false,
  debounce,
  draft
const past = [],
  future = []
const current = () => data.pages.find(p => p.id === page)
const item = () => current().items.find(e => e.id === selected)
function element(parent, tag, cls, text) {
  const el = doc.createElement(tag)
  if (cls) el.className = cls
  if (text != null) el.textContent = text
  parent.append(el)
  return el
}
function button(parent, cls, name, picture, run) {
  const b = element(parent, 'button', cls)
  if (picture) b.append(icon(picture))
  if (name) element(b, 'span', '', name)
  b.onclick = run
  return b
}
function options(select, entries) {
  for (const [key, label] of Object.entries(entries))
    element(select, 'option', '', label).value = key
}
options($('add'), types)
function notice(message, bad = false) {
  clearTimeout(debounce)
  $('notice').className = bad ? 'error' : ''
  $('notice').textContent = message
  $('notice').hidden = false
  debounce = setTimeout(() => ($('notice').hidden = true), 3600)
}
function tab(value) {
  main.dataset.tab = value
  for (const b of doc.querySelectorAll('button[data-tab]'))
    b.setAttribute('aria-pressed', String(value === b.dataset.tab))
  $('props').hidden = value === 'style'
  $('style').hidden = value !== 'style'
}
for (const b of doc.querySelectorAll('button[data-tab]'))
  b.onclick = () => {
    leave()
    tab(b.dataset.tab)
  }
function controls() {
  $('undo').disabled = !past.length
  $('redo').disabled = !future.length
  $('new').disabled = data.pages.length >= 8
  $('add').disabled = current().items.length >= 24
  const i = current().items.indexOf(item())
  $('up').disabled = i <= 0
  $('down').disabled = i < 0 || i === current().items.length - 1
  $('remove').disabled = i < 0
  $('total').textContent = current().items.length + ' / 24'
}
function snapshot() {
  return { data: clone(data), page, selected }
}
function record(value) {
  if (!value || JSON.stringify(value.data) === JSON.stringify(data)) return
  past.push(value)
  future.length = 0
  if (past.length > 64) past.shift()
  controls()
}
function finish() {
  record(draft)
  draft = null
}
function undo(from, to) {
  finish()
  if (!from.length) return
  to.push(snapshot())
  ;({ data, page, selected } = from.pop())
  refresh()
}
$('undo').onclick = () => undo(past, future)
$('redo').onclick = () => undo(future, past)
function change(edit) {
  finish()
  const old = snapshot()
  try {
    edit()
    data = dispatchMenu(data, { draft: true })
    record(old)
  } catch (e) {
    ;({ data, page, selected } = old)
    notice(
      e instanceof RangeError && /[А-Яа-я]/.test(e.message)
        ? e.message
        : 'Изменение не применено. Проверьте значение.',
      true,
    )
  }
  refresh()
}
function check() {
  const ok = menuRoute(data, ['play', 'demo'])
  $('status').className = ok ? '' : 'error'
  $('status').textContent = !ok
    ? 'Добавьте доступную с главной страницы кнопку запуска.'
    : testing
      ? 'Проверка переходов. Посмотрите, что делает каждая кнопка.'
      : 'Выберите элемент прямо на экране игры.'
  $('build').disabled = !ok
}
function leave() {
  if (!testing) return
  testing = false
  draw()
  check()
}
function draw() {
  ui?.dispose()
  const click = ({ action, value }) => {
    const effect = actions[action] ?? effects.switch[action] ?? effects.range[action]
    $('status').textContent =
      effect +
      (value == null
        ? ''
        : typeof value === 'number'
          ? ' · ' + value + '%'
          : value
            ? ' · Вкл.'
            : ' · Выкл.')
  }
  ui = mountMenu($('layout'), data, {
    page: testing ? undefined : page,
    selected,
    dividerLabel: 'Разделитель',
    backLabel: 'Назад',
    autoFocus: testing,
    onSelect: testing ? undefined : select,
    onCancel: leave,
    onAction: click,
  })
  $('test').replaceChildren(
    icon(testing ? 'stop-fill' : 'play-fill'),
    doc.createTextNode(testing ? 'К правке' : 'Проверить'),
  )
  $('test').setAttribute('aria-pressed', String(testing))
}
$('test').onclick = () => {
  testing = !testing
  draw()
  check()
}
function select(id) {
  finish()
  leave()
  selected = id
  ui.select(id)
  for (const el of $('layers').children)
    el.setAttribute('aria-pressed', String(el.dataset.id === id))
  inspector()
  controls()
  tab('props')
}
function showPage(id) {
  finish()
  page = id
  selected = current().items[0]?.id
  refresh()
}
function layers() {
  const pages = $('pages')
  pages.replaceChildren()
  for (const [i, p] of data.pages.entries()) {
    const row = element(pages, 'div', 'page')
    const selectPage = button(row, 'label', p.name, i ? 'grid-fill' : 'house-door-fill', () =>
      showPage(p.id),
    )
    selectPage.setAttribute('aria-pressed', String(page === p.id))
    const edit = button(row, 'small', '', 'pencil-fill', () => {
      showPage(p.id)
      tab('style')
      $('page-name').focus()
    })
    edit.title = 'Свойства экрана «' + p.name + '»'
    edit.setAttribute('aria-label', edit.title)
  }
  const list = $('layers')
  list.replaceChildren()
  for (const [i, n] of current().items.entries()) {
    const row = button(list, 'layer', n.text ?? types[n.type], n.icon ?? labels[n.type], () =>
      select(n.id),
    )
    row.dataset.id = n.id
    row.setAttribute('aria-pressed', String(n.id === selected))
    row.draggable = true
    row.ondragstart = e => {
      e.dataTransfer.setData('text/plain', n.id)
      e.dataTransfer.effectAllowed = 'move'
    }
    row.ondragover = e => {
      if (e.dataTransfer.types.includes('text/plain')) e.preventDefault()
    }
    row.ondrop = e => {
      e.preventDefault()
      const id = e.dataTransfer.getData('text/plain')
      if (current().items.some(x => x.id === id)) {
        selected = id
        move(i)
      }
    }
  }
}
function move(i) {
  const items = current().items
  if (i < 0 || i >= items.length || !item()) return
  change(() => items.splice(i, 0, items.splice(items.indexOf(item()), 1)[0]))
}
$('up').onclick = () => move(current().items.indexOf(item()) - 1)
$('down').onclick = () => move(current().items.indexOf(item()) + 1)
$('remove').onclick = () =>
  change(() => {
    const items = current().items,
      i = items.indexOf(item())
    items.splice(i, 1)
    selected = items[Math.min(i, items.length - 1)]?.id
  })
function unique(list, prefix) {
  let i = 1
  while (list.some(n => n.id === prefix + i)) i++
  return prefix + i
}
$('new').onclick = () =>
  change(() => {
    const id = unique(data.pages, 'screen'),
      items = data.pages.flatMap(p => p.items)
    page = id
    selected = unique(items, 'title')
    data.pages.push({
      name: 'Экран ' + (data.pages.length + 1),
      id,
      items: [
        { type: 'title', id: selected, text: 'Новый экран' },
        {
          type: 'button',
          id: unique(items, 'return'),
          action: 'back',
          text: 'Назад',
          icon: 'arrow-left',
        },
      ],
    })
    tab('style')
  })
function deletePage() {
  if (data.pages[0].id === page) return
  if (data.pages.some(p => p.id !== page && p.items.some(n => n.action === 'page:' + page))) {
    notice('Сначала измените переходы, ведущие на этот экран.', true)
    return
  }
  change(() => {
    data.pages = data.pages.filter(p => p.id !== page)
    page = data.pages[0].id
    selected = current().items[0]?.id
  })
}
function add(type) {
  const all = data.pages.flatMap(p => p.items)
  const n = { type, id: unique(all, 'element') }
  if (type !== 'divider') n.text = types[type]
  if (type === 'button') n.action = 'play'
  if (effects[type]) {
    const free = Object.keys(effects[type]).find(k => !all.some(t => t.action === k))
    if (!free) {
      notice('Все настройки этого типа уже добавлены. Выберите их в составе экрана.', true)
      return
    }
    n.action = free
    n.text = effects[type][free]
    if (type === 'range') {
      n.value = 100
      n.min = 25
    } else n.value = true
  }
  change(() => {
    current().items.push(n)
    selected = n.id
    tab('props')
  })
  ui.focus(selected)
}
$('add').onchange = e => {
  if (e.target.value) add(e.target.value)
  e.target.value = ''
}
function bind(parent, text, ref, k, kind, params) {
  const group = element(parent, 'label', 'field')
  const label = element(group, 'span', '', text)
  const input = element(
    group,
    kind === 'area' ? 'textarea' : kind === 'select' ? 'select' : 'input',
  )
  input.setAttribute('aria-label', text)
  if (kind === 'select') options(input, params)
  else if (kind !== 'area') input.type = kind
  if (kind === 'range') {
    input.min = params[0]
    input.max = params[1]
    input.step = 1
  } else if (kind === 'text' || kind === 'area') input.maxLength = params
  const output = kind === 'range' ? element(label, 'output', '', ref[k]) : null
  if (kind === 'checkbox') input.checked = ref[k]
  else input.value = ref[k]
  if (kind === 'select' || kind === 'checkbox') {
    input.onchange = () =>
      change(() => (ref[k] = kind === 'checkbox' ? input.checked : input.value))
  } else {
    input.oninput = () => {
      if (!input.value.trim()) return
      draft ??= snapshot()
      const before = ref[k]
      try {
        ref[k] = kind === 'range' ? input.valueAsNumber : input.value
        dispatchMenu(data, { draft: true })
      } catch {
        ref[k] = before
        return
      }
      if (output) output.textContent = ref[k]
      testing = false
      draw()
      layers()
      check()
    }
    input.onchange = () => {
      input.value = ref[k]
      finish()
    }
    input.onblur = () => {
      input.value = ref[k]
      finish()
    }
  }
  return input
}
function inspector() {
  const props = $('props'),
    style = $('style'),
    n = item(),
    t = data.theme
  props.replaceChildren()
  style.replaceChildren()
  if (n) {
    element(props, 'h2', '', types[n.type])
    if (n.type !== 'divider') {
      bind(
        props,
        'Надпись',
        n,
        'text',
        n.type === 'text' ? 'area' : 'text',
        n.type === 'text' ? 450 : n.type === 'title' ? 90 : 80,
      )
      const row = element(props, 'div', 'row')
      const choose = button(
        row,
        '',
        menuIcons.find(i => i.id === n.icon)?.name ?? 'Добавить значок',
        n.icon ?? 'grid-fill',
        library,
      )
      choose.id = 'pick'
      if (n.icon)
        button(row, 'small', '', 'x-lg', () => change(() => delete n.icon)).setAttribute(
          'aria-label',
          'Убрать значок',
        )
    }
    if (n.type === 'button') {
      const destinations = { ...actions }
      for (const p of data.pages) destinations['page:' + p.id] = 'Экран · ' + p.name
      bind(props, 'Действие', n, 'action', 'select', destinations)
      bind(props, 'Стиль кнопки', n, 'variant', 'select', {
        normal: 'Обычная',
        primary: 'Главная',
        quiet: 'Без фона',
      })
    }
    if (effects[n.type]) {
      bind(props, 'Настройка', n, 'action', 'select', effects[n.type])
      if (n.type === 'range')
        bind(props, 'Стартовое значение, %', n, 'value', 'range', [n.min, n.max])
      else bind(props, 'Включить при старте', n, 'value', 'checkbox')
    }
    if (n.type === 'divider')
      element(props, 'p', '', 'Разделитель занимает промежуток между соседними элементами.')
    else if (n.type === 'button')
      element(
        props,
        'p',
        '',
        'В режиме проверки нажмите кнопку, чтобы увидеть её действие. Скачайте игру для прохождения.',
      )
  } else element(props, 'p', '', 'Добавьте первый элемент в разделе «Состав».')
  bind(style, 'Название экрана', current(), 'name', 'text', 64).id = 'page-name'
  if (page !== data.pages[0].id) button(style, '', 'Удалить экран', 'trash', deletePage)
  element(style, 'h2', '', 'Все экраны').style.marginTop = '22px'
  bind(style, 'Положение', t, 'align', 'select', {
    left: 'Слева',
    center: 'По центру',
    right: 'Справа',
  })
  bind(style, 'Ширина, px', t, 'width', 'range', [220, 680])
  bind(style, 'Интервал, px', t, 'gap', 'range', [4, 32])
  bind(style, 'Скругление, px', t, 'radius', 'range', [0, 40])
  bind(style, 'Затемнение, %', t, 'shade', 'range', [0, 100])
  bind(style, 'Панель', t, 'surface', 'color')
  bind(style, 'Главная кнопка', t, 'accent', 'color')
}
function refresh() {
  testing = false
  draw()
  check()
  controls()
  layers()
  inspector()
}
function library() {
  $('query').value = ''
  pictures()
  $('library').showModal()
  $('query').focus()
}
function pictures() {
  const icons = $('icons'),
    choices = findIcons($('query').value)
  icons.replaceChildren()
  for (const entry of choices) {
    const b = button(icons, '', entry.name, entry.id, () => {
      $('library').close()
      change(() => (item().icon = entry.id))
    })
    b.dataset.icon = entry.id
  }
  if (!choices.length) element(icons, 'p', '', 'Ничего не найдено. Попробуйте другое слово.')
  icons.scrollTop = 0
}
$('cancel').onclick = () => $('library').close()
$('query').oninput = pictures
function form(phone) {
  $('scene').classList.toggle('phone', phone)
  $('wide').setAttribute('aria-pressed', String(!phone))
  $('tall').setAttribute('aria-pressed', String(phone))
}
$('wide').onclick = () => form(false)
$('tall').onclick = () => form(true)
function save(text, name, type) {
  const a = element(doc.body, 'a')
  const src = URL.createObjectURL(new Blob([text], { type }))
  a.href = src
  a.download = name
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(src), 30000)
}
$('save').onclick = () =>
  save(JSON.stringify(data, null, 2) + '\n', 'Veyra-menu.json', 'application/json')
$('load').onclick = () => $('file').click()
$('file').onchange = async e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 524288) throw Error('Large file')
    const next = dispatchMenu(JSON.parse(await file.text()), { draft: true })
    change(() => {
      data = next
      page = next.pages[0].id
      selected = current().items[0]?.id
    })
    notice('Макет открыт')
  } catch {
    notice('Файл не распознан. Текущий макет сохранён.', true)
  }
}
$('build').onclick = () => {
  const encoded = new TextEncoder().encode(JSON.stringify(dispatchMenu(data)))
  let binary = ''
  for (let i = 0; i < encoded.length; i += 8192)
    binary += String.fromCharCode(...encoded.subarray(i, i + 8192))
  const template = new TextDecoder().decode(Uint8Array.from(atob(__GAME__), c => c.charCodeAt(0)))
  save(
    template.replace('__VEYRA_START_MENU__', btoa(binary)),
    'Veyra-Dispatch.html',
    'text/html;charset=utf-8',
  )
}
doc.addEventListener('keydown', e => {
  if ($('library').open || !(e.metaKey || e.ctrlKey)) return
  if (e.code === 'KeyS') {
    e.preventDefault()
    $('save').click()
  }
  if (e.code === 'KeyZ' && !e.target.matches('input,textarea')) {
    e.preventDefault()
    $(e.shiftKey ? 'redo' : 'undo').click()
  }
})
async function start() {
  const host = $('harbour')
  const board = harbour(__START__)
  const renderer = await openRenderer(host, { shadows: true, antialias: true })
  const size = new ResizeObserver(() => {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    const ratio = Math.min(2, devicePixelRatio)
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio))
    board.resize(w, h)
    board.pose(0)
    renderer.render(board.scene, board.camera)
    doc.body.dataset.ready = 'true'
  })
  size.observe(host)
  addEventListener('pagehide', e => {
    if (!e.persisted) {
      size.disconnect()
      renderer.dispose()
      board.dispose()
      ui.dispose()
    }
  })
}
tab('props')
refresh()
start().catch(() =>
  notice('Для фона игры требуется WebGL 2 или WebGPU. Меню можно редактировать.', true),
)
