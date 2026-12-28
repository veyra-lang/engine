import { portraits } from './swatches.mjs'
import { by } from './ui.mjs'
export const bakers = [
  ['Ginger', '#d77d38'],
  ['Biscuit', '#f2d9af'],
  ['Truffle', '#9e5836'],
  ['Honey', '#efbd7b'],
]
export const rounds = [
  ['Alpine Gold', '#ffd067', '#c57c27'],
  ['Daisy Wax', '#e8573b', '#852e21'],
  ['Rosemary', '#94a34e', '#56632b'],
  ['Moonberry', '#d299ba', '#4a3761'],
]

export function readLook(fragment) {
  const match = /^#look=([0-3])([0-3])$/.exec(fragment)
  return match ? { baker: Number(match[1]), cheese: Number(match[2]) } : null
}
export function lookCode(baker, cheese) {
  if (![baker, cheese].every(n => Number.isInteger(n) && n >= 0 && n <= 3))
    throw RangeError('Choose a baker and cheese between 0 and 3')
  return '#look=' + baker + cheese
}
const swatch = (item, type) => {
  const n = type === 'baker' ? bakers.indexOf(item) : 4 + rounds.indexOf(item)
  return '<img src="' + portraits[n] + '" width="56" height="56" alt="" draggable="false">'
}
const buttons = (choices, type) =>
  choices
    .map(
      (item, k) =>
        '<button data-variant="' +
        k +
        '" title="' +
        item[0] +
        '" aria-label="' +
        item[0] +
        '">' +
        swatch(item, type) +
        '</button>',
    )
    .join('')

