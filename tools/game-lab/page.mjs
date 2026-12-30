const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';')
const pc = v => Math.round(v * 100) + '%'
// One self-contained page. The strip shows how many lives each level takes
// from each player, so a wall in the difficulty stands out at once.
export function page(report) {
  const names = Object.keys(report.players)
  const top = Math.max(1, ...report.levels.map(l => l.players[names.at(-1)].falls))
  const W = 1040,
    H = 230
  const step = W / report.levels.length
  const shades = ['#9fd8c9', '#3fa796', '#e4572e']
  const bars = report.levels
    .map((l, i) =>
      names
        .map((n, k) => {
          const h = (Math.min(1, l.players[n].falls / top) * (H - 34)).toFixed(1)
          const w = step / names.length
          return `<rect x="${(i * step + k * w + 1).toFixed(1)}" y="${(H - 20 - h).toFixed(1)}" width="${Math.max(1, w - 1).toFixed(1)}" height="${h}" fill="${shades[k]}" rx="1.5"><title>${esc(l.id + ' ' + l.name)} · ${n} · ${l.players[n].falls.toFixed(1)} falls</title></rect>`
        })
        .join(''),
    )
    .join('')
  const ticks = report.levels
    .filter((_, i) => i % 5 === 0 || i === report.levels.length - 1)
    .map(
      l =>
        `<text x="${((report.levels.indexOf(l) + 0.5) * step).toFixed(1)}" y="${H - 4}">${l.id}</text>`,
    )
    .join('')
  const found = new Map(report.levels.map(l => [l.id, []]))
  for (const i of report.issues) if (i.level) found.get(i.level).push(i)
  const rows = report.levels
    .map(l => {
      const cells = names
        .map(n => {
          const p = l.players[n]
          return `<td>${pc(p.won)}</td><td>${p.falls.toFixed(1)}</td><td>${p.seconds.toFixed(0)} s</td>`
        })
        .join('')
      const main = l.players.regular ?? l.players[names[0]]
      const notes = found.get(l.id)
      return `<tr${notes.length ? ' class="flag"' : ''}><th>${l.id}. ${esc(l.name)}</th>${cells}<td>${main.beats.toFixed(1)}</td><td>${notes.map(i => esc(i.text)).join('. ')}</td></tr>`
    })
    .join('')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(report.title)} · Game lab</title><style>
body{font:15px/1.5 system-ui,sans-serif;margin:0 auto;padding:32px 24px 80px;max-width:1090px;color:#17323a;background:#fbf8f0}
h1{font-size:34px;margin:0 0 4px;letter-spacing:-.02em}p{max-width:66ch}svg{width:100%;height:auto;background:#fff;border-radius:14px;padding:12px;box-sizing:border-box}
text{font-size:11px;text-anchor:middle;fill:#5a7178}.key span{display:inline-block;margin-right:20px}.key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:13px}td,th{padding:5px 8px;text-align:right;border-bottom:1px solid #e5dfcf;white-space:nowrap}th:first-child,td:last-child{text-align:left}td:last-child{white-space:normal;min-width:180px}.flag{background:#fdeedd}thead th{text-align:right;color:#5a7178}
</style><h1>${esc(report.title)}</h1><p>${report.levels.length} levels, ${report.rides} rides for each of ${names.length} players. ${report.issues.length} findings. Difficulty follows the level order at ${report.curve.toFixed(2)} (1 is a perfect climb).</p>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Falls on each level">${bars}${ticks}</svg><p class="key">${names.map((n, k) => `<span><i style="background:${shades[k]}"></i>${n}</span>`).join('')}Falls before the finish, up to ${top.toFixed(1)}</p>
<div class="wrap"><table><thead><tr><th>Level</th>${names.map(n => `<th colspan="3">${n}: finished, falls, time</th>`).join('')}<th>Events a second</th><th>Findings</th></tr></thead><tbody>${rows}</tbody></table></div></html>\n`
}
