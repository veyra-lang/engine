import {
  createSurfaceMaterial,
  materialNodes as spec,
  inspectMaterial,
} from '@veyra-lang/engine/material'
import { recipes } from './presets.mjs'
import { preview, download } from './preview.mjs'
import { wireEditor } from './wires.mjs'

const $ = id => document.getElementById(id)
const ui = {
  color: 'Цвет',
  value: 'Число',
  noise: 'Шум',
  strata: 'Прожилки',
  wave: 'Волны',
  rings: 'Кольца',
  checks: 'Клетка',
  gradient: 'Градиент',
  edge: 'Край',
  invert: 'Инверсия',
  contrast: 'Порог',
  add: 'Сумма',
  product: 'Умножение',
  mix: 'Смешивание',
  tint: 'Яркость',
  surface: 'Поверхность',
  a: 'Вход A',
  b: 'Вход B',
  mask: 'Маска',
  warp: 'Смещение',
  source: 'Сигнал',
  height: 'Высота',
  hex: 'Цвет',
  amount: 'Значение',
  scale: 'Частота',
  detail: 'Детали',
  slope: 'Наклон',
  twist: 'Искажение',
  phase: 'Фаза',
  contrastValue: 'Контраст',
  offset: 'Сдвиг',
  angle: 'Угол',
  center: 'Центр',
  width: 'Ширина',
  power: 'Степень',
  strength: 'Сила',
  roughness: 'Шероховатость',
  metalness: 'Металл',
  glow: 'Свечение',
  relief: 'Рельеф',
}
const short = n => ui[n.type] + ' · ' + (state.graph.nodes.findIndex(v => n.id === v.id) + 1)
const copy = object => JSON.parse(JSON.stringify(object))
function option(parent, label, value) {
  const opt = document.createElement('option')
  opt.textContent = label
  opt.value = value
  parent.append(opt)
  return opt
}
let timer
function report(text, bad = false) {
  clearTimeout(timer)
  $('info').textContent = text
  $('info').className = bad ? 'bad' : ''
  $('info').hidden = false
  timer = setTimeout(() => ($('info').hidden = true), bad ? 4500 : 2400)
}
const past = [],
  future = []
