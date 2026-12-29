import * as R from '@veyra-lang/engine/render'
import { random } from './kit.mjs'
import { paintBox } from './archipelago-craft.mjs'
import { terrain, tidePaint, road, tides } from './archipelago-sea.mjs'
import { buildStory, shoals } from './archipelago-stories.mjs'

const H = Math.PI / 2
const { sin, cos } = Math
const butter = 0xffce44,
  cream = 0xfff0cc,
  scarlet = 0xff4630,
  sea = 0x125268

function dock(art, closed) {
  art.drum(0x7d4634, 0, -0.039, 0, 3.54, 0.063, 3.54)
  art.drum(closed ? 0x9d9bab : 0xffbd4d, 0, -0.031, 0, 3.41, 0.051, 3.41)
  art.drum(closed ? 0x647284 : sea, 0, -0.018, 0, 3.11, 0.031, 3.11)
  art.drum(closed ? 0xabb9c5 : 0xffe6a0, 0, -0.012, 0, 2.77, 0.024, 2.77)
}

function station(art, side, z, closed, chosen, daily, t) {
  const x = side * 1.86
  const flag = closed ? 0x8d99a7 : chosen ? scarlet : daily ? butter : 0x26caac
  const twirl = 0.067 * sin(t * 3 + x)
  art.drum(0x51304c, x, -0.416, z, 0.371, 0.923, 0.371)
  art.drum(closed ? 0x92a9ba : butter, x, 0.045, z, 0.413, 0.148, 0.413)
  art.rod(sea, x, 0.102, z, x, 1.52, z, 0.109)
  art.ball(closed ? 0xbcc5c6 : butter, x, 1.57, z, 0.251)
  art.push(x, 1.103, z, 0, (side < 0 ? Math.PI : 0) - 0.204 + twirl, side * twirl)
  art.pen('flag', flag, 0, 0, 0, 0.933, 0.691, 0.08)
  if (!closed) art.light('star', cream, 0.33, 0, side * 0.048, 0.34, 0.34, 0.021)
  art.pop()
  if (daily) {
    const y = 2.334 + 0.106 * sin(t * 2.7)
    art.drum(0x682929, x, y, z, 1.294, 0.169, 1.294, 0.904)
    art.light('hoop', cream, x, y, z + 0.016, 1.336, 1.337, 1.384, -0.666)
    art.light(
      'star',
      butter,
      x,
      y + 0.109,
      z + 0.155,
      1.048,
      1.048,
      0.137,
      -0.666,
      0.167 * sin(t),
      t * 0.34,
    )
    art.light('glint', cream, x - 0.261, y + 0.217, z + 0.22, 0.307, 0.307, 0.041)
  }
  if (chosen) {
    const d = 3.595 + 0.116 * cos(t * 3.1)
    art.ring(0x853426, 0, 0.025, 0, 3.739, 3.739, 1.023, H)
    art.light('hoop', 0xffec6a, 0, 0.093, 0, d, d, 0.741, H)
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944 + t * 1.194
      art.light(
        'glint',
        cream,
        1.674 * cos(a),
        0.173,
        1.673 * sin(a),
        0.364,
        0.422,
        0.093,
        -0.666,
        0,
        a,
      )
    }
  }
}

function fanfare(g, phase) {
  const fade = Math.min(1, phase * 9, (1 - phase) * 4)
  for (let k = 0; k < 37; k++) {
    const a = 2.39996 * k
    const radius = (1.61 + phase * (2.34 + 0.77 * cos(k))) * (0.953 + 0.23 * cos(a))
    const y = 0.42 + phase * (10.3 + 3.86 * cos(4.756 * k) - 10.74 * phase)
    g.light(
      k % 3 ? 'box' : 'star',
      [0xffd937, 0xff653e, 0x5ffef9, 0xfff4db][k % 4],
      radius * cos(a),
      y,
      radius * sin(a),
      0.128 * fade,
      0.326 * fade,
      0.059 * fade,
      phase * 9.1,
      a,
      phase * 7.23 + k,
    )
  }
}

