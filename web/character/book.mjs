import { routes, summary } from './routes.mjs'

// A stamp for each address, drawn as a one-colour post-office cancellation.
const stamps = [
  'M32 11 19 29h7L15 43h34L38 29h7ZM32 43v8M21 51h22',
  'M24 50l3-15h10l4 15ZM19 50h26M31 28l-8-12-5 5zm2-1 12-9 5 5zm1 3 8 11 5-5zm-4 0-12 8-4-5zM30 29h5',
  'M23 45l5-18h8l5 18M26 27h12M27 27v-8h10v8M23 18l9-7 9 7zM27 34h10M13 46q5-4 10 0t10 0t10 0t9 0M19 24h-8m8-3-7-3m33 6h8m-8-3 7-3',
  'M32 11l4 13 13-1-11 8 5 13-11-8-11 8 5-13-11-8 13 1zM14 37Q8 53 33 47q25-7 20-21M46 15h5m-2.5-2.5v5',
]
export const timecode = t => (t / 120).toFixed(2) + ' s'
export const delta = t => (t > 0 ? '+' : t < 0 ? '−' : '') + timecode(Math.abs(t))
function seal(i, solid) {
  const fill = solid ? routes[i].tint : 'none',
    ink = solid ? '#fffbed' : routes[i].tint
  return (
    '<svg aria-hidden="true" class="postSeal" viewBox="0 0 64 64" fill="none" stroke="' +
    ink +
    '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">' +
    '<circle cx="32" cy="32" r="30" fill="' +
    fill +
    '" stroke="' +
    routes[i].tint +
    '" stroke-dasharray="2 4.3"/>' +
    '<circle cx="32" cy="32" r="26" stroke-width="1.5"/><path d="' +
    stamps[i] +
    '"/></svg>'
  )
}
export function passport(book, active, retry = false) {
  const entries = routes.map(({ id }) => book.entry(id))
  const count = entries.filter(a => a.full).length
  const tip = entries.some(a => a.inMemory)
    ? 'New records last until this tab closes.'
    : entries.some(a => a.discarded)
      ? 'A saved flight could not be replayed. A new finish will replace it.'
      : 'Your best flights stay in this browser.'
  return (
    '<div class="shade"><section class="sheet airBook" role="dialog" aria-modal="true" aria-labelledby="bookTitle"><header><div><small>AIR POST  ·  ' +
    count +
    ' / 4</small><h2 id="bookTitle">Delivery routes</h2></div><button data-do="close" class="single" aria-label="Close routes">×</button></header>' +
    '<div class="routeList"><p>Glide through the centre of every hoop and finish without a fall to fill a stamp.</p>' +
    (retry
      ? '<button data-do="branch" class="practiceLeg">Practise from the last flag</button>'
      : '') +
    routes
      .map((r, i) => {
        const a = entries[i],
          record = a.fast
        return (
          '<article' +
          (active === r.id ? ' class="current"' : '') +
          '><button data-do="line-' +
          r.id +
          '" aria-label="Fly ' +
          r.title +
          '">' +
          seal(i, !!a.full) +
          '<span><b>' +
          r.title +
          '</b><small>' +
          r.story +
          '</small></span><i aria-hidden="true">›</i></button>' +
          (record
            ? '<div class="challenge"><b>' +
              timecode(record.ticks) +
              '</b><button data-do="race-' +
              r.id +
              '">Race best</button><button data-do="watch-' +
              r.id +
              '">Watch</button></div>'
            : '') +
          '</article>'
        )
      })
      .join('') +
    '<p>' +
    tip +
    ' The blue paper plane follows your best flight.</p></div></section></div>'
  )
}
export function letterbox(c, e, result) {
  const state = summary(e),
    r = routes[e.line.value],
    next = routes[(e.line.value + 1) % routes.length]
  const line = state.marks + ' / ' + e.total() + ' seals · ' + timecode(state.air) + ' gliding'
  const note =
    c.mode === 'demo'
      ? 'Replay'
      : !result
        ? 'Practice'
        : result.perfect
          ? 'Full stamp'
          : result.best
            ? 'Personal best'
            : delta(state.ticks - result.previous.ticks) + ' vs best'
  const split = state.splits
    .map((n, j) => {
      const previous = result?.previous?.splits[j]
      return (
        '<div><small>' +
        (j === 3 ? 'Bell' : 'Mail ' + (j + 1)) +
        '</small><b>' +
        timecode(n) +
        '</b>' +
        (previous ? '<small>' + delta(n - previous) + '</small>' : '') +
        '</div>'
      )
    })
    .join('')
  const saved = result?.row.inMemory
    ? 'Saved for this tab'
    : state.clean
      ? 'All seals, no falls'
      : line
  return (
    '<section class="victory airReceipt"><div class="postal">' +
    seal(e.line.value, state.clean) +
    '<div><small>' +
    r.title +
    ' · ' +
    note +
    '</small><strong>Delivered!</strong><b>' +
    timecode(state.ticks) +
    ' · ' +
    saved +
    '</b></div></div>' +
    '<div class="splits">' +
    split +
    '</div><div class="row">' +
    (result
      ? '<button data-do="race-' + r.id + '">Race best</button>'
      : '<button data-do="reset">Again</button>') +
    '<button class="navy" data-do="line-' +
    next.id +
    '">' +
    next.title +
    ' ›</button></div></section>'
  )
}
