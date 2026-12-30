import { by } from './ui.mjs'
import { format, coursesByName } from './records.mjs'
import { flourishes, ranks, postcards } from './ledger.mjs'
import { threadColors } from './trail.mjs'
import { rules, perks as shelf, hours, stops, plan } from './shift.mjs'
import { skies } from './hours.mjs'
import { chestFor } from './quests.mjs'

const hex = n => '#' + n.toString(16).padStart(6, '0')
const number = n => n.toLocaleString('en-US')
const glyph = path => '<svg viewBox="0 0 24 24" aria-hidden="true" class="glyph">' + path + '</svg>'
const marks = {
  1: '<path d="M7 20c8 0 8-3 0-3s-1-3 6-3 5-3-3-3 0-3 7-3M8 5l4-3 4 3"/>',
  2: '<path d="M12 2c5 7 7 9 7 13a7 7 0 0 1-14 0c0-4 2-6 7-13Z"/>',
  4: '<path d="M2 8h12a3 3 0 1 0-3-3M2 13h17a3 3 0 1 1-3 3M2 18h8"/>',
  8: '<path d="M4 20 14 10m2-2 2-2m0-4v2m4 2h-2m1-3-1 1M3 21h4"/>',
  16: '<path d="M13 2 4 14h7l-1 8 10-13h-7Z"/>',
  32: '<circle cx="12" cy="12" r="9"/><path d="M9 9h5M9 12h6m-6 3h5"/>',
  64: '<path d="M4 3h5v10a3 3 0 0 0 6 0V3h5v10a8 8 0 0 1-16 0ZM4 8h5m6 0h5"/>',
  128: '<path d="M7 3h10M7 21h10M8 3v3l8 12v3M16 3v3L8 18v3"/>',
  heart: '<path d="M12 20C-8 8 8-2 12 7c4-9 20 1 0 13Z"/>',
  purse: '<path d="M7 8h10l2 11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM8 8V5h8v3M9 13h6"/>',
}
const ruleMarks = [
  '<path d="M4 12h16M14 6l6 6-6 6"/>',
  '<path d="M17 15A8 8 0 1 1 10 4a7 7 0 0 0 7 11Z"/>',
  '<path d="M3 9h15l3 3v5H3Zm0 4h18M8 9V7h6v2"/>',
  '<path d="M12 2c1 6 7 7 7 13a7 7 0 0 1-14 0c0-3 2-4 3-6 1 2 2 2 2 3 2-3 2-6 2-10Z"/>',
  '<path d="M2 8h12a3 3 0 1 0-3-3M2 13h17a3 3 0 1 1-3 3M2 18h8"/>',
  '<path d="M6 9h12l3 12H3ZM9 9a3 3 0 1 1 6 0"/>',
]
const button = (act, label, note = '', first = false, extra = '') =>
  '<button data-act="' +
  act +
  '" class="' +
  (first ? 'first' : '') +
  '"' +
  extra +
  '>' +
  label +
  (note ? '<small>' + note + '</small>' : '') +
  '</button>'
const hearts = (n, all) =>
  Array.from(
    { length: Math.max(all, n) },
    (_, i) => '<svg class="' + (i < n ? 'full' : '') + '"><use href="#heartIcon"/></svg>',
  ).join('')
const rank = n =>
  Array.from(
    { length: 4 },
    (_, i) => '<svg class="' + (i < n ? 'on r' + n : '') + '"><use href="#moonIcon"/></svg>',
  ).join('')
const ticket = text =>
  text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// The meter only reads the motor. Pop text uses one element, so a fast