export function makeCoast(scene, vm, seed) {
  const root = new R.Group()
  root.name = 'The four seas'
  scene.add(root)
  const kit = paintBox()
  const fixed = kit.artist(root, 'Island works', true)
  const foot = kit.artist(root, 'Rolling contact')
  const live = kit.artist(root, 'The fairground')
  const landPaint = new R.Diffuse({ vertexColors: true })
  const water = tidePaint()
  const sun = new R.Sun(0xffedc4, 3.13)
  const fill = new R.Sun(0xb9d7ff, 0.93)
  const sky = new R.Hemisphere(0xd5ecff, 0xffd09e, 1.693)
  root.add(sun, fill, sky)
  sun.castShadow = true
  sun.position.set(-49, 69, 32)
  fill.position.set(0.84, 1.06, -0.93)
  sun.shadow.radius = 1.42
  sun.shadow.bias = -0.0002
  sun.shadow.normalBias = 0.021
  const surfaces = [],
    events = []
  const docks = vm.a.dock
  let open, seaIndex
  function mount(geo, name, paint = landPaint) {
    const mesh = new R.Mesh(geo, paint)
    mesh.name = name
    mesh.castShadow = paint === landPaint
    mesh.receiveShadow = true
    root.add(mesh)
    surfaces.push(mesh)
  }
  function clear() {
    events.length = 0
    for (const mesh of surfaces) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    surfaces.length = 0
  }
  function build(chapter, unlocked, camera) {
    clear()
    open = unlocked
    seaIndex = chapter
    fixed.begin()
    const { sea, land } = terrain(vm, chapter, open, kit, camera)
    mount(sea, 'Moonlit water', water.material)
    mount(land, 'Scalloped shores')
    mount(road(fixed, vm, open, chapter), 'Sugarwood viaduct')
    water.glow.value.set(tides[chapter][2])
    water.reflection.value
      .set([0x4acac7, 0xffc15c, 0xff8676, 0x5243b1, 0xff977f][chapter])
      .multiplyScalar([0.361, 0.364, 0.594, 0.42, 0.52][chapter])
    water.stem.value = chapter * 6.451
    sun.position.set(
      ...[
        [-49, 69, 32],
        [47, 74, 26],
        [-64, 46, 16],
        [-58, 63, 38],
        [-55, 42, -25],
      ][chapter],
    )
    sun.color.set(tides[chapter][5])
    sky.color.set(tides[chapter][6])
    sun.intensity = [3.09, 2.911, 3.713, 2.678, 3.614][chapter]
    fill.intensity = [0.884, 1.128, 1.215, 1.256, 1.19][chapter]
    const half = 6 + Math.hypot(camera.right, camera.top / Math.sin(vm.s.slope))
    Object.assign(sun.shadow.camera, {
      left: -half,
      right: half,
      top: half,
      bottom: -half,
      near: 0.1,
      far: 240,
    })
    sun.shadow.camera.updateProjectionMatrix()
    for (let i = 0; i < 10; i++) {
      const side = docks.side[i]
      const x = docks.x[i],
        y = docks.y[i],
        z = docks.z[i]
      const rng = random(seed + chapter * 642 + i * 277)
      fixed.lock(i >= open)
      fixed.push(x, y, z)
      dock(fixed, i >= open)
      const act = buildStory(fixed, i, chapter, side, rng, vm)
      events.push(act)
      fixed.pop()
    }
    fixed.lock(false)
    fixed.flush()
  }
  function animate({ time, selected, spotlight, pressure, arrival }) {
    water.clock.value = time % 2048
    sun.shadow.mapSize.setScalar(pressure > 0 ? 1024 : 2048)
    live.begin()
    for (let i = 0; i < 10; i++) {
      live.push(docks.x[i], docks.y[i], docks.z[i])
      live.lock(i >= open)
      events[i]?.(live, time, pressure)
      live.lock(false)
      station(live, docks.mast[i], docks.bow[i], i >= open, i === selected, i === spotlight, time)
      if (i === selected && arrival >= 0 && i < open) fanfare(live, arrival)
      live.pop()
    }
    shoals(live, vm, seaIndex, time, pressure)
    live.flush()
  }
  function contact(point) {
    foot.begin()
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)) {
      foot.shade(point.x, point.y + 0.024, point.z, 1.228 * vm.s.size, 0.764 * vm.s.size)
    }
    foot.flush()
  }
  function dispose() {
    clear()
    fixed.dispose()
    foot.dispose()
    live.dispose()
    root.removeFromParent()
    sun.shadow.dispose()
    landPaint.dispose()
    water.material.dispose()
    kit.dispose()
  }
  return { build, animate, contact, dispose }
}
