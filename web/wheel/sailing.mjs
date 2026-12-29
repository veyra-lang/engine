import * as R from '@veyra-lang/engine/render'
import { createArchipelago } from './archipelago.mjs'
import { coursesByName, delivered, format } from './records.mjs'
import { circuit, plate } from './passport.mjs'
import { tools } from './gear.mjs'

const by = id => document.getElementById(id)
const text = (id, value) => {
  const n = by(id)
  if (n.textContent !== value) n.textContent = value
}
const count = coursesByName.length
const local = n => (n - 1) % 10
const band = n => Math.floor((n - 1) / 10)
const title = n => coursesByName[n - 1]
const clamp = (v, l, h) => Math.max(l, Math.min(v, h))
const face = -0.476
const icon = name => '<svg aria-hidden="true"><use href="#' + name + 'Icon"/></svg>'
const letter = n => String(n).padStart(2, '0')

// Menu movement has its own travel clock. It advances independently of
// the race, including when a pointer changes course halfway across a bridge.
export function sailing({ canvas, view, vm, book, host }) {
  const { quality, renderer, rider } = view
  const { s, e } = vm
  const node = by('moorings'),
    header = by('voyageHead'),
    footer = by('voyageBar')
  const stops = Array.from({ length: 10 }, () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.addEventListener('click', () => host.select(Number(b.dataset.stop)))
    node.append(b)
    return b
  })
  let map,
    chapter = -1,
    current = -1,
    start = 0,
    target = 0,
    transit = 1,
    duration = 0,
    spin = 0,
    clock = 0
  let opening = false,
    finale = false,
    arrival = -1,
    lastWidth = 0,
    lastHeight = 0,
    fullMotion = true
  let anchor = 0,
    selected = 0,
    lastSpotlight = -1,
    underWheel = -1
  const carrier = new R.Group(),
    mount = new R.Group()
  carrier.add(mount)
  const posture = new R.Euler()

  function layout(force = false) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || !map || (!force && lastWidth === w && lastHeight === h)) return
    lastWidth = w
    lastHeight = h
    map.resize(w, h, { top: header.offsetHeight, bottom: footer.offsetHeight })
    node.style.setProperty('--metre', map.pixelsPerMetre + 'px')
    for (let i = 0; i < 10; i++) {
      const p = map.project(i)
      stops[i].style.left = p.x + 'px'
      stops[i].style.top = p.y + 'px'
    }
  }

  function pointer(event) {
    if (!host.active() || !map || event.button !== 0) return
    const rect = canvas.getBoundingClientRect()
    const scale = map.pixelsPerMetre
    let best = 1,
      choice = -1
    for (let i = 0; i < stops.length; i++) {
      const p = map.project(i)
      const dx = (event.clientX - rect.left - p.x) / scale
      const dy = (event.clientY - rect.top - p.y) / scale
      const score = (dx / 5.38) ** 2 + ((dy + 1.363) / 4.201) ** 2
      if (score >= best) continue
      best = score
      choice = i
    }
    if (choice !== -1) host.select(chapter * 10 + choice + 1)
  }

  function positionLabels() {
    const closest = Math.round(current)
    const next = carrier.visible && Math.abs(current - closest) < 0.174 ? closest : -1
    if (next === underWheel) return
    if (underWheel >= 0) stops[underWheel].removeAttribute('data-rider')
    if (next >= 0) stops[next].dataset.rider = 'true'
    underWheel = next
  }

  function refresh() {
    if (!map || !host.active()) return
    const id = s.level,
      locked = !book.canRide(id)
    const row = book.rows[id - 1],
      stats = plate(id)
    const pad = host.pad()
    const base = chapter * 10
    const travelled = book.rows.slice(base, base + 10).filter(delivered).length
    by('stage').dataset.locked = String(locked)
    by('welcome').dataset.locked = String(locked)
    by('gear').dataset.equipped = String(book.settings.gear > 0)
    text('seaTitle', circuit(id))
    text('seaCount', travelled + ' / 10')
    by('journal').setAttribute(
      'aria-label',
      circuit(id) + '. ' + travelled + ' of 10 delivered. Travel journal.',
    )
    let detail = stats.length + ' m · ' + stats.par + ' s target'
    if (row.best) detail = 'Best ' + format(row.best) + ' s · ' + stats.length + ' m'
    if (finale && arrival >= 0)
      detail = book.rows.every(delivered) ? 'All ' + count + ' delivered' : 'Final delivery'
    else if (opening || arrival >= 0) detail = 'New island · ' + letter(id)
    else if (locked) detail = 'Locked · Finish ' + letter(id - 1)
    else if (by('rush').getAttribute('aria-pressed') === 'true') detail = 'One life · +16 coins'
    else if (id === book.daily && book.dailyReady) detail = 'Today · +24 coins'
    text('number', detail)
    const currency = by('shopMoney')
    if (book.wallet.coins >= 10000) {
      const large = book.wallet.coins >= 1000000
      currency.dataset.short =
        Math.floor(book.wallet.coins / (large ? 1000000 : 1000)) + (large ? 'M' : 'k')
    } else delete currency.dataset.short
    const go = by('go')
    const verb = locked ? 'Back to ' + letter(book.frontier) : 'Roll out'
    go.lastChild.nodeValue = (pad ? 'A · ' : '') + verb
    go.querySelector('use').setAttribute('href', locked ? '#mapIcon' : '#playIcon')
    go.setAttribute(
      'aria-label',
      locked ? 'Back to ' + title(book.frontier) : 'Roll out on ' + title(id),
    )
    by('courses').setAttribute('aria-label', title(id) + '. ' + detail + '. Open travel journal')
    lastSpotlight = book.daily
    for (const [i, b] of stops.entries()) {
      const n = base + i + 1,
        record = book.rows[n - 1]
      const open = book.canRide(n),
        here = n === id
      const won = delivered(record)
      const daily = lastSpotlight === n && book.dailyReady
      const hint =
        n +
        '. ' +
        title(n) +
        (open ? (won ? '. Delivered' : '. Open') : '. Locked. Finish ' + title(n - 1)) +
        (daily ? '. Daily bonus' : '')
      b.dataset.stop = n
      b.dataset.lock = String(!open)
      b.dataset.won = String(won)
      b.tabIndex = here ? 0 : -1
      b.classList.toggle('chosen', here && open)
      b.setAttribute('aria-current', String(here))
      b.setAttribute('aria-label', hint)
      b.title = hint
      b.innerHTML = '<span>' + (!open ? icon('lock') : '') + n + '</span>'
    }
    positionLabels()
    const announcement = locked
      ? title(id) + ' is locked. Finish ' + title(id - 1) + ' to open it.'
      : title(id) + (!finale && (opening || arrival >= 0) ? ' unlocked. ' : '. ') + detail
    text('status', announcement)
  }

  function point(progress) {
    return map.path(0, 9, clamp(progress / 9, 0, 1))
  }

  function finishTravel() {
    current = target
    transit = 1
    if (!opening) return
    opening = false
    arrival = 0
    refresh()
  }

  function enter({ newIsland = false, finishedTour = false } = {}) {
    const wasFocused =
      node.contains(document.activeElement) ||
      ['prev', 'next', 'previousSea', 'nextSea'].includes(document.activeElement?.id)
    const motion = !host.still()
    const next = band(s.level),
      changed = chapter !== next
    if (!map || fullMotion !== motion) {
      fullMotion = motion
      map?.dispose()
      map = createArchipelago({ renderer, reduced: !motion })
      map.scene.add(carrier)
    }
    chapter = next
    map.setChapter(chapter)
    layout(true)
    selected = local(s.level)
    anchor = clamp(book.frontier - chapter * 10, 0, 10)
    carrier.visible = anchor > 0
    const endpoint = Math.max(0, Math.min(anchor - 1, selected))
    if (changed || current < 0) current = endpoint
    start = current
    target = endpoint
    duration = fullMotion ? e.sailDuration(target - current) : 0
    transit = duration > 0 ? 0 : 1
    finale = finishedTour
    arrival = finale ? 0 : -1
    opening = newIsland && book.canRide(s.level)
    if (!duration) finishTravel()
    refresh()
    if (wasFocused) stops[selected].focus({ preventScroll: true })
  }

  function move(seconds) {
    if (!map) return
    const still = host.still()
    if (still) {
      finishTravel()
      return
    }
    clock += seconds
    let budget = seconds
    if (transit < 1) {
      let prev = point(current)
      while (transit < 1 && budget > 0.000001) {
        const dt = Math.min(0.025, budget, duration * (1 - transit))
        transit = clamp(transit + dt / duration, 0, 1)
        if (1 - transit < 0.000001) transit = 1
        current = e.sailProgress(start, target, transit)
        const p = point(current)
        const d = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z)
        spin += e.sailSpin(d, map.actorScale)
        prev = p
        budget -= dt
      }
      if (transit === 1) finishTravel()
    }
    if (arrival >= 0) {
      arrival += budget / 1.2
      if (arrival >= 1) {
        arrival = -1
        refresh()
      }
    }
  }

  function draw() {
    if (!map || fullMotion !== !host.still()) enter()
    if (quality.resize(canvas.clientWidth, canvas.clientHeight, devicePixelRatio))
      renderer.setSize(quality.width, quality.height, false)
    layout()
    const available = clamp(book.frontier - chapter * 10, 0, 10)
    if (available !== anchor) enter()
    if (book.daily !== lastSpotlight) refresh()
    positionLabels()
    const t = fullMotion ? clock + 0.57 : 0.57
    const spotlight = book.dailyReady && band(lastSpotlight) === chapter ? local(lastSpotlight) : -1
    const p = point(current)
    const run = e.sailEffort(transit)
    const yaw = p.yaw + (start > target ? Math.PI : 0)
    const turn = Math.atan2(Math.sin(yaw - face), Math.cos(yaw - face))
    renderer.info.reset()
    map.draw({
      time: t,
      pressure: quality.pressure,
      selected,
      unlocked: opening ? Math.max(0, anchor - 1) : anchor,
      spotlight,
      arrival,
      beforeRender: () => {
        if (!carrier.visible) return
        if (rider.root.parent !== mount) mount.add(rider.root)
        carrier.position.set(p.x, p.y, p.z)
        carrier.scale.setScalar(map.actorScale)
        carrier.rotation.y = face + turn * run
        e.sailPose(t, spin, run, arrival < 0 ? 0 : Math.sin(arrival * Math.PI))
        // Invert the race origin while drawing the same model. Mimo's
        // contact shader sees exactly the transform the camera will paint.
        mount.quaternion.setFromEuler(posture.set(0, Math.PI - s.yaw, s.lean, 'YXZ')).invert()
        mount.position.set(-s.cx, -s.cy, s.cs).applyQuaternion(mount.quaternion)
        mount.position.y += s.wheelRadius
        rider.cheese.frame(t, { reducedMotion: !fullMotion, gadget: tools[s.attachment].key })
        rider.draw(t, quality.pressure, 6.1)
        rider.wheel.rotation.x = spin
        return p
      },
    })
  }

  function changeSea(direction) {
    if (!host.active()) return
    const seas = Math.ceil(count / 10)
    host.select(((chapter + direction + seas) % seas) * 10 + 1)
  }
  function keyboard(event) {
    if (!host.active() || event.ctrlKey || event.metaKey || event.altKey || event.isComposing)
      return
    const key = event.code
    const up = key === 'ArrowUp' || key === 'PageUp'
    const down = key === 'ArrowDown' || key === 'PageDown'
    const right = key === 'ArrowRight',
      left = key === 'ArrowLeft'
    const go = key === 'Enter' || key === 'NumpadEnter'
    const focused = event.target.closest?.('button')
    if (go && focused && !node.contains(focused)) return
    if (!up && !down && !left && !right && !go && !['Home', 'End'].includes(key)) return
    event.preventDefault()
    event.stopPropagation()
    if (go) {
      if (!event.repeat) host.run(true)
      return
    }
    if (up || down) changeSea(up ? -1 : 1)
    else if (left || right) host.select(1 + ((s.level - 1 + (left ? -1 : 1) + count) % count))
    else host.select(key === 'Home' ? 1 : book.frontier)
    stops[local(s.level)].focus({ preventScroll: true })
  }
  by('previousSea').onclick = () => changeSea(-1)
  by('nextSea').onclick = () => changeSea(1)
  by('journal').onclick = () => host.journal()
  canvas.addEventListener('click', pointer)
  window.addEventListener('keydown', keyboard, true)
  function sync(event) {
    if (event.key !== 'moonwheel.v2' || !map || !host.active()) return
    book.reloadWallet()
    text('shopMoney', book.wallet.coins.toLocaleString('en-US'))
    by('outfit').setAttribute('aria-label', 'Wheel shop, ' + book.wallet.coins + ' coins')
    refresh()
    draw()
  }
  window.addEventListener('storage', sync)
  // Return the shadow target and island batches before allocating a
  // race scene. The carrier itself keeps continuity for the arrival trip.
  function park() {
    if (!map) return
    carrier.removeFromParent()
    map.dispose()
    map = null
    current = target
    transit = 1
    opening = false
    arrival = -1
  }
  function dispose() {
    window.removeEventListener('storage', sync)
    window.removeEventListener('keydown', keyboard, true)
    canvas.removeEventListener('click', pointer)
    park()
  }
  return {
    enter,
    move,
    draw,
    refresh,
    dispose,
    changeSea,
    park,
    state: () => ({
      chapter,
      selected,
      current,
      target,
      spin,
      arrival,
      transit,
      actor: carrier.visible,
    }),
  }
}