// chain replaces the older word instead of covering the road.
export function styleMeter(vm, host) {
  const { s, a } = vm
  let serial = 0,
    flow = 0,
    score = -1,
    lead = null,
    turn = false
  const pop = by('pop'),
    arc = by('flowArc')
  function reset() {
    serial = s.flairSerial
    flow = 0
    score = -1
    pop.className = ''
    pop.textContent = ''
    by('gap').hidden = true
  }
  function update() {
    if (s.flairSerial !== serial) {
      serial = s.flairSerial
      if (s.flairKind) {
        pop.innerHTML = '<b>' + flourishes[s.flairKind] + '</b><i>+' + number(s.flairWorth) + '</i>'
        pop.style.setProperty('--thread', hex(threadColors[Math.min(8, s.flow)]))
        turn = !turn
        pop.className = turn ? 'show a' : 'show b'
        host.cheer(s.flairKind, s.flairWorth, s.flow)
      }
    }
    if (s.flow !== flow) {
      by('flow').dataset.up = String(s.flow > flow)
      flow = s.flow
      by('flowX').textContent = '×' + flow
      by('flow').style.setProperty('--thread', hex(threadColors[Math.min(8, flow)]))
    }
    if (s.flair !== score) {
      score = s.flair
      by('style').textContent = number(score)
    }
    arc.style.strokeDashoffset = String(1 - Math.min(1, Math.max(0, s.thread)))
    const gap = host.gap()
    const text = gap === null ? '' : (gap <= 0 ? '−' : '+') + Math.abs(gap).toFixed(2)
    if (text !== lead) {
      lead = text
      by('gap').hidden = !text
      by('gap').lastElementChild.textContent = text
      by('gap').dataset.ahead = String(gap !== null && gap <= 0)
    }
  }
  return { reset, update, count: () => [...a.flairCount] }
}

export function shiftHud(run, stop) {
  const box = by('lives')
  box.hidden = !run
  if (!run) return
  box.innerHTML =
    '<span class="hearts" role="img" aria-label="' +
    run.hearts +
    ' hearts left">' +
    hearts(run.hearts, 3) +
    '</span><b>' +
    (stop.stop + 1) +
    ' / ' +
    stops +
    '</b>' +
    (stop.rule ? '<i>' + rules[stop.rule].name + '</i>' : '')
}

const skyDot = i =>
  '<i class="skyDot" style="--a:' +
  hex(skies[i].zenith) +
  ';--b:' +
  hex(skies[i].horizon) +
  '"></i>'
function strip(route, at = -1) {
  return (
    '<ol class="nightStrip">' +
    route
      .map(
        (p, i) =>
          '<li class="' +
          (i < at ? 'done' : i === at ? 'here' : '') +
          '" title="' +
          p.hour +
          ' · ' +
          ticket(p.name) +
          ' · ' +
          rules[p.rule].name +
          '">' +
          skyDot(i) +
          glyph(ruleMarks[p.rule]) +
          '<span class="assist">' +
          p.hour +
          ', ' +
          ticket(p.name) +
          ', ' +
          rules[p.rule].name +
          '</span></li>',
      )
      .join('') +
    '</ol>'
  )
}

