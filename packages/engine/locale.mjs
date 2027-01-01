// Text belongs to the UI. Catalogues cannot modify rule names, inputs or
// the contents of a snapshot. All formatting is local and data-only.
const forms = ['zero', 'one', 'two', 'few', 'many', 'other']
function canonical(name) {
  if (typeof name !== 'string' || !name) throw TypeError('Use a BCP 47 locale.')
  return Intl.getCanonicalLocales(name)[0]
}
function parents(tag) {
  const parts = new Intl.Locale(tag).baseName.split('-'),
    result = [tag]
  while (parts.length) {
    result.push(parts.join('-'))
    parts.pop()
  }
  return result
}
function dictionary(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source))
    throw TypeError('Expected a message catalogue.')
  const map = new Map()
  for (const [key, text] of Object.entries(source)) {
    if (!key || key.length > 128) throw RangeError('Use a short message key.')
    if (typeof text === 'string') map.set(key, text)
    else {
      if (
        !text ||
        typeof text !== 'object' ||
        !Object.hasOwn(text, 'other') ||
        Object.entries(text).some(([form, v]) => !forms.includes(form) || typeof v !== 'string')
      )
        throw TypeError('Expected text or plural forms including other.')
      map.set(key, Object.freeze({ ...text }))
    }
  }
  return map
}
export function createTranslator(catalogues, options = {}) {
  if (!catalogues || typeof catalogues !== 'object' || Array.isArray(catalogues))
    throw TypeError('Expected language catalogues.')
  const all = new Map()
  for (const [tag, source] of Object.entries(catalogues)) {
    const id = canonical(tag)
    if (all.has(id)) throw RangeError('Duplicate language ' + id)
    all.set(id, { items: dictionary(source), rules: new Intl.PluralRules(id) })
  }
  if (!all.size) throw RangeError('Provide at least one language catalogue.')
  const fallback = canonical(options.fallback ?? all.keys().next().value)
  const order = parents(fallback)
  if (!order.some(name => all.has(name))) throw RangeError('Supply the fallback language.')
  let locale, selected
  const formats = new Map()
  function use(language) {
    const next = canonical(language)
    if (locale === next) return false
    const entries = [...new Set([...parents(next), ...order])].flatMap(key =>
      all.has(key) ? [all.get(key)] : [],
    )
    selected = entries
    locale = next
    formats.clear()
    return true
  }
  function number(value, digits) {
    if (!Number.isFinite(value)) throw TypeError('Format a finite number.')
    if (digits !== undefined && (!Number.isInteger(digits) || digits < 0 || digits > 12))
      throw RangeError('Use 0–12 fraction digits.')
    if (!formats.has(digits))
      formats.set(
        digits,
        new Intl.NumberFormat(
          locale,
          digits === undefined
            ? {}
            : { minimumFractionDigits: digits, maximumFractionDigits: digits },
        ),
      )
    return formats.get(digits).format(value)
  }
  function text(key, values = {}, previous = key) {
    let message
    for (const set of selected) {
      if (!set.items.has(key)) continue
      message = set.items.get(key)
      if (typeof message !== 'string') {
        const n = values.count ?? values.value
        if (!Number.isFinite(n)) throw TypeError('Supply a numeric count or value for ' + key + '.')
        message = message[set.rules.select(n)] ?? message.other
      }
      break
    }
    if (message === undefined) return previous
    return message.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (token, id) => {
      if (!Object.hasOwn(values, id)) return token
      const value = values[id]
      if (typeof value === 'number') return number(value)
      if (typeof value !== 'string') throw TypeError('Use strings or numbers in a message.')
      return value
    })
  }
  function frame(source) {
    const row = (kind, item, copy = {}) => ({
      ...item,
      ...copy,
      text: text(
        kind + '.' + item.id,
        { value: item.value },
        item.text ?? copy.label ?? item.label ?? '',
      ),
    })
    return {
      ...source,
      graphics: source.graphics.map(g => (g.kind === 'text' ? row('graphics', g) : g)),
      events: source.events.map(e =>
        e.effect === 'label'
          ? row('events', e, { label: text('labels.' + e.id, { value: e.value }, e.label) })
          : e,
      ),
      values: source.values.map(v => ({
        ...v,
        label: text('values.' + v.id, { value: v.value }, v.label),
        unit: text('units.' + v.id, { value: v.value }, v.unit),
      })),
    }
  }
  use(options.locale ?? fallback)
  return Object.freeze({
    get locale() {
      return locale
    },
    use,
    text,
    number,
    frame,
  })
}
