const mean = list => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)
const ranks = list => {
  const order = list.map((v, i) => [v, i]).toSorted((a, b) => a[0] - b[0])
  const out = []
  for (let i = 0; i < order.length;) {
    let j = i
    while (j < order.length && order[j][0] === order[i][0]) j++
    for (let k = i; k < j; k++) out[order[k][1]] = (i + j - 1) / 2
    i = j
  }
  return out
}
export function correlation(a, b) {
  const x = ranks(a),
    y = ranks(b)
  const mx = mean(x),
    my = mean(y)
  let top = 0,
    dx = 0,
    dy = 0
  for (let i = 0; i < x.length; i++) {
    top += (x[i] - mx) * (y[i] - my)
    dx += (x[i] - mx) ** 2
    dy += (y[i] - my) ** 2
  }
  return dx && dy ? top / Math.sqrt(dx * dy) : 0
}
export function quietest(run) {
  let last = 0,
    longest = 0,
    at = 0
  for (const [t] of [...run.events, ...run.falls.map(f => [f.t]), [run.seconds]].toSorted(
    (a, b) => a[0] - b[0],
  )) {
    if (t - last > longest) {
      longest = t - last
      at = last
    }
    last = t
  }
  return { longest, at }
}
// One row for each player on each level.
export function digest(rides) {
  const spots = new Map()
  for (const r of rides)
    for (const f of r.falls) {
      const key = Math.round(f.at / 5) * 5
      spots.set(key, (spots.get(key) ?? 0) + 1)
    }
  const worst = [...spots].toSorted((a, b) => b[1] - a[1])[0]
  // A second try passes empty spots where the coins were. Only a run without
  // falls says how lively the course is.
  const quiet = rides
    .filter(r => r.won && !r.falls.length)
    .map(quietest)
    .toSorted((a, b) => b.longest - a.longest)[0]
  return {
    rides: rides.length,
    won: mean(rides.map(r => +r.won)),
    clean: mean(rides.map(r => +(r.won && !r.falls.length))),
    falls: mean(rides.map(r => r.falls.length)),
    seconds: mean(rides.map(r => r.seconds)),
    beats: mean(rides.map(r => r.events.length / Math.max(1, r.seconds))),
    variety: mean(rides.map(r => new Set(r.events.map(e => e[1])).size)),
    presses: mean(rides.map(r => r.presses / Math.max(1, r.seconds))),
    moves: mean(rides.map(r => r.moves)),
    rank: mean(rides.map(r => r.rank)),
    quiet: quiet ? +quiet.longest.toFixed(2) : null,
    quietAt: quiet ? +quiet.at.toFixed(1) : 0,
    trap: worst ? { at: worst[0], share: worst[1] / rides.length } : null,
  }
}
export const limits = Object.freeze({
  // Nobody may need luck.
  expertWon: 1,
  expertFalls: 0.5,
  regularWon: 0.9,
  newcomerWon: 0.6,
  // One spot must not take more than this many lives from a visitor.
  trap: 3,
  // Seconds without a coin, a jump, a near miss or anything else.
  quiet: 7,
  beats: 0.7,
  // A course may be this much harder than its four neighbours.
  spike: 2.6,
  // Later levels should ask for more.
  curve: 0.35,
})
export function judge(report, bound = limits) {
  const issues = []
  const say = (level, rule, text, weight = 1) => issues.push({ level, rule, text, weight })
  const rows = report.levels
  for (const row of rows) {
    const { expert, regular, newcomer } = row.players
    if (expert && expert.won < bound.expertWon)
      say(row.id, 'unfair', `an expert finishes ${pc(expert.won)}`, 3)
    if (expert && expert.falls > bound.expertFalls)
      say(row.id, 'unfair', `an expert falls ${expert.falls.toFixed(1)} times`, 2)
    if (regular && regular.won < bound.regularWon)
      say(row.id, 'hard', `a regular finishes ${pc(regular.won)}`, 2)
    if (newcomer && newcomer.won < bound.newcomerWon)
      say(row.id, 'hard', `a newcomer finishes ${pc(newcomer.won)}`, 1)
    for (const [name, p] of Object.entries(row.players)) {
      if (p.trap && p.trap.share > bound.trap)
        say(row.id, 'trap', `${name} loses ${p.trap.share.toFixed(1)} lives near ${p.trap.at} m`, 2)
    }
    const main = regular?.quiet != null ? regular : (expert ?? regular)
    if (main.quiet > bound.quiet)
      say(row.id, 'dull', `nothing happens for ${main.quiet} s after ${main.quietAt} s`, 1)
    if (main.beats < bound.beats) say(row.id, 'dull', `${main.beats.toFixed(2)} events a second`, 1)
  }
  const pain = rows.map(r => r.players.newcomer?.falls ?? r.players.regular?.falls ?? 0)
  for (let i = 0; i < rows.length; i++) {
    const near = [pain[i - 2], pain[i - 1], pain[i + 1], pain[i + 2]].filter(v => v !== undefined)
    if (pain[i] > 1.5 && pain[i] > bound.spike * (0.6 + mean(near)))
      say(rows[i].id, 'spike', `${pain[i].toFixed(1)} falls beside ${mean(near).toFixed(1)}`, 1)
  }
  const curve = correlation(
    rows.map((_, i) => i),
    pain,
  )
  if (rows.length > 9 && curve < bound.curve)
    say(0, 'curve', `difficulty follows the order at ${curve.toFixed(2)}`, 2)
  return { issues, curve }
}
const pc = v => Math.round(v * 100) + '%'