let state, engine, view, pending
const find = id => state.graph.nodes.find(n => n.id === id)
function controls() {
  $('undo').disabled = !past.length
  $('redo').disabled = !future.length
  $('save').disabled = !engine
  const full = state.graph.nodes.length >= 32
  $('add').disabled = full
  $('delete').disabled = find(state.id)?.type === 'surface'
  $('copy').disabled = $('delete').disabled || full
}
function remember(snapshot) {
  if (!snapshot) return
  if (past.length === 64) past.shift()
  past.push(snapshot)
  future.length = 0
  controls()
}
function finish() {
  if (pending && JSON.stringify(pending) !== JSON.stringify(state)) remember(pending)
  pending = null
}
const editor = wireEditor({
  ui,
  report,
  get: () => state,
  active: id => engine.active.includes(id),
  choose,
  connect,
  begin() {
    finish()
    pending = copy(state)
  },
  finish,
})
function apply(next, history = true, fit = false) {
  let replacement
  try {
    replacement = createSurfaceMaterial(next.graph)
  } catch (e) {
    const why = e.message.startsWith('Cyclic')
      ? 'В графе получился цикл. Измените связь.'
      : e.message.startsWith('Wrong input')
        ? 'Для этого входа нужен другой тип данных.'
        : 'Граф не прошёл проверку. Открытый материал сохранён.'
    report(why, true)
    return false
  }
  finish()
  const prior = state
  state = { ...next, graph: replacement.snapshot() }
  let c = 0
  for (const n of state.graph.nodes) {
    n.x ??= 30 + (c % 4) * 211
    n.y ??= 18 + Math.floor(c / 4) * 190
    c++
  }
  if (!find(state.id)) state.id = state.graph.nodes.find(n => n.type === 'surface').id
  const old = engine
  engine = replacement
  view?.show(engine.material)
  old?.dispose()
  if (history) remember(prior)
  $('name').textContent = state.name
  $('presets').value = state.sample
  $('count').textContent = engine.active.length + ' из ' + state.graph.nodes.length + ' в работе'
  $('choose').replaceChildren()
  for (const n of state.graph.nodes) option($('choose'), short(n), n.id)
  editor.render(fit)
  choose(state.id)
  return true
}
function choose(id, center = false) {
  finish()
  state.id = id
  $('choose').value = id
  const node = find(id)
  controls()
  editor.highlight(center)
  $('props').replaceChildren()
  const create = (label, control) => {
    const l = document.createElement('label')
    const caption = document.createElement('strong')
    caption.textContent = label
    l.append(caption, control)
    $('props').append(l)
    control.setAttribute('aria-label', label)
    return { l, caption }
  }
  for (const [key, d] of Object.entries(spec[node.type].controls)) {
    const input = document.createElement('input'),
      isColor = typeof d.value === 'string'
    const label =
      key === 'contrast'
        ? ui.contrastValue
        : node.type === 'mix'
          ? 'Доля B'
          : key === 'glow'
            ? 'Сила свечения'
            : ui[key]
    const { l, caption } = create(label, input)
    input.type = isColor ? 'color' : 'range'
    if (isColor) l.dataset.color = 'true'
    else Object.assign(input, { min: d.min, max: d.max, step: d.step })
    const output = document.createElement('output')
    caption.append(output)
    input.value = node.values[key]
    output.textContent = node.values[key]
    if (
      (node.type === 'mix' && node.inputs.mask) ||
      (['metalness', 'roughness'].includes(key) && node.inputs[key]) ||
      (key === 'glow' && !node.inputs.glow) ||
      (key === 'relief' && !node.inputs.height)
    ) {
      input.disabled = true
      l.title =
        node.inputs[key] || node.type === 'mix'
          ? 'Значение задаёт соединение'
          : 'Подключите соответствующий вход'
    }
    input.oninput = () => {
      pending ??= copy(state)
      const x = isColor ? input.value : input.valueAsNumber
      engine.update(node.id, { [key]: x })
      node.values[key] = x
      output.textContent = x
      editor.sample(node)
      view?.redraw()
    }
    input.onchange = finish
    input.onblur = finish
  }
  for (const [port, kind] of Object.entries(spec[node.type].inputs)) {
    const sel = document.createElement('select')
    create('Связь · ' + ui[port], sel)
    option(sel, 'Без связи', '')
    for (const n of state.graph.nodes) {
      if (n.id === id || spec[n.type].output !== kind) continue
      option(sel, short(n), n.id)
    }
    sel.value = node.inputs[port] ?? ''
    sel.classList.toggle('linked', !!sel.value)
    sel.onchange = () => {
      if (!connect(sel.value, id, port)) sel.value = node.inputs[port] ?? ''
    }
  }
}
function connect(source, target, port) {
  const next = copy(state)
  next.id = target
  const ports = next.graph.nodes.find(n => n.id === target).inputs
  if (source) ports[port] = source
  else delete ports[port]
  return apply(next)
}
function sample(index) {
  const recipe = recipes[index]
  const id = recipe.graph.nodes.find(n => n.type === 'noise')?.id ?? recipe.graph.nodes[0].id
  apply({ name: recipe.name, sample: index, graph: recipe.graph, id }, true, true)
}
function history(from, to) {
  finish()
  if (!from.length) return
  const item = from.pop()
  to.push(state)
  apply(item, false, true)
}
function insert(type, duplicate = false) {
  const next = copy(state)
  if (next.graph.nodes.length >= 32) return
  let n = 1
  while (find('node' + n)) n++
  const id = 'node' + n
  const origin = editor.free()
  next.graph.nodes.push({ ...(duplicate ? copy(find(state.id)) : { type }), id, ...origin })
  next.id = id
  if (apply(next)) editor.highlight(true)
}
function remove() {
  if ($('delete').disabled) return
  const next = copy(state)
  next.graph.nodes = next.graph.nodes.filter(n => n.id !== state.id)
  for (const node of next.graph.nodes)
    for (const [key, id] of Object.entries(node.inputs))
      if (id === state.id) delete node.inputs[key]
  apply(next)
}
for (let i = 0; i < recipes.length; i++) option($('presets'), recipes[i].name, i)
option($('presets'), 'Из файла', -1).disabled = true
for (const [key, node] of Object.entries(spec))
  if (node.output !== 'surface') option($('add'), ui[key], key)
$('presets').onchange = e => sample(+e.target.value)
$('choose').onchange = e => choose(e.target.value, true)
$('add').onchange = e => {
  if (e.target.value) insert(e.target.value)
  e.target.value = ''
}
$('delete').onclick = remove
$('copy').onclick = () => insert(find(state.id).type, true)
$('undo').onclick = () => history(past, future)
$('redo').onclick = () => history(future, past)
$('save').onclick = () =>
  download(
    new Blob([JSON.stringify(state.graph, null, 2) + '\n'], { type: 'application/json' }),
    'Veyra-material.json',
  )
$('load').onclick = () => $('file').click()
$('file').onchange = async e => {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  if (f.size > 65536) {
    report('Файл графа должен быть меньше 64 КиБ.', true)
    return
  }
  try {
    const { graph } = inspectMaterial(JSON.parse(await f.text()))
    if (apply({ sample: -1, name: 'Из файла', graph }, true, true)) report('Материал открыт')
  } catch {
    report('Файл не распознан. Открытый материал сохранён.', true)
  }
}
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) {
    const k =
      e.code === 'KeyZ'
        ? e.shiftKey
          ? 'redo'
          : 'undo'
        : e.code === 'KeyY'
          ? 'redo'
          : e.code === 'KeyS'
            ? 'save'
            : ''
    if (k) {
      e.preventDefault()
      $(k).click()
    }
  } else if (e.key === 'Delete' && e.target.closest('#nodes')) remove()
  else if (e.key === 'Escape') editor.cancel()
})
sample(0)
document.fonts.ready.then(editor.fit)
preview(report)
  .then(v => {
    view = v
    view.show(engine.material)
  })
  .catch(e => {
    $('backend').textContent = 'Нет доступа к графике'
    report('Для просмотра включите WebGL 2 или WebGPU.', true)
    console.error(e)
  })
addEventListener('pagehide', e => {
  if (!e.persisted) {
    view?.dispose()
    engine.dispose()
  }
})
