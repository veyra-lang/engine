import { icon, inspectMenu } from './model.mjs'
import { style } from './style.mjs'
export {
  icon,
  menuIcons,
  findIcons,
  iconLicense,
  iconVersion,
  inspectMenu,
  menuRoute,
} from './model.mjs'

function luminance(hex) {
  const linear = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}
function apply(host, t) {
  const light = luminance(t.surface),
    tone = luminance(t.accent)
  const bright = light > 0.179
  const ink = bright ? '#000000' : '#ffffff'
  const contrast = (Math.max(light, tone) + 0.05) / (Math.min(light, tone) + 0.05)
  for (const [k, v] of Object.entries({
    placement: { left: 'flex-start', right: 'flex-end', center: 'center' }[t.align],
    base: t.surface,
    accent: t.accent,
    ink,
    on: tone > 0.179 ? '#000000' : '#ffffff',
    badge: contrast >= 4.5 ? t.accent : ink,
    tint: bright ? '#0000000c' : '#ffffff12',
    width: t.width + 'px',
    radius: t.radius + 'px',
    gap: t.gap + 'px',
    shade: t.shade / 100,
  }))
    host.style.setProperty('--' + k, v)
}
export function mountMenu(parent, source, options = {}) {
  const data = inspectMenu(source)
  if (!parent?.ownerDocument?.createElement) throw TypeError('A DOM container is required.')
  const doc = parent.ownerDocument,
    prior = doc.activeElement,
    host = doc.createElement('div')
  const shadow = host.attachShadow({ mode: 'open' })
  const make = (parent, tag, cls, txt) => {
    const el = doc.createElement(tag)
    if (cls) el.className = cls
    if (txt != null) el.textContent = txt
    parent.append(el)
    return el
  }
  apply(host, data.theme)
  make(shadow, 'style', '', style)
  const scroll = make(shadow, 'div', 'scroll')
  const editing = typeof options.onSelect === 'function'
  const panel = make(scroll, 'div', editing ? 'panel edit' : 'panel')
  const pages = new Map(data.pages.map(p => [p.id, p]))
  const values = new Map(),
    buttons = new Map(),
    stack = []
  let closed = false,
    chosen = options.selected,
    current = options.page ?? data.pages[0].id
  if (!pages.has(current)) throw RangeError('No such menu page.')
  for (const page of data.pages)
    for (const item of page.items)
      if ('value' in item) {
        const v = Object.hasOwn(options.values ?? {}, item.id)
          ? options.values[item.id]
          : item.value
        if (
          item.type === 'range'
            ? !(Number.isInteger(v) && v >= item.min && v <= item.max)
            : typeof v !== 'boolean'
        )
          throw RangeError('Invalid saved menu values.')
        values.set(item.id, v)
      }
  function check() {
    if (closed) throw Error('The menu has been disposed.')
  }
  function showFocus(el) {
    if (!el) return
    el.focus({ preventScroll: true })
    const a = scroll.getBoundingClientRect(),
      b = el.getBoundingClientRect()
    if (b.top < a.top + 8) scroll.scrollTop += b.top - a.top - 8
    else if (b.bottom > a.bottom - 8) scroll.scrollTop += b.bottom - a.bottom + 8
  }
  function focus(id) {
    check()
    showFocus(buttons.get(id) ?? buttons.values().next().value)
  }
  function select(id) {
    check()
    const found = buttons.get(id)
    if (!editing || !found) return false
    buttons.get(chosen)?.removeAttribute('data-selected')
    chosen = id
    found.setAttribute('data-selected', '')
    return true
  }
  function open(id, via) {
    check()
    if (!pages.has(id)) throw RangeError('No such menu page.')
    if (id === current) return
    const index = stack.findIndex(v => v.id === id)
    if (index < 0) stack.push({ id: current, via })
    else stack.length = index
    current = id
    render()
    focus()
  }
  function back() {
    check()
    const previous = stack.pop()
    if (!previous) {
      options.onCancel?.()
      return false
    }
    current = previous.id
    render()
    focus(previous.via)
    return true
  }
  function invoke(item) {
    if (closed) return
    if (editing) {
      select(item.id)
      options.onSelect(item.id)
      return
    }
    if (item.type === 'button') {
      if (item.action === 'back') {
        back()
        return
      }
      if (item.action.startsWith('page:')) {
        open(item.action.slice(5), item.id)
        return
      }
    }
    options.onAction?.({
      id: item.id,
      page: current,
      type: item.type,
      action: item.action ?? item.id,
      value: values.get(item.id),
      values: Object.fromEntries(values),
    })
  }
  function add(item) {
    const { type, id, text } = item
    const tag =
      editing && type !== 'range'
        ? 'button'
        : {
            title: 'h2',
            text: 'p',
            badge: 'div',
            divider: 'hr',
            button: 'button',
            switch: 'button',
            range: 'label',
          }[type]
    const el = make(panel, tag, 'item ' + type + (item.variant ? ' ' + item.variant : ''))
    el.dataset.item = id
    if (item.icon) el.append(icon(item.icon, doc))
    if (text) make(el, 'span', '', text)
    if (tag === 'button') {
      el.type = 'button'
      buttons.set(id, el)
      el.onclick = () => {
        // Some browsers leave focus outside a button activated by pointer.
        // Keep keyboard navigation and Escape within the open page.
        if (!editing) showFocus(el)
        if (type === 'switch' && !editing) {
          values.set(id, !values.get(id))
          el.setAttribute('aria-checked', String(values.get(id)))
        }
        invoke(item)
      }
    }
    if (type === 'switch') {
      el.setAttribute('aria-checked', String(values.get(id)))
      el.setAttribute('role', 'switch')
      make(el, 'b')
    }
    if (type === 'range') {
      const output = make(el, 'output', '', values.get(id) + '%')
      output.setAttribute('aria-hidden', 'true')
      const range = make(el, 'input')
      Object.assign(range, {
        type: 'range',
        min: item.min,
        max: item.max,
        step: 1,
        value: values.get(id),
      })
      range.setAttribute('aria-label', text)
      range.setAttribute('aria-valuetext', output.textContent)
      if (editing) {
        range.tabIndex = -1
        range.style.pointerEvents = 'none'
        range.setAttribute('aria-readonly', 'true')
        el.tabIndex = 0
        el.setAttribute('role', 'button')
        el.setAttribute('aria-label', text)
        buttons.set(id, el)
        el.onclick = e => {
          e.preventDefault()
          invoke(item)
        }
        el.onkeydown = e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            invoke(item)
          }
        }
      } else {
        buttons.set(id, range)
        range.oninput = () => {
          values.set(id, range.valueAsNumber)
          output.textContent = range.value + '%'
          range.setAttribute('aria-valuetext', output.textContent)
          invoke(item)
        }
      }
    }
    if (editing) {
      if (type === 'divider') el.setAttribute('aria-label', options.dividerLabel ?? 'Divider')
      if (chosen === id) el.setAttribute('data-selected', '')
    }
  }
  function render() {
    panel.replaceChildren()
    buttons.clear()
    const page = pages.get(current)
    panel.setAttribute('role', 'group')
    panel.setAttribute('aria-label', page.name)
    for (const item of page.items) add(item)
    if (
      !editing &&
      stack.length &&
      !page.items.some(item => item.type === 'button' && item.action === 'back')
    )
      add({
        type: 'button',
        id: '@back',
        text: options.backLabel ?? 'Back',
        action: 'back',
        icon: 'arrow-left',
        variant: 'quiet',
      })
    scroll.scrollTop = 0
  }
  shadow.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || closed) return
    if (e.key === 'Escape' && !editing) {
      e.preventDefault()
      e.stopPropagation()
      back()
      return
    }
    if (e.target.tagName === 'INPUT' && e.key !== 'Tab') return
    const list = Array.from(buttons.values()),
      at = list.indexOf(shadow.activeElement)
    if (!list.length) return
    const delta =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : e.key === 'Tab' && options.trapFocus
            ? e.shiftKey
              ? -1
              : 1
            : 0
    if (delta || e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      e.stopPropagation()
      showFocus(
        list[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? list.length - 1
              : (at + delta + list.length) % list.length
        ],
      )
    }
  })
  render()
  parent.append(host)
  if (options.autoFocus !== false && !editing) focus()
  return {
    host,
    focus,
    open,
    back,
    select,
    get page() {
      return current
    },
    get values() {
      return Object.fromEntries(values)
    },
    dispose() {
      if (closed) return
      const active = doc.activeElement === host
      closed = true
      host.remove()
      buttons.clear()
      panel.replaceChildren()
      if (active && prior?.isConnected && options.restoreFocus !== false)
        prior.focus({ preventScroll: true })
    },
  }
}
