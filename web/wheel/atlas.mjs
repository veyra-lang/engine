// Read the course bounds from the same compiled Veyra module used in play.
// Each ribbon uses its real bends, forks and gaps. No artist's path overlay.
export function routeAtlas(vm) {
  const { e, a, s } = vm
  const d = a.deck
  const maps = []
  for (let id = 1; id <= 50; id++) {
    vm.start(id)
    const decimals = n => Math.round(n * 10) / 10
    const x = m => decimals(4 + (m * 112) / s.finishS)
    const y = m => decimals(24 + m * 4.25)
    const parts = []
    let jumps = 0,
      tight = 0
    for (let i = 0; i < s.pieces; i++) {
      if (d.launch[i] < 0) jumps++
      if (Math.min(d.w0[i], d.w1[i]) < 2.71) tight++
      const left = Math.max(0, d.a[i]),
        right = Math.min(s.finishS, d.b[i])
      if (right <= left) continue
      const middle = (left + right) * 0.5
      const p0 = e.lane(i, left) - d.x[i],
        p1 = e.lane(i, right) - d.x[i]
      const control = 2 * (e.lane(i, middle) - d.x[i]) - (p0 + p1) * 0.5
      parts.push(
        'M' +
          x(left) +
          ' ' +
          y(p0) +
          'Q' +
          x(middle) +
          ' ' +
          y(control) +
          ' ' +
          x(right) +
          ' ' +
          y(p1),
      )
    }
    maps.push({
      path: parts.join(''),
      length: Math.round(s.finishS),
      par: s.par / 120,
      count: s.moneyCount,
      jumps,
      tight,
      place: s.theme,
      tier: s.chapter,
      fork: !!s.splits || id === 2 || id === 3,
    })
  }
  return maps
}
