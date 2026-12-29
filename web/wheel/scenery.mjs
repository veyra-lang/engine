import * as R from '@veyra-lang/engine/render'
import { batch } from './kit.mjs'
import { visibility } from './visible.mjs'
import { stamp } from './scenic-kit.mjs'
import { scenicArt } from './scenic-art.mjs'

// The index order matches SC_ and SM_ in scenery.vey.
export const scenicShapes = [
  'block',
  'pillow',
  'puff',
  'bead',
  'drop',
  'bar',
  'pipe',
  'taper',
  'cone',
  'dome',
  'ring',
  'rim',
  'loop',
  'arch',
  'rock',
  'chip',
  'moon',
  'gear',
  'flag',
  'felt',
  'leaf',
  'outcrop',
  'dish',
  'box',
  'bloomBerry',
  'sail',
  'hull',
  'fold',
  'fin',
  'scallop',
  'spire',
  'star',
  'reed',
  'scRoof',
  'ribbon',
  'frost',
  'beam',
  'manta',
  'wing',
  'puffPetal',
  'canopy',
  'herb',
  'vine',
  'cord',
  'tongue',
]
export const scenicFinishes = [
  'matte',
  'light',
  'brass',
  'botanical',
  'pot',
  'stone',
  'tile',
  'sweet',
  'bark',
  'shade',
  'cloth',
  'cloud',
  'pearl',
  'berryPips',
  'stained',
  'harbor',
  'signal',
  'candy',
  'reef',
  'aurora',
  'festival',
  'sugarWheel',
  'skylight',
  'foam',
  'lantern',
  'clockwork',
  'scIce',
  'steam',
  'marketFloor',
  'copperFloor',
  'planetFloor',
  'paperFloor',
  'blown',
  'fern',
  'candyFloss',
  'nightMetal',
  'beam',
  'parchment',
  'raySkin',
  'starChart',
  'wick',
  'blaze',
  'corona',
  'stardust',
  'dial',
  'daylight',
  'braid',
]

export function submitScenery(g, vm, count) {
  if (vm.s.scenicFault) throw Error('Scenery command limit exceeded')
  const { kind, tone, x, y, z, w, h, d, rx, ry, rz, finish } = vm.a.scenic
  for (let i = 0; i < count; i++) {
    const k = kind[i]
    if (k === -1) g.push(x[i], y[i], z[i], rx[i], ry[i], rz[i], w[i])
    else if (k === -2) g.pop()
    else if (k === -4) stamp(g, vm.a.scenic, i)
    else if (k === -3)
      g.line(tone[i], x[i], y[i], z[i], w[i], h[i], d[i], rx[i], scenicFinishes[finish[i]])
    else
      g.part(
        scenicShapes[k],
        tone[i],
        x[i],
        y[i],
        z[i],
        w[i],
        h[i],
        d[i],
        scenicFinishes[finish[i]],
        rx[i],
        ry[i],
        rz[i],
      )
  }
}

export function seasonalHabitat(world, kit, vm) {
  const { e, s } = vm
  const root = new R.Group()
  const clock = scenicArt(kit)
  const still = batch(root, kit, {
    name: 'Course ' + s.level + ' / still life',
    fixed: true,
    cast: false,
  })
  const moving = batch(root, kit, { name: 'Moving scenery', cast: false })
  const lamps = Array.from({ length: 2 }, () => new R.PointLight(0xffcd6b, 0, 14, 1.79))
  root.add(...lamps)
  function dispose() {
    still.dispose()
    moving.dispose()
    root.removeFromParent()
  }
  try {
    e.prepareScenery(s.theme, s.level, s.finishS, kit.low)
    for (let bay = -2; bay * 21 < s.finishS + 47; bay++)
      submitScenery(still, vm, e.scenerySector(bay))
    submitScenery(still, vm, e.scenicSupports(false, 0, 0))
    still.flush()
    const cull = visibility(still.group, vm)
    world.add(root)
    function draw(time, camera, quality) {
      kit.breeze.value = clock.value = time
      // Moving landmarks belong to the scene. The lightweight preset can
      // simplify them, while automatic load changes only adjust sampling.
      const lightweight = quality.mode === 'fast'
      const detail = lightweight ? 5 : 0
      const count = lightweight ? 0 : e.scenicLights(time, s.cs, quality.pressure),
        points = vm.a.scenicLamp
      for (let j = 0; j < lamps.length; j++) {
        const lamp = lamps[j]
        lamp.visible = j < count
        if (!lamp.visible) continue
        lamp.position.set(points.x[j], points.y[j], points.z[j])
        lamp.color.set(points.tint[j])
        lamp.intensity = points.power[j]
        lamp.distance = points.reach[j]
      }
      cull.draw(camera, quality, world.fog?.far ?? 45)
      moving.begin()
      submitScenery(moving, vm, e.animateScenery(time, s.cs, detail))
      submitScenery(moving, vm, e.scenicSupports(true, s.cs, detail))
      moving.flush()
    }
    return { draw, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
