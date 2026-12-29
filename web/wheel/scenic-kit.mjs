// Bind the original hand-modelled props to the new route-safe placements.
// Kit rows carry a model, seed, transform and optional animation phase.
import { random } from './kit.mjs'
import { marketSide } from './market.mjs'
import { cabinets, stew, copperRow, splash } from './kitchen.mjs'
import { cookware, preserve, plates } from './table.mjs'
import { cupboard, midnight, midnightMotion } from './pantry.mjs'
import { skyMass, skyPieces, balloon, sails } from './clouds.mjs'

const models = [
  (g, id) => marketSide(g, 0, id, random(19229 + id), 2.26),
  (g, id) => cabinets(g, 0, id, random(30841 + id), 2.27),
  g => stew(g),
  (g, id) => copperRow(g, 0, id % 2 ? -1 : 1, random(11739 + id)),
  g => {
    g.push(0, 0, 51)
    splash(g)
    g.pop()
  },
  (g, id) => cookware(g, id % 2 === 0),
  (g, id) => preserve(g, id % 2 === 0),
  (g, id) => cupboard(g, 0, id, random(44273 + id), 4.3),
  g => midnight(g),
  (g, id, t) => midnightMotion(g, t),
  (g, id) => skyMass(g, 0, id, random(29393 + id), 4.6),
  (g, id) => balloon(g, id),
  g => skyPieces[21](g),
  (g, id, t) => sails(g, t),
  g => skyPieces[22](g),
  g => plates(g, 7, 0x236e7c),
]

export function stamp(g, row, i) {
  g.push(row.x[i], row.y[i], row.z[i], 0, row.ry[i], row.rz[i], row.w[i])
  models[row.tone[i]](g, row.finish[i], row.h[i])
  g.pop()
  g.shadow(false)
}
