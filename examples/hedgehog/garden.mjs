// The garden: everything that stands still. Each function returns nodes.
import {
  Flat,
  FloatAttribute,
  Group,
  Instances,
  Mat4,
  Mesh,
  Quat,
  RGB,
  Standard,
  Vec3,
  circle,
  cone,
  cylinder,
  icosahedron,
  lathe,
  plane,
  roundedBox,
  sphere,
} from '@veyra-lang/engine/render'

// The same scatter on every start, without Math.random.
export const scatter = n => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
const up = new Vec3(0, 1, 0)
const paint = (color, more) => new Standard({ color, roughness: 0.95, ...more })
const solid = (geometry, material) => {
  const mesh = new Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
/** Many copies of one shape: spots of { x, y, z, size, turn, lean, color }. */
export function many(geometry, material, spots) {
  const mesh = new Instances(geometry, material, spots.length)
  const m = new Mat4(),
    q = new Quat(),
    lean = new Quat(),
    axis = new Vec3(),
    color = new RGB()
  spots.forEach((s, i) => {
    const size = Array.isArray(s.size) ? s.size : [s.size, s.size, s.size]
    q.setFromAxisAngle(up, s.turn ?? 0)
    if (s.lean) q.multiply(lean.setFromAxisAngle(axis.set(1, 0, 0), s.lean))
    m.compose(new Vec3(s.x, s.y, s.z), q, new Vec3(...size))
    mesh.setMatrixAt(i, m)
    if (s.color !== undefined) mesh.setColorAt(i, color.set(s.color))
  })
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
const inside = (o, x, z, grow = 0) =>
  Math.abs(x - o.x) < o.width / 2 + grow && Math.abs(z - o.y) < o.height / 2 + grow

export function lawn(project) {
  const of = tag => project.objects.filter(o => o.tag === tag)
  const paths = of(8),
    beds = [...of(1), ...of(2)],
    puddles = of(7)
  const ground = plane(110, 90, 110, 90)
  ground.rotateX(-Math.PI / 2)
  const p = ground.attributes.position.array,
    tint = []
  const deep = new RGB(0x35603c),
    light = new RGB(0x64914a),
    wood = new RGB(0x2b4a38)
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i],
      z = p[i + 2]
    const c = deep.clone().lerp(light, 0.5 + 0.5 * Math.sin(x * 0.7 + 1.3 * Math.sin(z * 0.45)))
    const away = Math.max(0, Math.min(1, (Math.hypot(x / 1.35, z) - 9.5) / 4))
    c.lerp(wood, away)
    tint.push(c.r, c.g, c.b)
  }
  ground.setAttribute('color', new FloatAttribute(tint, 3))
  const floor = new Mesh(ground, new Standard({ vertexColors: true, roughness: 1 }))
  floor.receiveShadow = true

  const sand = paths.map(o => {
    const m = new Mesh(plane(o.width + 0.25, o.height + 0.25), paint(0x8a7a62))
    m.rotation.x = -Math.PI / 2
    m.position.set(o.x, 0.012 + o.width * 1e-4, o.y)
    m.receiveShadow = true
    return m
  })
  // Flagstones. Each cell of the grid gets at most one.
  const stones = [],
    seen = new Set()
  for (const o of paths)
    for (let x = o.x - o.width / 2 + 0.33; x < o.x + o.width / 2; x += 0.66)
      for (let z = o.y - o.height / 2 + 0.33; z < o.y + o.height / 2; z += 0.66) {
        const key = Math.round(x / 0.6) + ',' + Math.round(z / 0.6)
        if (seen.has(key)) continue
        seen.add(key)
        const n = stones.length
        stones.push({
          x: x + (scatter(n) - 0.5) * 0.1,
          y: 0.02,
          z: z + (scatter(n + 50) - 0.5) * 0.1,
          turn: (scatter(n + 9) - 0.5) * 0.5,
          size: [0.86 + scatter(n + 3) * 0.2, 1, 0.82 + scatter(n + 7) * 0.22],
          color: [0xb9ab95, 0xa79a8c, 0xc7b9a0, 0x9c958c][Math.floor(scatter(n + 21) * 4)],
        })
      }
  const flags = many(roundedBox(0.56, 0.08, 0.56, 2, 0.035), paint(0xffffff), stones)

  const blades = []
  for (let n = 0; n < 9600; n++) {
    // Four blades share a tuft. Most tufts grow inside the hedges.
    const tuft = n >> 2,
      wide = tuft % 4 ? 24 : 46
    const x = (scatter(tuft) - 0.5) * wide + (scatter(n + 0.1) - 0.5) * 0.22,
      z =
        (scatter(tuft + 0.37) - (wide > 24 ? 0.62 : 0.5)) * wide * 0.74 +
        (scatter(n + 0.6) - 0.5) * 0.22
    if ([...paths, ...beds, ...puddles].some(o => inside(o, x, z, 0.1))) continue
    const tall = 0.14 + scatter(n + 0.7) * 0.2
    blades.push({
      x,
      y: tall / 2,
      z,
      size: [1, tall, 1],
      turn: scatter(n + 0.2) * 6,
      lean: 0.25,
      color: [0x5f9a4c, 0x7fb35a, 0x4b8547][n % 3],
    })
  }
  const grass = many(cone(0.045, 1, 4), paint(0xffffff), blades)
  grass.castShadow = false

  const water = puddles.flatMap((o, n) => {
    const mud = new Mesh(shore(n), paint(0x54483a))
    const pool = new Mesh(
      shore(n),
      new Standard({ color: 0x4d7f8c, roughness: 0.12, metalness: 0.35, emissive: 0x0a1c26 }),
    )
    // Lily pads near the edge.
    const pads = [0, 1, 2, 3].map(i => {
      const a = n * 2 + i * 1.3 + (i > 1 ? 1.6 : 0)
      return {
        x: o.x + Math.cos(a) * o.width * 0.3,
        y: 0.045,
        z: o.y + Math.sin(a) * o.height * 0.3,
        size: 0.8 + scatter(n * 9 + i) * 0.5,
        turn: a,
        color: [0x5f9f5a, 0x7ab567][i % 2],
      }
    })
    for (const [m, k, y] of [
      [mud, 1.12, 0.014],
      [pool, 0.94, 0.022],
    ]) {
      m.rotation.x = -Math.PI / 2
      m.scale.set(o.width * k, o.height * k, 1)
      m.position.set(o.x, y, o.y)
      m.receiveShadow = true
    }
    return [
      mud,
      pool,
      many(cylinder(0.2, 0.18, 0.025, 14, 1, false, 0.3, 5.7), paint(0xffffff), pads),
    ]
  })
  return [floor, ...sand, flags, grass, ...water]
}