export function cards(host) {
  const { shift, errands, styles, book } = host
  let heat = 0
  function shiftCard() {
    const best = shift.best
    if (!host.shiftOpen())
      return {
        heading: 'Night Shift',
        body:
          '<p>Seven deliveries between dusk and sunrise, with new rules at every stop. Deliver to three islands to get the keys.</p>' +
          '<div class="lockMeter"><i style="width:' +
          Math.round((host.delivered() / 3) * 100) +
          '%"></i><span>' +
          host.delivered() +
          ' of 3</span></div>' +
          button('done', 'Back to the map', '', true),
      }
    heat = Math.min(heat, best.heat)
    const route = plan(host.tonight(), heat)
    return {
      heading: 'Night Shift',
      body:
        '<p>Seven stops from dusk to sunrise. You have three hearts. After each delivery, pick one treat for the road.</p>' +
        strip(route) +
        '<aside class="nightPlan">' +
        route
          .slice(0, 3)
          .map(p => p.hour + ' · ' + ticket(p.name) + ' · ' + rules[p.rule].name)
          .join('<br>') +
        '<br>…</aside>' +
        (best.heat
          ? '<div class="heat" role="group" aria-label="Oven heat">' +
            Array.from(
              { length: best.heat + 1 },
              (_, i) =>
                '<button data-heat="' +
                i +
                '" aria-pressed="' +
                (i === heat) +
                '">' +
                ['Warm', 'Hot', 'Roasting', 'Inferno'][i] +
                '</button>',
            ).join('') +
            '</div>'
          : '') +
        button('nightGo', 'Start tonight’s shift', 'Same route for everyone', true) +
        button('nightAny', 'Surprise me', 'Random route') +
        (best.nights
          ? '<aside>Best ' +
            number(best.score) +
            ' style · Stop ' +
            best.stop +
            ' of ' +
            stops +
            ' · ' +
            best.wins +
            (best.wins === 1 ? ' sunrise' : ' sunrises') +
            '</aside>'
          : ''),
    }
  }
  function treatCard() {
    const run = shift.run,
      next = run.route[run.stop + 1],
      last = host.lastStop()
    return {
      heading: hours[run.stop] + ' · Delivered',
      body:
        '<div class="nightScore"><b>+' +
        number(last.gain) +
        '</b><span>' +
        (last.time ? number(last.time) + ' of it for speed' : 'style') +
        '</span><span class="hearts">' +
        hearts(run.hearts, 3) +
        '</span></div>' +
        strip(run.route, run.stop + 1) +
        '<p>Next up: <b>' +
        ticket(next.name) +
        '</b>. ' +
        rules[next.rule].name +
        '. ' +
        rules[next.rule].text +
        '</p><div class="treats">' +
        shift
          .choices()
          .map(
            (p, i) =>
              '<button data-treat="' +
              p.id +
              '" class="treat' +
              (i ? '' : ' first') +
              '">' +
              glyph(marks[p.id]) +
              '<b>' +
              p.name +
              '</b><small>' +
              p.text +
              '</small></button>',
          )
          .join('') +
        '</div>',
    }
  }
  function dawnCard() {
    const run = shift.run
    const reached = run.stop + Number(run.won)
    return {
      heading: run.won ? 'Good morning!' : 'Out of hearts',
      body:
        '<div class="nightScore big"><b>' +
        number(run.score) +
        '</b><span>style' +
        (run.record ? ' · New best' : ' · Best ' + number(shift.best.score)) +
        '</span></div>' +
        strip(run.route, run.won ? stops : run.stop) +
        '<p>' +
        (run.won
          ? 'All seven stops delivered before the ovens cooled down.'
          : 'You reached ' +
            hours[run.stop].toLowerCase() +
            ', stop ' +
            (run.stop + 1) +
            ' of ' +
            stops +
            '.') +
        ' You take home ' +
        run.coins +
        ' coins.</p>' +
        (run.names.length ? '<aside>Treats · ' + run.names.join(', ') + '</aside>' : '') +
        (host.newSky(reached)
          ? '<aside class="won">New sky unlocked · ' + host.newSky(reached) + '</aside>'
          : '') +
        button('nightAgain', 'Another shift', '', true) +
        button('nightShare', 'Copy result') +
        button('nightHome', 'Back to map'),
    }
  }
  function shiftPause() {
    const run = shift.run
    return {
      heading: 'Paused',
      body:
        '<p>' +
        hours[run.stop] +
        ' · ' +
        ticket(run.route[run.stop].name) +
        '</p>' +
        strip(run.route, run.stop) +
        button('resume', 'Continue', '', true) +
        button('retry', 'Back to flag', 'Costs a heart') +
        button('prefs', 'Settings') +
        button('nightEnd', 'End the shift', 'Keep ' + run.coins + ' coins'),
    }
  }
  function errandCard() {
    const list = errands.today()
    const streak = errands.streak
    const next = errands.complete ? streak : streak + 1
    return {
      heading: 'Errands',
      body:
        '<div class="streak"><b>' +
        streak +
        '</b><span>day streak' +
        (errands.longest > streak ? '<small>Longest ' + errands.longest + '</small>' : '') +
        '</span><span class="week" aria-hidden="true">' +
        Array.from(
          { length: 7 },
          (_, i) => '<i class="' + (i < Math.min(7, streak) ? 'on' : '') + '"></i>',
        ).join('') +
        '</span></div>' +
        list
          .map(
            e =>
              '<div class="errand' +
              (e.done ? ' done' : '') +
              '"><span>' +
              e.text +
              '</span><em>' +
              (e.done ? '✓' : number(e.have) + ' / ' + number(e.goal)) +
              '</em><small>+' +
              e.pay +
              '</small><i style="width:' +
              Math.round((100 * e.have) / e.goal) +
              '%"></i></div>',
          )
          .join('') +
        '<aside>' +
        (errands.complete
          ? 'All done. Three new errands arrive at midnight UTC.'
          : 'Finish all three for a chest with ' +
            chestFor(next) +
            ' coins. One missed day a week is forgiven.') +
        '</aside>' +
        button('album', 'Postcards', styles.cards + ' of ' + postcards.length) +
        button('done', 'Done', '', true),
    }
  }
  function albumCard() {
    return {
      heading: 'Postcards',
      body:
        '<div class="album">' +
        postcards
          .map((c, i) => {
            const have = styles.has(c.id),
              done = styles.progress(c)
            return (
              '<div class="postcard' +
              (have ? ' have' : '') +
              '" style="--a:' +
              hex(skies[i % 7].zenith) +
              ';--b:' +
              hex(skies[i % 7].horizon) +
              '"><b>' +
              c.name +
              '</b><small>' +
              c.text +
              '</small><em>' +
              (have ? '+' + c.coins : number(done) + ' / ' + number(c.goal)) +
              '</em></div>'
            )
          })
          .join('') +
        '</div>' +
        button('errands', 'Errands') +
        button('done', 'Done', '', true),
    }
  }
  function guestCard() {
    const ride = host.guest()
    return {
      heading: 'You’ve been challenged',
      body:
        '<p>Someone rode <b>' +
        ticket(coursesByName[ride.level - 1]) +
        '</b> in <b>' +
        format(ride.result) +
        ' s</b>. Their blue ghost starts with you. The ride is replayed from their controls, so the time is real.</p>' +
        button('guestGo', 'Race the ghost', '', true) +
        button('done', 'Later'),
    }
  }
  const pages = {
    shift: shiftCard,
    treat: treatCard,
    dawn: dawnCard,
    errands: errandCard,
    album: albumCard,
    guest: guestCard,
  }
  return {
    page(id) {
      if (id === 'pause' && shift.run) return shiftPause()
      return pages[id]?.() ?? null
    },
    setHeat(n) {
      heat = Math.max(0, Math.min(shift.best.heat, n))
    },
    get heat() {
      return heat
    },
  }
}

