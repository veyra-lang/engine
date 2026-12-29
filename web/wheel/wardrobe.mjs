import { portraits } from './swatches.mjs'
import { bakers, rounds } from './skins.mjs'
import { lookId, lookFromId } from './records.mjs'
const by = id => document.getElementById(id)
export { bakers, rounds }

// Keep the original sixteen shared links. Larger wardrobes use an
// unambiguous pair of unsigned indices, independent of display order.
export function readLook(fragment) {
  const match =
    /^#look=([0-3])([0-3])$/.exec(fragment) ?? /^#look=(0|[1-9]\d?)-(0|[1-9]\d?)$/.exec(fragment)
  if (!match || +match[1] >= bakers.length || +match[2] >= rounds.length) return null
  return { baker: +match[1], cheese: +match[2] }
}
export function lookCode(baker, cheese) {
  if (!Number.isInteger(baker) || !Number.isInteger(cheese) || !bakers[baker] || !rounds[cheese])
    throw RangeError('Choose an outfit and wheel from the shop')
  return '#look=' + baker + (baker < 4 && cheese < 4 ? '' : '-') + cheese
}
const tokens = '<i class="money" aria-hidden="true"></i>'
const swatch = (type, n) =>
  '<img src="' +
  portraits[(type === 'cheese' ? bakers.length : 0) + n] +
  '" width="80" height="80" alt="" draggable="false">'
const nice = n => n.toLocaleString('en-US')
const itemBank = { baker: bakers, cheese: rounds }
const names = { baker: 'Mimo', cheese: 'Cheese', favorites: 'Favorites' }
const arrow = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }
const pageSize = 10
const saveLock = fn =>
  location.protocol !== 'file:' && navigator.locks?.request
    ? navigator.locks.request('moonwheel-purse', fn)
    : Promise.resolve(fn())

