// All models are built locally. The board, parcel positions and motion
// come from the same Veyra VM used by the headless playtest.
import * as R from '@veyra-lang/engine/render'
const tau = Math.PI * 2
const ink = 0x13263c,
  steel = 0x49667b,
  cream = 0xfff0cc,
  amber = 0xffb229,
  red = 0xff5546,
  green = 0x44ffc5
const xOf = cell => (cell % 13) - 6
const zOf = cell => Math.floor(cell / 13) - 4
const lookup = { 1: Math.PI / 2, '-1': -Math.PI / 2, 13: 0, '-13': Math.PI }
export function harbour(sim) {
  const camera = new R.Orthographic(-8, 8, 5, -5, 0.1, 80)
  camera.position.set(0, 23, 15)
  camera.lookAt(0, 0, 0)
  const scene = new R.Scene()
  const clear = 0x102f48
  scene.background = new R.RGB(clear)
  const light = new R.Sun(0xffdfab, 2.5)
  light.position.set(-11, 16, -7)
  light.castShadow = true
  light.shadow.mapSize.set(1536, 1536)
  light.shadow.camera = new R.Orthographic(-12, 12, 10, -10, 0.5, 45)
  light.shadow.normalBias = 0.01
  light.shadow.bias = -0.00023
  light.shadow.radius = 1.1
  const back = new R.Sun(0xb7cfff, 1.15)
  back.position.set(3, 5, 7)
  scene.add(light, back, new R.Hemisphere(0xc2d2ff, 0x649cd7, 1.6))
  const cube = R.box(),
    drum = R.cylinder(0.5, 0.5, 1, 20),
    ring = R.ring(0.43, 0.5, 36).rotateX(-Math.PI / 2)
  const ball = R.sphere(0.5, 14, 8),
    round = R.cylinder(0.5, 0.5, 1, 16).rotateZ(Math.PI / 2)
  const diamond = R.icosahedron(0.5, 0)
  const groups = [],
    colors = new Map()
  const material = (c, flat) => {
    const key = c + (flat ? 'f' : 'd')
    if (!colors.has(key))
      colors.set(key, flat ? new R.Flat({ color: c }) : new R.Diffuse({ color: c }))
    return colors.get(key)
  }
  function place(parent, shape, color, x, y, z, w, h, d, lit = false, rotation = 0) {
    const mesh = new R.Mesh(shape, material(color, lit))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.rotation.y = rotation
    mesh.castShadow = !lit && h > 0.04
    mesh.receiveShadow = !lit
    parent.add(mesh)
    return mesh
  }
  function box(parent, ...a) {
    return place(parent, cube, ...a)
  }
  function part(parent, x, y, z) {
    const g = new R.Group()
    parent.add(g)
    g.position.set(x, y, z)
    return g
  }
  function batch(source) {
    const packed = R.batchMeshes(source, { mergeColors: true })
    groups.push(packed)
    scene.add(packed.group)
    return packed.group
  }
  const land = new R.Group()
  // Water and mooring lights surround a raised cargo quay.
  box(land, clear, 0, -0.71, 0, 65, 0.15, 60, true)
  let seed = 90
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let j = 0; j < 1150; j++) {
    const x = random() * 36 - 18,
      z = random() * 20 - 10
    if (Math.abs(x) < 6.65 && Math.abs(z) < 4.65) continue
    box(
      land,
      [0x16405a, 0x194660, 0x143851, 0x20526b][j % 4],
      x,
      -0.62,
      z,
      0.08 + random() * 0.63,
      0.012,
      0.02 + random() * 0.044,
      true,
    )
  }
  const bollard = (x, z) => {
    place(land, drum, ink, x, 0.08, z, 0.18, 0.26, 0.18)
    place(land, drum, cream, x, 0.2, z, 0.21, 0.055, 0.21)
  }
  box(land, 0x1a3045, 0, -0.4, 0, 13.45, 0.73, 9.46)
  box(land, 0x66809a, 0, -0.19, 0, 13.4, 0.16, 9.4)
  for (let i = -6; i <= 6; i++) {
    for (const side of [-1, 1]) {
      box(land, ink, i, -0.09, 4.61 * side, 0.96, 0.18, 0.15)
      box(land, i % 2 === 0 ? 0xf9b447 : cream, i, -0.02, 4.61 * side, 0.66, 0.065, 0.16)
      if (i % 3 === 0) bollard(i + 0.21, 4.59 * side)
      if (i % 2 === 0) box(land, 0x52cbcd, i, -0.31, 4.75 * side, 0.19, 0.11, 0.045, true)
    }
  }
  for (const s of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      box(land, ink, 6.62 * s, -0.1, i, 0.14, 0.18, 0.94)
      box(land, 0xefa533, 6.62 * s, -0.018, i, 0.15, 0.08, 0.53)
      if (i % 2 === 0) bollard(6.57 * s, i + 0.21)
    }
  }
  function container(x, z, n) {
    const paint = [0xe68745, 0x428395, 0xad4e44, 0x276176, 0x4d6787][(n * 13 + (n >> 2)) % 5]
    const h = n % 4 === 2 ? 0.78 : 0.62
    const shell = part(land, x, 0, z)
    box(shell, ink, 0, 0.07, 0, 0.96, 0.12, 0.96)
    box(shell, paint, 0, h / 2 + 0.06, 0, 0.91, h, 0.91)
    box(shell, ink, 0, h + 0.066, 0, 0.81, 0.025, 0.81)
    box(shell, paint, 0, h + 0.083, 0, 0.77, 0.03, 0.77)
    for (let j = -2; j <= 2; j++) {
      box(shell, paint, j * 0.14, h + 0.1, 0, 0.068, 0.04, 0.73)
      box(shell, paint, j * 0.14, h / 2 + 0.06, 0.459, 0.067, h * 0.77, 0.035)
    }
    for (const i of [-1, 1]) {
      box(shell, steel, 0.42 * i, h / 2 + 0.07, 0.447, 0.045, h, 0.05)
      for (const s of [-1, 1])
        box(shell, 0xb6b09d, 0.393 * i, h + 0.084, 0.397 * s, 0.085, 0.052, 0.08)
    }
    if (n % 3 === 0) {
      box(shell, cream, -0.18, h + 0.13, 0.23, 0.29, 0.035, 0.145)
      box(shell, ink, -0.2, h + 0.151, 0.23, 0.16, 0.01, 0.033)
    }
  }
  const grid = sim.vm.arrays.nvCost
  for (let i = 0; i < 117; i++) {
    const x = xOf(i),
      z = zOf(i)
    const c = [0x496884, 0x4c6b88, 0x456480, 0x486780, 0x496581][Math.floor(random() * 5)]
    box(land, c, x, -0.066, z, 0.977, 0.13, 0.977)
    if (!grid[i]) container(x, z, i)
    else {
      box(land, 0x7790a3, x - 0.399, 0.006, z - 0.396, 0.083, 0.012, 0.025)
      box(land, 0x7790a3, x - 0.428, 0.006, z - 0.368, 0.025, 0.012, 0.08)
      if ((i * 73) % 17 === 0)
        for (let j = 0; j < 5; j++)
          box(land, 0x2d485e, x + 0.32, 0.007, z - 0.3 + j * 0.08, 0.16, 0.015, 0.035)
    }
  }
  // A pair of lit cargo tugs and cranes put the board in a working port.
  function tug(x, z, color, length) {
    const p = part(land, x, -0.39, z)
    p.scale.setScalar(length)
    box(p, ink, 0, -0.065, 0, 1.42, 0.4, 4.65)
    box(p, color, 0, 0.1, 0, 1.31, 0.29, 4.5)
    box(p, cream, 0, 0.26, 0, 1.26, 0.075, 4.43)
    box(p, steel, 0, 0.31, 0.8, 1.14, 0.12, 2.6)
    for (let i = 0; i < 3; i++) {
      box(p, [0xaf4940, 0xc78d4e, 0x33758d][i], 0, 0.5, 0.08 + i * 0.78, 1.05, 0.35, 0.72)
      for (let j = -3; j <= 3; j++) box(p, ink, j * 0.13, 0.69, 0.08 + i * 0.78, 0.017, 0.02, 0.66)
    }
    box(p, cream, 0, 0.55, -1.12, 1.04, 0.61, 1.12)
    box(p, ink, 0, 0.77, -1.12, 1.11, 0.19, 1.17)
    for (let j = -2; j <= 2; j++) box(p, 0xffcd7a, j * 0.212, 0.78, -0.519, 0.15, 0.1, 0.04, true)
    box(p, color, 0, 0.91, -1.12, 1.2, 0.11, 1.26)
    place(p, drum, ink, 0, 1.17, -1.38, 0.28, 0.47, 0.28)
    place(p, drum, red, 0, 1.32, -1.38, 0.29, 0.12, 0.29, true)
    for (const s of [-1, 1])
      for (let j = -2; j <= 2; j++)
        place(p, round, ink, s * 0.685, 0.22, j * 0.875, 0.16, 0.37, 0.37)
    for (let j = 0; j < 5; j++)
      box(
        p,
        0x9a7d54,
        0.4 * (j % 2) - 0.2,
        -0.191,
        2.68 + j * 0.15,
        0.42 + random() * 0.5,
        0.01,
        0.064,
        true,
      )
  }
  tug(-8.1, 1.3, 0xde7e40, 0.96)
  tug(8.12, -2, 0x1a7588, 1)
  function crane(x, z, side) {
    const g = part(land, x, -0.1, z)
    box(g, ink, 0, -0.3, 0, 2.4, 0.74, 3.1)
    box(g, steel, 0, 0.06, 0, 2.32, 0.1, 3)
    place(g, drum, ink, 0, 0.29, 0, 1.18, 0.49, 1.18)
    for (const j of [-1, 1]) {
      box(g, 0xd98c36, 0, 1.23, j * 0.34, 0.4, 1.55, 0.15)
      box(g, amber, side * 0.95, 2.04, j * 0.38, 3.4, 0.2, 0.115)
      for (let k = 0; k < 7; k++)
        box(g, 0xffd281, side * (k * 0.43 - 0.46), 2.2, j * 0.34, 0.12, 0.13, 0.12)
    }
    for (let k = 0; k < 8; k++)
      box(g, 0xd18c3f, side * (k * 0.42 - 0.53), 2.02, 0, 0.15, 0.12, 0.76)
    box(g, amber, 0, 1.67, 0, 1.05, 0.64, 0.87)
    box(g, ink, 0, 1.77, 0, 1.09, 0.21, 0.93)
    box(g, 0xffdea2, 0, 1.78, 0.48, 0.83, 0.11, 0.04, true)
    box(g, ink, 2.45 * side, 1.48, 0, 0.036, 1.1, 0.036)
    place(g, drum, amber, 2.45 * side, 0.86, 0, 0.16, 0.21, 0.16)
  }
  crane(-10.2, -3, -1)
  crane(10.32, 2.82, 1)
  const dock = part(land, 6, 0.01, -4)
  box(dock, 0x186a68, 0, 0.005, 0, 0.96, 0.03, 0.96)
  for (const i of [-1, 1]) {
    box(dock, green, i * 0.425, 0.024, 0, 0.05, 0.025, 0.89, true)
    box(dock, green, 0, 0.024, i * 0.425, 0.89, 0.025, 0.05, true)
    box(dock, green, 0.035, 0.024, i * 0.103, 0.35, 0.034, 0.097, true, i * 0.698)
    place(dock, drum, ink, 0.422, 0.2, i * 0.426, 0.075, 0.45, 0.075)
    place(dock, ball, green, 0.422, 0.46, i * 0.426, 0.116, 0.12, 0.116, true)
  }
  batch(land)
  function actor(player) {
    const g = new R.Group()
    const accent = player ? 0x38c9ff : red
    if (player) {
      box(g, ink, 0, 0.17, 0, 0.54, 0.24, 0.74)
      box(g, 0x22aee5, 0, 0.34, 0.04, 0.58, 0.27, 0.67)
      box(g, cream, 0, 0.455, 0.142, 0.52, 0.21, 0.386)
      box(g, 0x144259, 0, 0.51, 0.159, 0.535, 0.13, 0.394)
      box(g, cream, 0, 0.607, 0.143, 0.56, 0.082, 0.412)
      box(g, 0x38d9ff, 0, 0.681, 0.142, 0.27, 0.077, 0.11, true)
      box(g, ink, 0, 0.491, -0.195, 0.47, 0.09, 0.29)
      box(g, cream, 0, 0.497, -0.196, 0.337, 0.142, 0.21)
      for (const j of [-1, 1]) {
        for (const h of [-1, 1]) {
          place(g, round, ink, j * 0.271, 0.175, h * 0.241, 0.136, 0.328, 0.328)
          place(g, round, 0xcad6dc, j * 0.341, 0.175, h * 0.241, 0.035, 0.15, 0.15)
        }
        box(g, 0x8aeaff, j * 0.19, 0.319, 0.389, 0.146, 0.11, 0.035, true)
        box(g, 0xf8654b, j * 0.19, 0.311, -0.306, 0.118, 0.097, 0.035, true)
      }
    } else {
      place(g, ball, 0xc23a39, 0, 0.54, 0, 0.59, 0.45, 0.59)
      place(g, drum, ink, 0, 0.55, 0, 0.591, 0.146, 0.591)
      place(g, ball, 0xffcbc0, 0, 0.557, 0.298, 0.153, 0.13, 0.064, true)
      box(g, red, 0, 0.72, 0, 0.31, 0.09, 0.19, true)
      for (let k = 0; k < 4; k++) {
        const ang = ((k + 0.5) * Math.PI) / 2
        const x = 0.316 * Math.cos(ang),
          z = 0.316 * Math.sin(ang)
        box(g, ink, x / 2, 0.55, z / 2, 0.498, 0.074, 0.064, false, -ang)
        place(g, drum, ink, x, 0.565, z, 0.29, 0.066, 0.29)
        place(g, ring, red, x, 0.607, z, 0.26, 0.026, 0.26, true)
        place(g, drum, red, x, 0.613, z, 0.084, 0.04, 0.084, true)
      }
    }
    place(g, ring, accent, 0, 0.028, 0, 0.862, 0.8, 0.862, true)
    return batch(g)
  }
  const actors = [actor(true), actor(false), actor(false)]
  const parcels = [],
    marks = []
  for (let i = 0; i < 3; i++) {
    const g = new R.Group()
    const q = sim.vm.arrays['ec_parcel.cell'][i + 3]
    box(g, 0xe38417, 0, 0.21, 0, 0.506, 0.418, 0.475)
    box(g, amber, 0, 0.417, 0, 0.535, 0.09, 0.505)
    box(g, 0xffe095, 0, 0.459, 0, 0.095, 0.032, 0.519, true)
    box(g, 0xffe095, 0, 0.462, 0, 0.534, 0.036, 0.076, true)
    box(g, cream, 0, 0.214, 0.239, 0.092, 0.41, 0.022)
    place(g, diamond, 0xffc645, 0, 0.72, 0, 0.18, 0.28, 0.18, true)
    const parcel = batch(g)
    parcel.position.set(xOf(q), 0.012, zOf(q))
    parcels.push(parcel)
    marks.push(place(scene, ring, amber, xOf(q), 0.016, zOf(q), 0.86, 0.5, 0.86, true))
  }
  const target = place(scene, ring, 0xbcefff, 0, 0.031, 0, 0.705, 0.5, 0.705, true)
  const hover = place(scene, ring, 0xffefc7, 0, 0.026, 0, 0.58, 0.5, 0.58, true)
  hover.visible = false
  const cast = new R.Raycaster(),
    floor = new R.Plane(new R.Vec3(0, 1, 0), 0),
    point = new R.Vec3()
  let portrait = false
  return {
    scene,
    camera,
    get portrait() {
      return portrait
    },
    resize(width, height) {
      const aspect = width / height
      portrait = aspect < 0.92
      if (portrait) camera.position.set(-12, 28, 0)
      else camera.position.set(0, 23, 15)
      camera.lookAt(0, 0, 0)
      const half = portrait
        ? Math.max((6.49 * height) / Math.max(height - 102, height * 0.8), 4.95 / aspect)
        : Math.max(height < 390 ? 4.46 : 4.79, 7.12 / aspect)
      camera.left = -half * aspect
      camera.right = -camera.left
      camera.bottom = -half
      camera.top = half
      camera.updateProjectionMatrix()
    },
    tile(x, y) {
      cast.setFromCamera({ x: x * 2 - 1, y: 1 - 2 * y }, camera)
      if (!cast.ray.intersectPlane(floor, point)) return -1
      const i = Math.round(point.x) + 6,
        j = Math.round(point.z) + 4
      return i >= 0 && j >= 0 && i < 13 && j < 9 && grid[13 * j + i] ? 13 * j + i : -1
    },
    hover(tile) {
      hover.visible = tile >= 0
      if (tile >= 0) hover.position.set(xOf(tile), 0.026, zOf(tile))
    },
    pose(tick, idle = 0) {
      const a = sim.vm.arrays
      const active = sim.result === 'running'
      const route = sim.state.route
      const now = tick / 20 + idle
      target.visible = active && route !== sim.state.place
      target.position.set(xOf(route), 0.031, zOf(route))
      actors.forEach((actor, i) => {
        const from = a['ec_rover.from'][i],
          to = a['ec_rover.cell'][i]
        const elapsed = tick - a['ec_rover.since'][i]
        const fraction = active ? Math.max(0, Math.min(1, elapsed / (i === 0 ? 6 : 12))) : 1
        const k = fraction * fraction * (3 - 2 * fraction)
        actor.position.set(
          xOf(from) + (xOf(to) - xOf(from)) * k,
          i ? 0.034 * Math.sin(5 * now + i) : 0,
          zOf(from) + (zOf(to) - zOf(from)) * k,
        )
        actor.rotation.y = lookup[a['ec_rover.direction'][i]]
      })
      parcels.forEach((item, i) => {
        item.visible = marks[i].visible = a['ec_parcel.picked'][i + 3] === 0
        item.position.y = 0.045 + 0.033 * Math.cos(3.2 * now + i)
        item.rotation.y = 0.22 * Math.sin(1.9 * now + i)
      })
    },
    dispose() {
      for (const group of groups) group.dispose()
      for (const resource of [
        cube,
        drum,
        ring,
        ball,
        round,
        diamond,
        ...colors.values(),
        light.shadow,
      ])
        resource.dispose()
      cast.clearIndex()
      scene.clear()
    },
  }
}
