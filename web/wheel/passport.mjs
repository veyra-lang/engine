import { coursesByName, delivered, format } from './records.mjs'
import { locations } from './places.mjs'

const plates = __COURSE_MAPS__
const labels = ['First lap', 'Crossings', 'High wire', 'Masters', 'Dawn Regatta']
const colors = [
  ['#e9b045', '#9a4c13'],
  ['#e78e60', '#89391e'],
  ['#ba8b5a', '#6a352d'],
  ['#88cdd6', '#195e79'],
  ['#8bbb79', '#225b3d'],
  ['#ef9b6c', '#96341e'],
  ['#8fc2d0', '#254b6f'],
  ['#82d6cc', '#155f68'],
  ['#e88d97', '#91334e'],
  ['#9b95d9', '#3a3272'],
]
export const plate = level => plates[level - 1]
export const circuit = level => labels[plate(level).tier]
export function routeCards(book, current, band, badges) {
  const best = book.rows.reduce((n, r) => n + Number(delivered(r)), 0)
  const perfect = book.rows.reduce((n, r) => n + Number(r.perfect), 0)
  const control = labels
    .map(
      (label, k) =>
        '<button data-circuit="' +
        k +
        '" aria-pressed="' +
        (k === band) +
        '">' +
        label +
        '</button>',
    )
    .join('')
  const daily = book.daily
  const head =
    '<div class="passport"><span>' +
    best +
    ' of ' +
    plates.length +
    ' delivered · ' +
    perfect +
    ' perfect</span>' +
    '<button data-daily="' +
    daily +
    '">Today · ' +
    coursesByName[daily - 1] +
    (book.dailyReady ? ' +24' : ' ✓') +
    '</button></div>' +
    '<div class="chapters" role="group" aria-label="Course difficulty">' +
    control +
    '</div>'
  const start = band * locations.length
  const cards = plates.slice(start, start + locations.length).map((card, j) => {
    const index = start + j,
      id = index + 1
    const r = book.rows[index]
    const locked = !book.canRide(id)
    const info = r.best ? 'Best ' + format(r.best) + ' s' : card.par + ' s target'
    const [paint, ribbon] = colors[card.place]
    const tags = [
      info,
      card.length + ' m',
      card.fork
        ? r.shortcut
          ? 'Shortcut found'
          : 'Split route'
        : card.jumps === 1
          ? '1 jump'
          : card.jumps + ' jumps',
    ]
    if (locked) tags.unshift('Locked · Finish ' + (id - 1))
    const marks = r.stamps.toString(2).split('1').length - 1
    return (
      '<button data-lock="' +
      locked +
      '" data-act="stage' +
      id +
      '" class="stageTile ' +
      (current === id ? 'chosen' : '') +
      '" aria-label="Course ' +
      id +
      '. ' +
      coursesByName[index] +
      '. ' +
      tags.join('. ') +
      '. ' +
      marks +
      ' of 3 stamps.">' +
      '<span class="ribbon-map" style="--dye:' +
      paint +
      ';--thread:' +
      ribbon +
      '"><b>' +
      String(id).padStart(2, '0') +
      '</b>' +
      '<svg viewBox="0 0 120 50" aria-hidden="true"><path stroke="var(--thread)" stroke-width="6" d="' +
      card.path +
      '"/><path stroke="#fff9e6" stroke-width="2.4" d="' +
      card.path +
      '"/><circle cx="4" cy="24" r="3" fill="white" stroke="var(--thread)"/><circle cx="116" cy="24" r="3" fill="white" stroke="var(--thread)"/></svg></span>' +
      '<span class="trackInfo"><b>' +
      coursesByName[index] +
      '</b><small>' +
      tags.join(' · ') +
      '</small></span>' +
      '<span aria-hidden="true" class="badges">' +
      badges(r.stamps) +
      '</span></button>'
    )
  })
  return (
    head +
    '<div class="routeBox">' +
    cards.join('') +
    '</div><small class="passportHint">Collect all three crumbs, beat the target and avoid falls or bumps. A perfect run earns all three stamps in a single ride.</small>'
  )
}