export function wardrobe({ book, style, activate, leave, paint, canvas, still, active }) {
  let angle = 0.514,
    playing = false,
    drag = null,
    anchor = 0,
    turn = 0
  let baker = book.style.baker,
    cheese = book.style.cheese
  const hash = readLook(location.hash)
  if (hash) {
    baker = hash.baker
    cheese = hash.cheese
  }
  let worn = { baker, cheese },
    custom = false
  const activeID = () => baker * 4 + cheese
  const list = by('savedLooks')
  by('bakers').innerHTML = buttons(bakers, 'baker')
  by('rounds').innerHTML = buttons(rounds, 'cheese')
  function mark() {
    const hit = book.favorites.has(activeID())
    by('heart').setAttribute('aria-pressed', String(hit))
    by('heart').setAttribute('aria-label', hit ? 'Remove favorite' : 'Save as favorite')
    by('starred').textContent =
      'Favorites' + (book.favorites.size ? ' · ' + book.favorites.size : '')
    for (const node of list.querySelectorAll('button'))
      node.setAttribute('aria-pressed', String(Number(node.dataset.pair) === activeID()))
  }
  function refresh() {
    style(baker, cheese)
    by('bakerName').textContent = bakers[baker][0]
    by('wheelName').textContent = rounds[cheese][0]
    for (const [id, pick] of [
      ['bakers', baker],
      ['rounds', cheese],
    ])
      for (const button of by(id).children) {
        button.setAttribute('aria-pressed', String(Number(button.dataset.variant) === pick))
      }
    by('status').textContent = bakers[baker][0] + ' with ' + rounds[cheese][0]
    by('share').textContent = 'Copy link'
    by('lookURL').hidden = true
    mark()
    paint()
  }
  function turntable(on) {
    playing = on
    by('rotate').setAttribute('aria-pressed', String(on))
    by('rotate').querySelector('span').textContent = on ? 'Pause turn' : 'Turn around'
    if (on) paint()
  }
  function favorites(on) {
    custom = on
    by('mix').hidden = on
    list.hidden = !on
    by('allLooks').setAttribute('aria-pressed', String(!on))
    by('starred').setAttribute('aria-pressed', String(on))
    if (on) {
      list.innerHTML =
        Array.from(book.favorites, n => {
          const b = bakers[Math.floor(n / 4)],
            w = rounds[n % 4]
          return (
            '<button data-pair="' +
            n +
            '"><span class="miniPair">' +
            swatch(b, 'baker') +
            swatch(w, 'cheese') +
            '</span>' +
            b[0] +
            ' · ' +
            w[0] +
            '</button>'
          )
        }).join('') || '<p>Tap the heart to keep a baker and cheese together here.</p>'
      mark()
    }
  }
  function close(save) {
    if (save) {
      worn = { baker, cheese }
      Object.assign(book.style, worn)
      book.save()
      if (hash || readLook(location.hash)) {
        try {
          history.replaceState(null, '', lookCode(baker, cheese))
        } catch {}
      }
    } else {
      baker = worn.baker
      cheese = worn.cheese
      style(baker, cheese)
    }
    playing = false
    drag = null
    leave()
    by('outfit').focus({ preventScroll: true })
  }
  function choose(id, n) {
    if (id === 'bakers') baker = n
    else cheese = n
    angle = id === 'rounds' ? 0.614 : 0.436
    refresh()
  }
  for (const id of ['bakers', 'rounds']) {
    const row = by(id)
    row.addEventListener('click', event => {
      const choice = event.target.closest('button')
      if (choice) choose(id, Number(choice.dataset.variant))
    })
    row.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.code)) return
      event.preventDefault()
      event.stopPropagation()
      const n = (Number(event.target.dataset.variant) + (event.code === 'ArrowRight' ? 1 : 3)) % 4
      choose(id, n)
      row.children[n].focus({ preventScroll: true })
    })
  }
  list.addEventListener('click', event => {
    const button = event.target.closest('button')
    if (!button) return
    const n = Number(button.dataset.pair)
    if (!book.favorites.has(n)) return
    baker = Math.floor(n / 4)
    cheese = n % 4
    angle = 0.58
    refresh()
  })
  by('outfit').onclick = () => {
    angle = 0.473
    activate()
    favorites(false)
    turntable(!still())
    refresh()
    by('bakers').children[baker].focus({ preventScroll: true })
  }
  by('allLooks').onclick = () => favorites(false)
  by('starred').onclick = () => favorites(true)
  by('heart').onclick = () => {
    const n = activeID()
    if (book.favorites.has(n)) book.favorites.delete(n)
    else book.favorites.add(n)
    book.save()
    if (custom) favorites(true)
    mark()
  }
  by('defaultKit').onclick = () => {
    baker = 0
    cheese = 0
    angle = 0.536
    favorites(false)
    refresh()
  }
  by('leaveKit').onclick = () => close(false)
  by('wear').onclick = () => close(true)
  by('rotate').onclick = () => turntable(!playing)
  by('share').onclick = async () => {
    const fragment = lookCode(baker, cheese)
    const value =
      location.protocol === 'file:' ? fragment : location.origin + location.pathname + fragment
    try {
      await navigator.clipboard.writeText(value)
      by('share').textContent = location.protocol === 'file:' ? 'Code copied' : 'Link copied'
    } catch {
      const input = by('lookURL')
      input.hidden = false
      input.value = value
      input.focus()
      input.select()
      by('share').textContent = 'Select link'
    }
  }
  window.addEventListener('keydown', event => {
    if (!active() || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.code === 'Escape') {
      event.preventDefault()
      close(false)
    }
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault()
      turntable(false)
      angle += event.code === 'ArrowLeft' || event.code === 'KeyA' ? -0.17 : 0.17
      paint()
    }
  })
  canvas.addEventListener('pointerdown', event => {
    if (!active() || drag !== null) return
    drag = event.pointerId
    anchor = event.clientX
    turn = angle
    canvas.setPointerCapture(drag)
    turntable(false)
  })
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== drag) return
    angle = turn + (event.clientX - anchor) * 0.012
    paint()
  })
  canvas.addEventListener('lostpointercapture', event => {
    if (drag === event.pointerId) drag = null
  })
  window.addEventListener('hashchange', () => {
    const shared = readLook(location.hash)
    if (!shared) return
    worn = shared
    baker = shared.baker
    cheese = shared.cheese
    refresh()
  })
  style(baker, cheese)
  return {
    get value() {
      return { baker, cheese }
    },
    get rotating() {
      return playing
    },
    get angle() {
      return angle
    },
    tick(seconds) {
      if (playing) angle += seconds * 0.451
    },
  }
}