// A round pond with an uneven edge.
function shore(n) {
  const disc = circle(0.5, 48),
    p = disc.attributes.position.array
  for (let i = 0; i < p.length; i += 3) {
    const a = Math.atan2(p[i + 1], p[i]),
      k = 1 + 0.07 * Math.sin(a * 3 + n * 2) + 0.05 * Math.sin(a * 5 + 1 + n)
    p[i] *= k
    p[i + 1] *= k
  }
  return disc
}

/** Raised beds with four kinds of plants. */
export function bed(o, n) {
  const group = new Group()
  group.position.set(o.x, 0, o.y)
  const board = paint([0x8a5a3a, 0x94623f, 0x7e5236, 0x8f6644][n % 4])
  for (const [w, d, x, z] of [
    [o.width, 0.14, 0, o.height / 2 - 0.07],
    [o.width, 0.14, 0, -o.height / 2 + 0.07],
    [0.14, o.height, o.width / 2 - 0.07, 0],
    [0.14, o.height, -o.width / 2 + 0.07, 0],
  ]) {
    const b = solid(roundedBox(w, 0.5, d, 2, 0.03), board)
    b.position.set(x, 0.25, z)
    group.add(b)
  }
  const soil = solid(roundedBox(o.width - 0.2, 0.44, o.height - 0.2, 2, 0.04), paint(0x4b3428))
  soil.position.y = 0.21
  group.add(soil)
  const rows = [],
    gap = [0.72, 0.42, 1.15, 0.78][n % 4]
  for (let z = -o.height / 2 + 0.5; z < o.height / 2 - 0.3; z += gap)
    for (let x = -o.width / 2 + 0.5; x < o.width / 2 - 0.3; x += gap) {
      const k = rows.length + n * 97
      rows.push({ x: x + (scatter(k) - 0.5) * 0.12, z: z + (scatter(k + 5) - 0.5) * 0.12, k })
    }
  const kinds = [lettuce, tulips, pumpkins, cabbages]
  group.add(...kinds[n % 4](rows))
  return group
}
function heads(rows, inner, outer) {
  const leaves = []
  for (const { x, z, k } of rows)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + k
      leaves.push({
        x: x + Math.sin(a) * 0.13,
        y: 0.53,
        z: z + Math.cos(a) * 0.13,
        size: [0.17, 0.05, 0.2],
        turn: a,
        lean: -0.75,
        color: outer[(i + k) % outer.length],
      })
    }
  const cores = rows.map(r => ({ x: r.x, y: 0.56, z: r.z, size: 0.15, color: inner }))
  return [
    many(sphere(1, 8, 6), paint(0xffffff), leaves),
    many(icosahedron(1, 1), paint(0xffffff, { flatShading: true }), cores),
  ]
}
const lettuce = rows => heads(rows, 0xd3ec96, [0x8fc75c, 0x7cb94f, 0xa3d46b])
const cabbages = rows => heads(rows, 0xd9a5dd, [0x8a5da8, 0x77549c, 0x5f8f86])
function tulips(rows) {
  const colors = [0xff7a5c, 0xffc857, 0xff8fb0, 0xfff0d8]
  return [
    many(
      cylinder(0.018, 0.022, 0.42, 5),
      paint(0x5f9a4c),
      rows.map(r => ({ x: r.x, y: 0.62, z: r.z, size: 1 })),
    ),
    many(
      lathe(
        [
          [0, 0],
          [0.075, 0.03],
          [0.095, 0.11],
          [0.07, 0.2],
          [0.04, 0.17],
        ],
        6,
      ),
      paint(0xffffff, { side: 'both', emissive: 0x2a1210 }),
      rows.map(r => ({ x: r.x, y: 0.8, z: r.z, size: 1.15, turn: r.k, color: colors[r.k % 4] })),
    ),
    many(
      cone(0.05, 0.3, 4),
      paint(0x6fae58),
      rows.map(r => ({ x: r.x + 0.06, y: 0.57, z: r.z + 0.03, size: 1, turn: r.k, lean: 0.35 })),
    ),
  ]
}
function pumpkins(rows) {
  const ribs = []
  for (const { x, z, k } of rows) {
    const s = 0.75 + scatter(k) * 0.45
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      ribs.push({
        x: x + Math.sin(a) * 0.16 * s,
        y: 0.42 + 0.22 * s,
        z: z + Math.cos(a) * 0.16 * s,
        size: [0.13 * s, 0.22 * s, 0.17 * s],
        turn: a,
        color: i % 2 ? 0xf0913a : 0xe67f2e,
      })
    }
  }
  return [
    many(sphere(1, 10, 8), paint(0xffffff, { roughness: 0.6 }), ribs),
    many(
      cylinder(0.025, 0.05, 0.18, 5),
      paint(0x5c7a3b),
      rows.map(r => ({
        x: r.x,
        y: 0.44 + 0.44 * (0.75 + scatter(r.k) * 0.45),
        z: r.z,
        size: 1,
        lean: 0.2,
      })),
    ),
    many(
      sphere(1, 7, 5),
      paint(0x5d9248),
      rows.flatMap(r =>
        [0, 1, 2].map(i => ({
          x: r.x + Math.sin(r.k + i * 2.1) * 0.42,
          y: 0.5,
          z: r.z + Math.cos(r.k + i * 2.1) * 0.36,
          size: [0.17, 0.03, 0.2],
          turn: r.k + i,
        })),
      ),
    ),
  ]
}

