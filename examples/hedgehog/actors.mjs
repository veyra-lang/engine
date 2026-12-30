// Everything that moves. Each function builds one figure.
import {
  Flat,
  FloatAttribute,
  Group,
  Mesh,
  RGB,
  Standard,
  Vec3,
  Quat,
  cone,
  cylinder,
  icosahedron,
  lathe,
  roundedBox,
  sphere,
  torus,
} from '@veyra-lang/engine/render'
import { many, scatter } from './garden.mjs'

const paint = (color, more) => new Standard({ color, roughness: 0.8, ...more })
const shiny = (color, more) => new Standard({ color, roughness: 0.28, metalness: 0.25, ...more })
function part(group, geometry, material, x, y, z, sx = 1, sy = sx, sz = sx) {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.scale.set(sx, sy, sz)
  mesh.castShadow = true
  group.add(mesh)
  return mesh
}

/** Spines that point away from the centre of a unit sphere. */
function spines(count, radius, keep) {
  const list = []
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count,
      a = i * 2.399963,
      r = Math.sqrt(1 - y * y)
    const d = new Vec3(Math.cos(a) * r, y, Math.sin(a) * r)
    if (keep(d)) list.push(d)
  }
  const mesh = many(
    cone(0.05, 0.27, 5),
    paint(0xffffff),
    list.map((d, i) => ({
      x: 0,
      y: 0,
      z: 0,
      size: 1,
      color: [0x7a4f35, 0x8d6142, 0x5f3d2b, 0xd9b98c][i % 4],
    })),
  )
  const q = new Quat(),
    up = new Vec3(0, 1, 0),
    at = mesh.instanceMatrix.array
  for (const [i, d] of list.entries()) {
    q.setFromUnitVectors(up, d)
    const m = new Group()
    m.position.copy(d).multiplyScalar(radius)
    m.quaternion.copy(q)
    m.updateMatrix()
    m.matrix.toArray(at, i * 16)
  }
  mesh.receiveShadow = false
  return mesh
}

export function hedgehog() {
  const fur = paint(0x6b452f),
    skin = paint(0xe9c49a),
    dark = shiny(0x1c1414, { metalness: 0 })
  // On the move it is a ball. The physics turns it.
  const ball = new Group()
  part(ball, sphere(0.42, 24, 16), fur, 0, 0, 0)
  part(ball, sphere(0.36, 20, 14), skin, 0, 0, 0.13)
  part(ball, sphere(0.075, 10, 8), dark, 0, -0.02, 0.5)
  for (const side of [-1, 1]) {
    part(ball, sphere(0.045, 8, 6), dark, side * 0.15, 0.13, 0.43)
    part(ball, sphere(0.09, 8, 6), skin, side * 0.17, -0.26, 0.33, 1, 0.7, 1.2)
  }
  ball.add(spines(230, 0.47, d => d.z < 0.62))

  // On its feet it looks where it goes.
  const walker = new Group()
  part(walker, sphere(0.4, 24, 16), fur, 0, 0.44, -0.08, 1, 0.92, 1.18)
  part(walker, sphere(0.31, 20, 14), skin, 0, 0.37, 0.2, 1, 0.92, 1.15)
  part(walker, cone(0.15, 0.3, 14), skin, 0, 0.34, 0.6).rotation.x = Math.PI / 2
  part(walker, sphere(0.07, 12, 8), dark, 0, 0.35, 0.75)
  const shine = new Flat({ color: 0xffffff })
  for (const side of [-1, 1]) {
    part(walker, sphere(0.05, 10, 8), dark, side * 0.14, 0.48, 0.48)
    part(walker, sphere(0.016, 6, 5), shine, side * 0.13, 0.5, 0.525)
    part(walker, sphere(0.09, 10, 8), skin, side * 0.23, 0.62, 0.24, 1, 1, 0.5)
  }
  const back = spines(230, 0.44, d => d.z < 0.35 && d.y > -0.35)
  back.position.set(0, 0.45, -0.08)
  back.scale.set(1, 0.95, 1.15)
  walker.add(back)
  const feet = [
    [-0.17, 0.25],
    [0.17, 0.25],
    [-0.19, -0.25],
    [0.19, -0.25],
  ].map(([x, z]) => part(walker, sphere(0.09, 10, 8), skin, x, 0.07, z, 1, 0.7, 1.4))
  return { ball, walker, feet }
}

