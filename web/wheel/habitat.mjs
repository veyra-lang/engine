import * as R from '@veyra-lang/engine/render'
import { batch, random, TAU, cream, brass, butter, red, jade, sea, cocoa, ink } from './kit.mjs'
import {
  serving,
  bake,
  preserve,
  plates,
  teacup,
  bundle,
  orchard,
  bunting,
  cookware,
  books,
  lamp,
} from './table.mjs'
import { marketSide, counter, welcome, crumbs, place, crate, stall } from './market.mjs'
import { cabinets, backwall, copperCounter, stew, cookery, copperRow } from './kitchen.mjs'
import { visibility } from './visible.mjs'
import { seasonalHabitat, submitScenery } from './scenery.mjs'
import {
  cupboard,
  clockRoad,
  pantryPieces,
  mechanisms,
  firelight,
  clockAnchors,
  bells,
  dome,
} from './pantry.mjs'
import { skyMass, skyPieces, skyPiers, windmills, bakery } from './clouds.mjs'
import { courtyard } from './square.mjs'
const H = Math.PI / 2,
  C = Math.PI
function base(g, vm, i) {
  const { e, a } = vm,
    d = a.deck
  const s = 0.5 * (d.a[i] + d.b[i]),
    h = Math.min(d.y0[i], d.y1[i]) - d.depth[i]
  const width = Math.min(d.w0[i], d.w1[i]),
    gap = h + 0.594
  if (gap <= 0.002 || d.rate[i] || [3, 4, 5, 11].includes(d.kind[i])) return
  const x = e.lane(i, s),
    length = (d.b[i] - d.a[i]) * 0.99
  g.part(
    'block',
    i % 3 ? '#834925' : '#8c4741',
    x,
    h - 0.5 * gap - 0.018,
    -s,
    width * 0.761,
    gap + 0.102,
    length,
    'bark',
  )
  g.part('felt', '#362326', x, -0.503, -s, width * 1.25, length * 1.629, 0.1, 'shade', -H)
}
function decorate(g, vm, i) {
  const d = vm.a.decor,
    j = d.kind[i],
    y = d.y[i],
    z = -d.s[i]
  const k = d.scale[i],
    angle = d.yaw[i],
    tint = d.tint[i]
  // The brass kettle's spout projects nearly three model units toward
  // the camera. Leave a margin where it faces the shop turntable.
  const x = d.x[i] + (j === 8 && Math.abs(z) < 6 ? 0.66 * Math.sign(d.x[i]) : 0)
  const fn = serving[j] ?? pantryPieces[j] ?? skyPieces[j]
  if (!fn) return
  const ground = vm.s.theme === 0 && d.s[i] < 19.6 && y < 0
  const stop = vm.s.theme < 2 && y < 0 && j !== 26
  const mount = stop ? vm.e.scSideEdge(-z, x, Math.min(1.941, 1.027 * k)) : x
  const lift = stop && !ground ? Math.max(0, vm.e.scCounterLevel(-z) - 0.37) : 0
  if (lift > 0.001) {
    g.part('block', '#7d3b1a', mount, y + 0.5 * lift - 0.024, z, 2.14 * k, lift, 1.974 * k, 'bark')
    g.part('block', '#c58542', mount, y + lift - 0.08, z, 2.21 * k, 0.137, 2.057 * k, 'bark')
  }
  g.push(mount, ground ? -0.029 : y + lift, z, 0, angle, 0, k)
  if (y < 0.3 && j !== 26) {
    const size = [13, 9, 10, 7, 23, 4, 12, 8].includes(j) ? 4.5 : 2.913
    g.part('felt', '#3d1c23', 0, 0.091, 0, size, size, 0.1, 'shade', -H)
  }
  if (j === 15) fn(g, vm.s.theme)
  else if (j === 26) {
    const lift = Math.max(0, (vm.e.scClearance(-z, 1) + 5.71 - y) / k - 3.68)
    fn(g, 0, vm.s.theme === 3, lift)
  } else fn(g)
  if (y > 4 && j !== 15) {
    g.part('pipe', '#8e6335', 0, 4.12, -0.14, 0.085, 6.981, 0.087, 'brass')
    g.part('loop', brass, 0, 1.35, 0, 0.419, 0.547, 0.663, 'brass')
  }
  g.pop()
}
function behind(g, kitchen) {
  place(g, 0, -0.55, 9.233, 0, 1.253, kitchen ? cookware : plates, kitchen ? true : 6, jade)
  place(g, 1.666, -0.55, 14.315, -0.93, 1.173, kitchen ? bundle : preserve)
  place(g, 8.74, -0.55, 9.734, 0.738, 1.411, kitchen ? books : bundle)
  place(g, -4.019, -0.55, 7.443, 1.172, 1.362, kitchen ? plates : orchard)
  place(g, -0.791, -0.55, 11.311, 0.121, 1.418, bundle)
  if (!kitchen) {
    place(g, 1.204, -0.49, 14.33, 0.047, 1.032, bunting)
    place(g, -3.417, -0.55, 12.747, -0.16, 1.259, crate)
    place(g, 3.419, -0.55, 14.17, -0.63, 1.265, crate)
    place(g, -1.643, -0.55, 7.047, -0.51, 0.903, orchard, 'pear')
  }
}
export function habitat(world, kit, vm) {
  const { s, a } = vm,
    theme = s.theme
  world.userData.lastClerestory =
    s.level === 2 ? -7.588 - 21 * Math.floor((s.finishS - 10.5) / 21) : 0
  if (s.level > 4) return seasonalHabitat(world, kit, vm)
  vm.e.prepareScenery(s.theme, s.level, s.finishS, kit.low)
  const root = new R.Group()
  world.add(root)
  const rand = random(17643 + theme)
  const stride = 21
  const g = batch(root, kit, { name: 'Course ' + s.level + ' / still life', fixed: true })
  for (let from = -42; from < s.finishS + 47; from += stride) {
    const to = from + stride,
      id = Math.floor(from / stride) + 4
    if (theme < 2) {
      if (theme === 0) {
        if (from >= 21 || to <= -21) counter(g, false, from, to)
        else courtyard(g, from, to, rand)
      } else {
        copperCounter(g, from, to)
        cabinets(g, from + 5.25, id * 2, rand)
        cabinets(g, from + 15.75, id * 2 + 1, rand)
        if (from === 0 || from === 63 || from === 105) copperRow(g, from + 8.411, -1, rand)
        if (from === 21 || from === 84) copperRow(g, from + 9.638, 1, rand)
        if (from === 0) place(g, -5.06, -0.082, -9.82, 0.12, 1, stew)
        if (from === 21) place(g, 4.899, -0.046, -25.89, 0.12, 0.94, stew)
        if (from === 105) place(g, -3.748, -0.082, -114.773, 0.12, 0.87, stew)
        if (to === 0) backwall(g, -17, -1, rand)
        if (s.finishS + 17 >= from && s.finishS + 17 < to) backwall(g, s.finishS + 17, 1, rand)
      }
      if (from === 0 && theme === 1) welcome(g, true)
      if (to === 0 && theme === 1) behind(g, true)
      for (let i = 0; i < s.pieces; i++) {
        const mid = (a.deck.a[i] + a.deck.b[i]) * 0.5
        if (mid >= from && mid < to) base(g, vm, i)
      }
      if (theme === 0) {
        marketSide(g, from + 5.25, id * 2, rand)
        marketSide(g, from + 15.75, id * 2 + 1, rand)
      }
      crumbs(g, vm, from, to, rand)
    } else {
      const scenery = theme === 2 ? cupboard : skyMass
      scenery(g, from + 5.25, id * 2, rand)
      scenery(g, from + 15.75, id * 2 + 1, rand)
      if (theme === 2) {
        dome(g, from + 11.426, rand, vm.e.scClearance(from + 11.426, 0.68))
        clockAnchors(g, from, to, vm)
      }
      for (let i = 0; i < s.pieces; i++) {
        const mid = (a.deck.a[i] + a.deck.b[i]) * 0.5
        if (mid >= from && mid < to) (theme === 2 ? clockRoad : skyPiers)(g, vm, i)
      }
      if (to === 0 && theme === 2) {
        place(g, -6.363, -1.24, 8.414, 0.45, 1.328, pantryPieces[24])
        place(g, 6.436, -0.453, 10.156, 2.341, 1.861, pantryPieces[17])
        place(g, 4.797, 6.48, 1.63, 0.213, 1.213, lamp, 2)
      }
      if (to === 0 && theme === 3) {
        place(g, -6.122, -1.037, 8.123, 0.737, 1.173, skyPieces[22])
        place(g, 11.27, -1.187, 12.837, 2.342, 1.538, skyPieces[21])
      }
    }
    g.shadow(false)
    submitScenery(g, vm, vm.e.furnishBay(from / stride))
    g.shadow(true)
    for (let i = 0; i < s.scenery; i++)
      if (a.decor.s[i] >= from && a.decor.s[i] < to) decorate(g, vm, i)
  }
  if (theme === 3) bakery(g, vm)
  g.flush()
  const animate = batch(root, kit, { name: 'Moving scenery' })
  const lights = theme === 2 || theme === 1 ? firelight(root, vm) : null
  const stream = visibility(g.group, vm)
  function draw(t, camera, quality) {
    kit.breeze.value = t
    stream.draw(camera, quality, world.fog?.far ?? 45)
    lights?.(t)
    if (theme >= 1) {
      animate.begin()
      if (theme === 1) cookery(animate, t, vm)
      else if (theme === 2) {
        mechanisms(animate, vm, t)
        bells(animate, vm, t)
      } else windmills(animate, vm, t)
      animate.flush()
    }
  }
  return {
    draw,
    dispose() {
      g.dispose()
      animate.dispose()
      root.removeFromParent()
    },
  }
}