export function menuChips({ shift, errands, open, guest }) {
  const today = errands.today()
  const done = today.filter(e => e.done).length
  by('nightText').textContent = open ? 'Night Shift' : 'Night Shift 🔒'
  by('nightNote').textContent = !open
    ? 'Deliver to 3 islands'
    : shift.best.nights
      ? 'Best ' + number(shift.best.score)
      : 'New · 7 stops'
  by('nightChip').dataset.fresh = String(open && !shift.best.nights)
  by('errandText').textContent = done === 3 ? 'Errands done' : 'Errands ' + done + ' / 3'
  by('errandNote').textContent = errands.streak ? errands.streak + '-day streak' : 'Win a chest'
  by('errandChip').dataset.done = String(done === 3)
  by('guestChip').hidden = !guest
}

export function finishCard({ s, record, result, rival, beat, errands, cardsFound }) {
  by('styleMoons').innerHTML = rank(result)
  by('styleMoons').setAttribute('aria-label', ranks[result] + ' style')
  by('finalStyle').textContent = number(s.flair)
  by('styleNote').textContent =
    (result ? ranks[result] + ' style' : 'Style') +
    (record ? ' · Record' : '') +
    ' · ×' +
    s.flowBest
  const list = []
  if (rival)
    list.push(
      '<li class="' +
        (beat ? 'good' : '') +
        '">' +
        (s.result === rival.result
          ? 'Matched ' + rival.name
          : (beat ? 'Beat ' : 'Behind ') +
            rival.name +
            ' by ' +
            (Math.abs(s.result - rival.result) / 120).toFixed(2) +
            ' s') +
        '</li>',
    )
  for (const text of errands.fresh) list.push('<li class="good">Errand done · ' + text + '</li>')
  if (errands.chest)
    list.push(
      '<li class="chest">Daily chest · +' +
        errands.chest +
        ' · ' +
        errands.streak +
        '-day streak</li>',
    )
  for (const c of cardsFound)
    list.push('<li class="good">Postcard · ' + c.name + ' · +' + c.coins + '</li>')
  by('gotCards').innerHTML = list.slice(0, 4).join('')
}
export const treatById = id => shelf.find(p => String(p.id) === String(id))