const shells = [
  [0x35c7a5, 0x1b7f78],
  [0xe0566f, 0x8e2b52],
  [0x5b8cf0, 0x2f4aa8],
  [0xf2a63b, 0xb35d22],
]
const dome = () => sphere(0.33, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
export function beetle() {
  const root = new Group(),
    body = new Group()
  root.add(body)
  const shell = shiny(0xffffff),
    rim = shiny(0xffffff),
    dark = paint(0x261d2b)
  part(body, dome(), shell, 0, 0.13, -0.04, 1, 1.02, 1.18)
  part(body, sphere(0.31, 16, 8), dark, 0, 0.13, -0.04, 1, 0.35, 1.15)
  part(body, torus(0.315, 0.025, 6, 28), rim, 0, 0.14, -0.04, 1, 1.18, 1).rotation.x = Math.PI / 2
  // The line between the wing cases and two pale spots.
  part(body, roundedBox(0.022, 0.05, 0.6, 1, 0.01), dark, 0, 0.445, -0.06)
  const spot = paint(0xfff1cf)
  for (const side of [-1, 1])
    part(body, sphere(0.07, 10, 8), spot, side * 0.17, 0.37, -0.1, 1, 0.5, 1.2)
  part(body, sphere(0.16, 14, 10), dark, 0, 0.18, 0.34, 1.1, 0.85, 0.9)
  const glow = new Flat({ color: 0xffe9a3 })
  const legs = []
  for (const side of [-1, 1]) {
    part(body, sphere(0.042, 8, 6), glow, side * 0.09, 0.23, 0.45)
    const feeler = part(body, cylinder(0.008, 0.012, 0.24, 4), dark, side * 0.08, 0.33, 0.46)
    feeler.rotation.set(0.7, 0, side * -0.4)
    for (let k = 0; k < 3; k++) {
      const leg = part(
        body,
        cylinder(0.022, 0.014, 0.3, 5),
        dark,
        side * 0.33,
        0.09,
        0.2 - k * 0.22,
      )
      leg.rotation.z = side * 0.9
      legs.push({ leg, side, k })
    }
  }
  return {
    root,
    body,
    dye(tint) {
      shell.color.set(shells[tint][0])
      rim.color.set(shells[tint][1])
    },
    move(stride, wild) {
      for (const { leg, side, k } of legs)
        leg.rotation.x = Math.sin(stride * 15 + k * 2.1 + (side > 0 ? 3.1 : 0)) * (wild ? 0.9 : 0.5)
    },
  }
}

export function crate(o) {
  const s = o.width
  const wood = paint(0xc08a55),
    frame = paint(0x8f5f3a)
  const mesh = new Mesh(roundedBox(s * 0.94, s * 0.94, s * 0.94, 2, 0.02), wood)
  const t = s * 0.14,
    at = (s - t) / 2
  for (let k = 0; k < 12; k++) {
    const u = k & 1 ? at : -at,
      v = k & 2 ? at : -at,
      axis = k >> 2
    const size = [t, t, t],
      place = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0]
    size[axis] = s
    const bar = new Mesh(roundedBox(...size, 1, 0.015), frame)
    bar.position.set(...place)
    bar.castShadow = bar.receiveShadow = true
    mesh.add(bar)
  }
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
/** The long axis is Y, as in the physics. */
export function log(o) {
  const r = o.height / 2
  const group = new Group()
  const bark = cylinder(r, r, o.width - r * 0.7, 12, 6)
  const p = bark.attributes.position.array
  for (let i = 0; i < p.length; i += 3) {
    const k = 0.94 + 0.1 * scatter(Math.round(Math.atan2(p[i], p[i + 2]) * 1.9) * 7 + 3)
    p[i] *= k
    p[i + 2] *= k
  }
  bark.computeVertexNormals()
  part(group, bark, paint(0x6d4d38, { flatShading: true }), 0, 0, 0).receiveShadow = true
  for (const side of [-1, 1]) {
    const y = side * (o.width / 2 - r * 0.33)
    part(group, cylinder(r * 0.86, r * 0.86, 0.03, 18), paint(0xd9b27c), 0, y, 0)
    part(group, cylinder(r * 0.55, r * 0.55, 0.034, 16), paint(0xb98a58), 0, y, 0)
    part(group, cylinder(r * 0.42, r * 0.42, 0.038, 16), paint(0xdcb883), 0, y, 0)
  }
  const twig = part(group, cylinder(0.05, 0.07, 0.24, 6), paint(0x5f4231), r, o.width * 0.18, 0)
  twig.rotation.z = -1.1
  return group
}
export function gate(o) {
  const group = new Group(),
    white = paint(0xf1e6d2)
  const w = o.width
  for (const y of [-0.17, 0.17])
    part(group, roundedBox(w, 0.08, 0.05, 1, 0.015), white, 0, y, -0.03)
  for (let i = 0; i < 5; i++) {
    const x = ((i + 0.5) / 5 - 0.5) * w,
      tall = 0.66 + 0.12 * Math.cos((x * o.value + w / 2) * 1.6)
    part(group, roundedBox(0.12, tall, 0.045, 1, 0.015), white, x, tall / 2 - 0.36, 0.015)
  }
  return group
}

// A pointed petal, cream near the heart and violet at the tip.
function blade() {
  const shape = sphere(0.5, 20, 16),
    p = shape.attributes.position.array,
    tint = [],
    heart = new RGB(0xfff3e2),
    tip = new RGB(0xa468dc)
  for (let i = 0; i < p.length; i += 3) {
    const t = p[i + 2] + 0.5
    p[i] *= 1.12 - 0.75 * t * t
    p[i + 1] = p[i + 1] * 0.1 + 0.3 * (t - 0.3) * (t - 0.3) + 0.1 * p[i] * p[i]
    const c = heart.clone().lerp(tip, Math.min(1, t * 1.15))
    tint.push(c.r, c.g, c.b)
  }
  shape.setAttribute('color', new FloatAttribute(tint, 3))
  shape.computeVertexNormals()
  return shape
}

/** The moonflower. `petals` are in the order in which they fall. */
export function flower(count) {
  const group = new Group()
  const green = paint(0x4f8f55, { side: 'both' })
  part(group, cylinder(0.07, 0.12, 1.2, 10), green, 0, 0.6, 0)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    const leaf = new Group()
    leaf.rotation.y = a
    part(leaf, sphere(0.5, 14, 8), green, 0, 0.16, 0.46, 0.42, 0.08, 1).rotation.x = -0.22
    group.add(leaf)
  }
  const head = new Group()
  head.position.y = 1.3
  head.rotation.x = 0.5
  group.add(head)
  const petals = [],
    leaf = blade()
  for (let i = 0; i < count; i++) {
    const pivot = new Group()
    // Neighbours should not fall one after the other.
    pivot.rotation.y =
      (((i * 2) % count) + (count % 2 ? 0 : Math.floor((i * 2) / count))) * ((Math.PI * 2) / count)
    const skin = new Standard({
      vertexColors: true,
      roughness: 0.75,
      emissive: 0x9a5ce0,
      emissiveIntensity: 0.3,
    })
    const petal = part(pivot, leaf, skin, 0, 0.09, 0.62, 0.86, 1, 1.25)
    head.add(pivot)
    petals.push({ pivot, petal, skin })
  }
  const core = new Standard({ color: 0xfff0b8, roughness: 0.5, emissive: 0xffc95e })
  part(head, icosahedron(0.29, 2), core, 0, 0.12, 0, 1, 0.75, 1)
  return { group, head, petals, core }
}
