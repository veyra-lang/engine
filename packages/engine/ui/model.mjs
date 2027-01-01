import symbols from './bootstrap-icons.json' with { type: 'json' }

const pictures = new Map(symbols.catalog.map(row => [row.id, row]))
export const iconLicense = symbols.license
export const iconVersion = symbols.version
export const menuIcons = Object.freeze(
  symbols.catalog.map(({ id, group, name }) => Object.freeze({ id, group, name })),
)
export function icon(id, doc = globalThis.document) {
  const data = pictures.get(id)
  if (!data) throw RangeError('Unknown menu icon.')
  const svg = tag => doc.createElementNS('http://www.w3.org/2000/svg', tag)
  const box = svg('svg')
  for (const [curve, odd] of data.paths) {
    const path = svg('path')
    path.setAttribute('d', curve)
    if (odd) path.setAttribute('fill-rule', 'evenodd')
    box.append(path)
  }
  for (const [name, value] of Object.entries({
    width: '20',
    height: '20',
    viewBox: '0 0 16 16',
    fill: 'currentColor',
    'aria-hidden': 'true',
    focusable: 'false',
  }))
    box.setAttribute(name, value)
  return box
}
export function findIcons(query = '') {
  if (typeof query !== 'string') throw TypeError('Expected an icon search string.')
  const words = query.toLowerCase().replaceAll('ё', 'е').trim().split(/\s+/)
  return menuIcons.filter(({ id, name, group }) => {
    const label = (id + ' ' + name + ' ' + group).toLowerCase().replaceAll('ё', 'е')
    return words.every(word => label.includes(word))
  })
}
const types = ['title', 'text', 'badge', 'button', 'switch', 'range', 'divider']
const limits = {
  width: [220, 680, 342],
  gap: [4, 32, 10],
  radius: [0, 40, 22],
  shade: [0, 100, 42],
}
const colors = { surface: '#12243c', accent: '#ffbc53' }
const id = x => typeof x === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(x)
function label(x, n = 120) {
  if (
    typeof x !== 'string' ||
    x.length > n ||
    !x.trim() ||
    /[\u0000-\u0009\u000b-\u001f\u007f]/.test(x)
  )
    throw RangeError('Expected nonempty plain text.')
  return x
}
function record(value, keys) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
    Object.keys(value).some(k => !keys.includes(k))
  )
    throw TypeError('Unexpected menu fields.')
}
function either(x, choices) {
  if (!choices.includes(x)) throw RangeError('Unknown menu value.')
  return x
}
function number(x, min, max) {
  if (!Number.isSafeInteger(x) || x < min || x > max)
    throw RangeError('Invalid menu control range.')
  return x
}
function themeOf(values = {}) {
  record(values, ['width', 'gap', 'radius', 'shade', 'surface', 'accent', 'align'])
  const result = {
    align: either(values.align === undefined ? 'center' : values.align, [
      'left',
      'center',
      'right',
    ]),
  }
  for (const [key, [lo, hi, base]] of Object.entries(limits))
    result[key] = number(values[key] === undefined ? base : values[key], lo, hi)
  for (const [key, base] of Object.entries(colors)) {
    const v = values[key] === undefined ? base : values[key]
    if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v))
      throw RangeError('Expected an sRGB menu color.')
    result[key] = v.toLowerCase()
  }
  return result
}
function widget(raw, ids, pages) {
  const { type, id: key, icon: picture, action } = raw ?? {}
  either(type, types)
  const fields = ['type', 'id']
  if (type !== 'divider') fields.push('text', 'icon')
  if (type === 'button') fields.push('action', 'variant')
  if (type === 'range') fields.push('min', 'max')
  if (type === 'range' || type === 'switch') fields.push('value', 'action')
  record(raw, fields)
  if (!id(key) || ids.has(key)) throw RangeError('Use unique menu component identifiers.')
  ids.add(key)
  const result = { type, id: key }
  if (type !== 'divider')
    result.text = label(raw.text, type === 'text' ? 450 : type === 'title' ? 90 : 80)
  if (picture !== undefined) {
    if (!pictures.has(picture)) throw RangeError('Unknown menu icon.')
    result.icon = picture
  }
  if (type === 'button') {
    if (
      !id(action) &&
      !(typeof action === 'string' && action.startsWith('page:') && pages.has(action.slice(5)))
    )
      throw RangeError('Unknown menu destination.')
    result.action = action
    result.variant = either(raw.variant === undefined ? 'normal' : raw.variant, [
      'normal',
      'primary',
      'quiet',
    ])
  }
  if (type === 'range' || type === 'switch') {
    if (action !== undefined && (!id(action) || action === 'back'))
      throw RangeError('Expected a named change event.')
    if (action !== undefined) result.action = action
    if (type === 'range') {
      result.min = number(raw.min === undefined ? 0 : raw.min, 0, 99)
      result.max = number(raw.max === undefined ? 100 : raw.max, result.min + 1, 100)
      result.value = number(raw.value, result.min, result.max)
    } else result.value = either(raw.value, [true, false])
  }
  return result
}
export function inspectMenu(doc) {
  record(doc, ['version', 'theme', 'pages'])
  if (doc.version !== 1 || !Array.isArray(doc.pages) || !doc.pages.length || doc.pages.length > 8)
    throw RangeError('Use version 1 with 1–8 menu pages.')
  const keys = new Set(),
    ids = new Set()
  for (const p of doc.pages) {
    record(p, ['id', 'name', 'items'])
    if (!id(p.id) || keys.has(p.id)) throw RangeError('Use unique page names.')
    keys.add(p.id)
  }
  const pages = doc.pages.map(p => {
    if (!Array.isArray(p.items) || p.items.length > 24)
      throw RangeError('Use up to 24 components per page.')
    return { id: p.id, name: label(p.name, 64), items: p.items.map(w => widget(w, ids, keys)) }
  })
  return { version: 1, theme: themeOf(doc.theme), pages }
}
// Reachability matters for a full-screen menu that blocks input to the game.
// Only accept a playable exit reachable from the starting page.
export function menuRoute(input, actions) {
  const { pages } = inspectMenu(input)
  const queue = [{ page: pages[0], steps: [] }],
    seen = new Set()
  for (const { page, steps } of queue) {
    if (seen.has(page.id)) continue
    seen.add(page.id)
    for (const item of page.items) {
      if (item.type !== 'button') continue
      const path = [...steps, item.id]
      if (item.action.startsWith('page:')) {
        queue.push({ page: pages.find(p => p.id === item.action.slice(5)), steps: path })
      } else if (item.action !== 'back' && actions.includes(item.action)) return path
    }
  }
  return null
}