export function wardrobe({
  book,
  style,
  listen,
  activate,
  leave,
  testRide,
  paint,
  canvas,
  still,
  active,
}) {
  let angle = 0.514,
    playing = false,
    drag = null,
    anchor = 0,
    turn = 0
  let worn = { ...book.style }
  let loan = false
  let choice = { ...worn }
  const link = readLook(location.hash)
  let pending = null
  if (link) {
    if (book.has('baker', link.baker) && book.has('cheese', link.cheese)) {
      choice = { ...link }
      worn = { ...link }
    } else pending = link
  }
  let group = 'baker',
    shelf = 0,
    confirming = null,
    saving = false
  const list = by('savedLooks'),
    checkout = by('checkout')
  const rows = { baker: by('bakers'), cheese: by('rounds') }
  const star = by('heart')
  const pick = () => lookId(choice.baker, choice.cheese)
  const length = () => (group === 'favorites' ? book.favorites.size : itemBank[group].length)
  const perPage = () => (group === 'favorites' ? 4 : pageSize)
  const pages = () => Math.max(1, Math.ceil(length() / perPage()))
  const near = () =>
    Math.floor(
      (group === 'favorites' ? Math.max(0, [...book.favorites].indexOf(pick())) : choice[group]) /
        perPage(),
    )
  const selectCurrent = () => {
    const selector =
      group === 'favorites'
        ? '#savedLooks button[data-pair="' + pick() + '"]'
        : '#' + rows[group].id + ' button[data-variant="' + choice[group] + '"]'
    return document.querySelector(selector)
  }
  function showWallet() {
    by('balanceCoins').textContent = nice(book.wallet.coins)
    by('shopMoney').textContent = nice(book.wallet.coins)
    by('outfit').setAttribute('aria-label', 'Wheel shop, ' + book.wallet.coins + ' coins')
    by('outfit').title =
      'Wheel shop · ' + book.total + ' of ' + (bakers.length + rounds.length) + ' owned'
  }
  function starStatus() {
    const saved = book.favorites.has(pick())
    star.setAttribute('aria-pressed', String(saved))
    star.setAttribute('aria-label', saved ? 'Remove favorite' : 'Save as favorite')
    by('starred').textContent =
      'Favorites' + (book.favorites.size ? ' · ' + book.favorites.size : '')
  }
  function updateShelf() {
    shelf = Math.min(pages() - 1, Math.max(0, shelf))
    const offset = shelf * perPage()
    const favorites = group === 'favorites'
    for (const node of document.querySelectorAll('[data-group]'))
      node.setAttribute('aria-pressed', String(group === node.dataset.group))
    by('mix').hidden = favorites
    list.hidden = !favorites
    for (const [kind, row] of Object.entries(rows)) row.hidden = kind !== group
    if (favorites) {
      const favoritesList = [...book.favorites]
      list.innerHTML =
        favoritesList
          .slice(offset, offset + perPage())
          .map(id => {
            const pair = lookFromId(id)
            const sum = book.quote(pair).total
            return (
              '<button data-pair="' +
              id +
              '" aria-pressed="' +
              (id === pick()) +
              '">' +
              '<span class="miniPair">' +
              swatch('baker', pair.baker) +
              swatch('cheese', pair.cheese) +
              '</span>' +
              '<span>' +
              bakers[pair.baker].name +
              ' + ' +
              rounds[pair.cheese].name +
              '</span>' +
              (sum ? '<small>' + tokens + sum + '</small>' : '') +
              '</button>'
            )
          })
          .join('') || '<p>Choose an outfit and a wheel. Tap the heart to keep the pair here.</p>'
    } else {
      const data = itemBank[group]
      rows[group].innerHTML = data
        .slice(offset, offset + perPage())
        .map((item, i) => {
          const id = offset + i
          const cost = book.price(group, id)
          const name = item.name + (cost ? ' · ' + cost + ' coins' : ' · owned')
          const amount = cost ? tokens + cost : '<svg><use href="#okIcon"/></svg>'
          return (
            '<button data-variant="' +
            id +
            '" title="' +
            name +
            '" aria-label="' +
            name +
            '" aria-pressed="' +
            (choice[group] === id) +
            '" style="--fabric:' +
            item.colors[group === 'cheese' ? 1 : 0] +
            '">' +
            swatch(group, id) +
            '<small class="' +
            (cost ? 'price' : 'owned') +
            '">' +
            amount +
            '</small></button>'
          )
        })
        .join('')
    }
    by('previousShelf').disabled = by('nextShelf').disabled = pages() === 1
    const index = by('shelves')
    // A long favorites collection still occupies one line.
    index.innerHTML =
      pages() > 6
        ? '<span>' + (shelf + 1) + ' / ' + pages() + '</span>'
        : Array.from(
            { length: pages() },
            (_, i) =>
              '<button data-shelf="' +
              i +
              '" aria-label="' +
              names[group] +
              ' shelf ' +
              (i + 1) +
              ' of ' +
              pages() +
              '" aria-pressed="' +
              (i === shelf) +
              '"><i></i></button>',
          ).join('')
    starStatus()
  }
  function refresh(redraw = true) {
    if (redraw) style(choice.baker, choice.cheese)
    by('bakerName').textContent = bakers[choice.baker].name
    by('wheelName').textContent = rounds[choice.cheese].name
    for (const [kind, row] of Object.entries(rows))
      if (!row.hidden)
        for (const btn of row.children)
          btn.setAttribute('aria-pressed', String(Number(btn.dataset.variant) === choice[kind]))
    for (const row of list.children)
      if (row.dataset.pair)
        row.setAttribute('aria-pressed', String(Number(row.dataset.pair) === pick()))
    showWallet()
    starStatus()
    const { total } = book.quote(choice)
    const missing = total - book.wallet.coins
    const buy = by('wear')
    buy.innerHTML = total ? 'Buy ' + tokens + total : 'Wear it'
    buy.setAttribute('aria-label', total ? 'Buy this look for ' + total + ' coins' : 'Wear it')
    buy.disabled = missing > 0
    by('testRide').hidden = !total
    by('testRide').title = 'Try this look until the next fresh start. Free.'
    const note = by('shopLine')
    note.textContent =
      missing > 0
        ? 'Earn ' + missing + ' more coins by finishing a course.'
        : group === 'favorites'
          ? 'Saved on this device.'
          : itemBank[group][choice[group]].description
    if (!book.stored) note.textContent = 'Session only. Coins and looks reset when you leave.'
    by('status').textContent =
      bakers[choice.baker].name + ' with ' + rounds[choice.cheese].name + '. ' + note.textContent
    by('share').textContent = 'Copy link'
    by('lookURL').hidden = true
    if (redraw) paint()
  }
  function spinning(on) {
    playing = on
    by('rotate').setAttribute('aria-pressed', String(on))
    by('rotate').querySelector('span').textContent = on ? 'Pause turn' : 'Turn around'
    if (on) paint()
  }
  function category(key, at) {
    if (!Object.hasOwn(names, key)) return
    group = key
    shelf = at ?? near()
    updateShelf()
    refresh(false)
  }
  function turnPage(amount) {
    shelf = (shelf + amount + pages()) % pages()
    updateShelf()
  }
  function choose(id) {
    if (group === 'favorites') {
      if (!book.favorites.has(id)) return
      choice = lookFromId(id)
    } else {
      if (!itemBank[group][id]) return
      choice[group] = id
    }
    if (group !== 'baker') listen?.(choice.cheese)
    angle = group === 'cheese' ? 0.893 : 0.453
    refresh()
  }
  const tailor = by('closet').querySelector('.tailor')
  const crop = new Float32Array(9)
  let clear = 0.8
  function measure() {
    if (!active()) return
    const node = tailor.getBoundingClientRect()
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const portrait = w / h <= 0.9
    const top = portrait ? Math.min(37, h * 0.037) : Math.min(40, h * 0.063)
    const left = portrait ? 6 : node.right + 7
    const right = w - 6
    const bottom = portrait ? node.top - 4 : h - 6
    crop[7] = (left + right) / (2 * w)
    crop[8] = (top + bottom) / (2 * h)
    clear = 0.952 * Math.min((bottom - top) / h, ((right - left) * 1.347) / h)
  }
  if (typeof ResizeObserver === 'function')
    new ResizeObserver(() => {
      if (active()) {
        measure()
        paint()
      }
    }).observe(tailor)
  window.addEventListener('resize', measure)
  function frame(vm, aspect) {
    vm.e.fitWardrobe(angle, clear)
    crop.set(vm.a.framing.v)
    return crop
  }
  function returnLoan() {
    if (!loan) return
    loan = false
    choice = { ...worn }
    style(worn.baker, worn.cheese)
  }
  by('testRide').onclick = () => {
    if (!active() || saving || checkout.open || !book.quote(choice)?.total) return
    // A one-run preview never goes through wear, paid or inventory.
    drag = null
    playing = false
    loan = true
    leave()
    testRide()
  }
  function open() {
    returnLoan()
    book.reloadWallet()
    choice = pending ?? { ...worn }
    pending = null
    angle = 0.566
    activate()
    category(
      book.has('baker', choice.baker) && !book.has('cheese', choice.cheese) ? 'cheese' : 'baker',
    )
    tailor.scrollTop = 0
    measure()
    spinning(!still())
    refresh()
    selectCurrent()?.focus({ preventScroll: true })
  }
  function close(wear) {
    if (saving) return
    if (checkout.open) {
      checkout.close()
      return
    }
    if (wear) {
      if (!book.wear(choice)) return
      worn = { ...choice }
    } else {
      choice = { ...worn }
      style(choice.baker, choice.cheese)
    }
    if (readLook(location.hash)) {
      try {
        history.replaceState(null, '', lookCode(worn.baker, worn.cheese))
      } catch {}
    }
    drag = null
    playing = false
    leave()
    showWallet()
    by('outfit').focus({ preventScroll: true })
  }
  document
    .querySelectorAll('[data-group]')
    .forEach(button => (button.onclick = () => category(button.dataset.group)))
  for (const row of [list, ...Object.values(rows)]) {
    row.onclick = ev => {
      const btn = ev.target.closest('button')
      if (btn) choose(Number(btn.dataset.variant ?? btn.dataset.pair))
    }
    row.onkeydown = e => {
      if (!Object.hasOwn(arrow, e.code) || e.altKey || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      const slots = group === 'favorites' ? [...book.favorites] : null
      const step = slots ? Math.sign(arrow[e.code]) : arrow[e.code]
      const now = slots
        ? slots.indexOf(Number(e.target.dataset.pair))
        : Number(e.target.dataset.variant)
      const n = (now + length() + step) % length()
      if (Math.floor(n / perPage()) !== shelf) {
        shelf = Math.floor(n / perPage())
        updateShelf()
      }
      choose(slots ? slots[n] : n)
      selectCurrent()?.focus()
    }
  }
  by('previousShelf').onclick = () => turnPage(-1)
  by('nextShelf').onclick = () => turnPage(1)
  by('shelves').onclick = ev => {
    const b = ev.target.closest('button')
    if (!b) return
    shelf = Number(b.dataset.shelf)
    updateShelf()
    by('shelves').children[shelf]?.focus({ preventScroll: true })
  }
  by('outfit').onclick = open
  star.onclick = () => {
    if (book.favorites.has(pick())) book.favorites.delete(pick())
    else book.favorites.add(pick())
    book.save()
    if (group === 'favorites') updateShelf()
    starStatus()
  }
  by('defaultKit').onclick = () => {
    choice = { baker: 0, cheese: 0 }
    angle = 0.551
    category('baker', 0)
    refresh()
  }
  by('leaveKit').onclick = () => close(false)
  by('wear').onclick = () => {
    const quote = book.quote(choice)
    if (!quote.total) {
      close(true)
      return
    }
    confirming = { ...choice, total: quote.total }
    by('shoppingBag').innerHTML = quote.paid
      .map(
        item =>
          '<li>' +
          swatch(item.kind, item.id) +
          '<b>' +
          item.name +
          '</b><span>' +
          tokens +
          item.cost +
          '</span></li>',
      )
      .join('')
    by('remainder').textContent =
      'Spend ' +
      quote.total +
      ' of your ' +
      nice(book.wallet.coins) +
      ' coins. You will have ' +
      nice(book.wallet.coins - quote.total) +
      ' left.'
    checkout.showModal()
    by('keepBrowsing').focus()
  }
  by('keepBrowsing').onclick = () => {
    if (!saving) checkout.close()
  }
  by('confirmBuy').onclick = async () => {
    if (saving || !confirming || !checkout.open) return
    saving = true
    const item = confirming
    try {
      const result = await saveLock(() => book.buyLook(item, item.total))
      saving = false
      checkout.close()
      confirming = null
      if (result.ok) {
        choice = { baker: item.baker, cheese: item.cheese }
        close(true)
      } else {
        updateShelf()
        refresh(false)
        by('shopLine').textContent = 'Your balance changed. Review the price and try again.'
      }
    } catch {
      by('remainder').textContent = 'Could not save this purchase. Try again.'
    } finally {
      saving = false
    }
  }
  checkout.oncancel = ev => {
    if (saving) ev.preventDefault()
  }
  by('rotate').onclick = () => spinning(!playing)
  by('share').onclick = async () => {
    const hash = lookCode(choice.baker, choice.cheese)
    const link = location.protocol === 'file:' ? hash : location.origin + location.pathname + hash
    try {
      await navigator.clipboard.writeText(link)
      by('share').textContent = location.protocol === 'file:' ? 'Code copied' : 'Link copied'
    } catch {
      const input = by('lookURL')
      input.hidden = false
      input.value = link
      input.focus()
      input.select()
      by('share').textContent = 'Select link'
    }
  }
  window.addEventListener('keydown', event => {
    if (!active() || checkout.open || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.code === 'Escape') {
      event.preventDefault()
      close(false)
    }
    if (['KeyA', 'KeyD'].includes(event.code) && event.target !== by('lookURL')) {
      event.preventDefault()
      spinning(false)
      angle += event.code === 'KeyA' ? -0.17 : 0.17
      paint()
    }
  })
  canvas.addEventListener('pointerdown', event => {
    if (!active() || drag !== null || checkout.open) return
    drag = event.pointerId
    anchor = event.clientX
    turn = angle
    canvas.setPointerCapture(drag)
    spinning(false)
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
    if (!shared || checkout.open) return
    if (active()) {
      choice = shared
      category('baker')
      refresh()
    } else pending = shared
  })
  style(worn.baker, worn.cheese)
  showWallet()
  return {
    open,
    close,
    returnLoan,
    get loan() {
      return loan
    },
    showWallet,
    frame,
    get preview() {
      return !!pending
    },
    get value() {
      return { ...choice }
    },
    get rotating() {
      return playing
    },
    get angle() {
      return angle
    },
    tick(seconds) {
      if (playing && !checkout.open) angle += seconds * 0.451
    },
  }
}
