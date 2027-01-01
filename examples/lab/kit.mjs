import * as R from '@veyra-lang/engine/render'
export function workshop(
  scene,
  {
    background = 0x183043,
    distance = 7,
    sunlight = 2.8,
    sky = 0xfaf0da,
    ground = 0xb2b5cd,
    direction = [-5, 9, 5],
    ambient = 1.5,
  } = {},
) {
  const resources = new Set(),
    pool = new Map(),
    batches = []
  const keep = value => {
    resources.add(value)
    return value
  }
  scene.background = new R.RGB(background)
  const sun = new R.Sun(0xffebd1, sunlight)
  sun.position.fromArray(direction)
  sun.castShadow = true
  const d = distance
  sun.shadow.camera = new R.Orthographic(-d, d, d, -d, 0.05, 90)
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.normalBias = 0.006
  sun.shadow.bias = -0.0001
  sun.shadow.radius = 1.42
  keep(sun.shadow)
  scene.add(sun, new R.Hemisphere(sky, ground, ambient))
  const cube = keep(R.box()),
    cylinder = keep(R.cylinder(0.5, 0.5, 1, 22)),
    round = keep(R.cylinder(0.5, 0.5, 1, 26).rotateZ(Math.PI / 2))
  const ball = keep(R.sphere(0.5, 36, 20))
  function color(c, lit) {
    if (c instanceof R.Paint) return c
    const key = c + (lit ? 'light' : 'matte')
    if (!pool.has(key))
      pool.set(key, keep(lit ? new R.Flat({ color: c }) : new R.Diffuse({ color: c })))
    return pool.get(key)
  }
  function make(parent, shape, c, x, y, z, w, h, l, lit = false) {
    const mesh = new R.Mesh(shape, color(c, lit))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, l)
    mesh.castShadow = mesh.receiveShadow = !lit
    parent.add(mesh)
    return mesh
  }
  function group(parent, x = 0, y = 0, z = 0) {
    const p = new R.Group()
    p.position.set(x, y, z)
    parent.add(p)
    return p
  }
  function batch(parent, source) {
    const pack = R.batchMeshes(source, { mergeColors: true })
    batches.push(pack)
    parent.add(pack.group)
    return pack.group
  }
  return {
    sun,
    keep,
    material: color,
    make,
    group,
    batch,
    box: (p, ...v) => make(p, cube, ...v),
    cylinder: (p, ...v) => make(p, cylinder, ...v),
    tire: (p, ...v) => make(p, round, ...v),
    ball: (p, ...v) => make(p, ball, ...v),
    dispose() {
      for (const pack of batches) pack.dispose()
      for (const value of resources) value.dispose()
      scene.clear()
    },
  }
}