export function hedges(list) {
  const base = list.map(o => {
    const m = solid(roundedBox(o.width, o.value - 0.1, o.height, 2, 0.12), paint(0x2c5638))
    m.position.set(o.x, (o.value - 0.1) / 2, o.y)
    return m
  })
  const leaves = []
  for (const o of list) {
    const count = Math.round((o.width + o.height) * 13 * o.value)
    for (let i = 0; i < count; i++) {
      const n = leaves.length + 1000
      const u = scatter(n) - 0.5,
        v = scatter(n + 0.3) - 0.5,
        h = scatter(n + 0.6)
      // A third lies on top, the rest on the two long sides.
      const top = i % 3 === 0,
        long = o.width > o.height,
        side = i % 2 ? 0.5 : -0.5
      leaves.push({
        x: o.x + (top || long ? u : side) * o.width,
        y: top ? o.value - 0.1 : 0.12 + h * (o.value - 0.2),
        z: o.y + (top || !long ? v : side) * o.height,
        size: 0.15 + scatter(n + 0.8) * 0.13,
        turn: h * 6,
        color: [0x3f7a47, 0x2f6340, 0x55934f, 0x376d43][i % 4],
      })
    }
  }
  return [...base, many(icosahedron(1, 0), paint(0xffffff, { flatShading: true }), leaves)]
}

