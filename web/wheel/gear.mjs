// Gear is selected before launch. The ordering is also the save and motor ABI.
export const tools = [
  {
    key: null,
    name: 'Classic',
    hint: 'Roll with just the wheel.',
    goal: 'Your original time is kept separately.',
    path: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="8" r="1.7"/><circle cx="14" cy="14" r="2.2"/><path d="M16 7h.01M7 15h.01"/>',
  },
  {
    key: 'parasol',
    name: 'Parasol',
    hint: 'Hold Brake on the way down to float. Let go to drop.',
    goal: 'Glide for a quarter second and land.',
    path: '<path d="M2 12a10 10 0 0 1 20 0c-2-2-5-2-7 0-2-2-4-2-6 0-2-2-5-2-7 0Zm10-10c-3 3-4 5-4 9m4-9c3 3 4 5 4 9m-4 0v8c0 3 5 3 5 0"/>',
  },
  {
    key: 'magnet',
    name: 'Magnet',
    hint: 'Skim the edges of a coin trail. Loose coins fly to the wheel.',
    goal: 'Draw in three coins from outside the usual reach.',
    path: '<path d="M4 3h5v10a3 3 0 0 0 6 0V3h5v10a8 8 0 0 1-16 0ZM4 8h5m6 0h5"/>',
  },
  {
    key: 'flywheel',
    name: 'Flywheel',
    hint: 'A spinning hub steadies turns. Release Lean on your side to spring back up.',
    goal: 'Tip the cheese over and roll upright again.',
    path: '<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-32 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(58 12 12)"/><circle cx="12" cy="12" r="1.2"/>',
  },
]
export function gearIcon(id) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + tools[id].path + '</svg>'
}
export function equipment(book, level, format) {
  const row = book.rows[level - 1]
  return (
    '<p>Pick one for the ride. Finish a trick on this course to earn a stamp and 12 extra coins.</p>' +
    tools
      .map((tool, id) => {
        const on = book.settings.gear === id
        const stamp = !!(id && row.tricks & (1 << (id - 1)))
        const best = row.times[id]
        return (
          '<button data-equip="' +
          id +
          '" class="fitting' +
          (on ? ' chosen' : '') +
          '" aria-pressed="' +
          on +
          '">' +
          gearIcon(id) +
          '<span><b>' +
          tool.name +
          '</b>' +
          (best ? '<i>' + format(best) + ' s</i>' : '') +
          '<small>' +
          tool.hint +
          '</small><em>' +
          (stamp ? 'Stamped · ' : '') +
          tool.goal +
          '</em></span></button>'
        )
      })
      .join('')
  )
}