export function burrow(o) {
  const hole = new Mesh(circle(0.44, 24), new Flat({ color: 0x0c0709 }))
  hole.rotation.x = -Math.PI / 2
  hole.position.set(o.x, 0.085, o.y)
  // Two rings of dug-out earth.
  const clods = Array.from({ length: 34 }, (_, i) => {
    const a = (i / 17) * Math.PI * 2 + (i > 16 ? 0.2 : 0),
      r = (i > 16 ? 0.68 : 0.5) + scatter(i) * 0.08
    return {
      x: o.x + Math.cos(a) * r,
      y: i > 16 ? 0.05 : 0.1,
      z: o.y + Math.sin(a) * r,
      size: (i > 16 ? 0.1 : 0.14) + scatter(i + o.x) * 0.06,
      turn: i,
      color: [0x6b4a35, 0x7a573e, 0x5b3e2e][i % 3],
    }
  })
  return [hole, many(icosahedron(1, 0), paint(0xffffff, { flatShading: true }), clods)]
}

/** Woodland around the garden. The camera looks from the south. */
export function forest() {
  const trunks = [],
    crowns = []
  for (let n = 0; n < 150; n++) {
    const a = scatter(n + 300) * Math.PI * 2,
      r = 1 + scatter(n + 0.5) * 1.15
    const x = Math.sin(a) * 16.5 * r,
      z = -Math.cos(a) * 12.5 * r
    if (z > 6 || (Math.abs(x) < 14 && z > -11)) continue
    const tall = 3.2 + scatter(n + 0.2) * 3
    trunks.push({ x, y: tall / 4, z, size: [1, tall / 2, 1] })
    for (let i = 0; i < 4; i++) {
      const s = tall * (0.36 - i * 0.065)
      crowns.push({
        x: x + (scatter(n * 5 + i) - 0.5) * 0.5,
        y: tall * (0.42 + i * 0.19),
        z: z + (scatter(n * 5 + i + 0.4) - 0.5) * 0.5,
        size: [s, s * 0.78, s],
        turn: n + i,
        color: [0x2f6048, 0x27553f, 0x3a6f4d, 0x2a5a4c][(n + i) % 4],
      })
    }
  }
  return [
    many(cylinder(0.13, 0.22, 1, 6), paint(0x54402f), trunks),
    many(icosahedron(1, 1), paint(0xffffff, { flatShading: true }), crowns),
  ]
}

export function lantern(o) {
  const iron = paint(0x39424a, { roughness: 0.5, metalness: 0.5 })
  const glass = new Standard({ color: 0xffe2b0, roughness: 0.3, emissive: 0xffa03d })
  const post = solid(
    lathe(
      [
        [0, 0],
        [0.2, 0],
        [0.2, 0.08],
        [0.07, 0.2],
        [0.055, 1.3],
        [0.17, 1.4],
        [0, 1.4],
      ],
      12,
    ),
    iron,
  )
  const bulb = new Mesh(roundedBox(0.26, 0.32, 0.26, 3, 0.06), glass)
  bulb.position.y = 1.56
  const roof = solid(cone(0.27, 0.2, 4), iron)
  roof.position.y = 1.82
  roof.rotation.y = Math.PI / 4
  const group = new Group()
  group.position.set(o.x, 0, o.y)
  group.add(post, bulb, roof)
  return { group, glass, x: o.x, z: o.y }
}
