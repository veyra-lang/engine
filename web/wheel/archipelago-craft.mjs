// A tiny set of shared stamps for the ten travelling fairgrounds.
// All lengths are in the same metres as the route and wheel.
import * as R from '@veyra-lang/engine/render'
import { batch, TAU } from './kit.mjs'

const H = Math.PI / 2
const { cos, sin } = Math
function stamp(points) {
  return R.extrude(points, { depth: 1 }).translate(0, 0, -0.5)
}
function star(n, inner) {
  return stamp(
    Array.from({ length: n * 2 }, (_, i) => {
      const a = H + (i * Math.PI) / n
      const r = i % 2 ? inner : 0.5
      return [cos(a) * r, sin(a) * r]
    }),
  )
}
function crescent() {
  const edge = []
  for (let i = 0; i < 20; i++) {
    const a = 0.87 + ((TAU - 1.74) * i) / 19
    edge.push([0.5 * cos(a), 0.5 * sin(a)])
  }
  for (let i = 1; i < 17; i++) {
    const a = i / 17
    edge.push([0.32 - 0.433 * sin(a * Math.PI), 0.383 * (a * 2 - 1)])
  }
  return stamp(edge)
}

export function paintBox() {
  const models = {
    box: R.box(),
    soft: R.roundedBox(1, 1, 1, 1, 0.11),
    bar: R.cylinder(0.5, 0.5, 1, 7),
    drum: R.cylinder(0.5, 0.5, 1, 16),
    skirt: R.cylinder(0.308, 0.5, 1, 12),
    bud: R.sphere(0.5, 11, 7),
    gem: R.icosahedron(0.5, 0),
    peak: R.cone(0.5, 1, 9),
    hoop: R.torus(0.457, 0.043, 5, 21),
    wake: R.torus(0.478, 0.021, 4, 16, 2.139),
    star: star(5, 0.25),
    glint: star(4, 0.129),
    crescent: crescent(),
    flag: stamp([
      [0, -0.5],
      [1, -0.38],
      [0.73, 0],
      [1, 0.5],
      [0, 0.5],
    ]),
    sail: stamp([
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
    ]),
    shadow: R.plane(),
  }
  const materials = {
    matte: new R.Standard({ roughness: 0.72 }),
    light: new R.Flat({ side: 'both' }),
    shade: new R.Flat({ side: 'both', transparent: true, opacity: 0.58, depthWrite: false }),
  }
  materials.shade.patch = shader => {
    shader.fragment = shader.fragment.replace(
      '// surface',
      'rgba.a*=1.-smoothstep(.056,.496,length(rawPrimary-.5));',
    )
    return shader
  }
  // Compute a muted version once per unique pigment. Cold outer edges and
  // a steel grey pennant distinguish a closed stop without hiding its motif.
  const pigments = new Map()
  function tone(colour, locked) {
    if (!locked) return colour
    if (!pigments.has(colour)) {
      const c = new R.RGB(colour)
      const l = 0.208 * c.r + 0.64 * c.g + 0.152 * c.b
      pigments.set(colour, c.lerp(new R.RGB(l * 0.75 + 0.014, l * 0.876 + 0.03, l + 0.06), 0.54))
    }
    return pigments.get(colour)
  }
  const kit = { models, materials }
  function artist(root, name, fixed = false) {
    const b = batch(root, kit, { name, fixed })
    let locked = false
    const pen = (form, c, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0) =>
      b.part(form, tone(c, locked), x, y, z, w, h, d, 'matte', rx, ry, rz)
    const shape =
      form =>
      (...args) =>
        pen(form, ...args)
    const light = (form, c, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0) =>
      b.part(form, tone(c, locked), x, y, z, w, h, d, 'light', rx, ry, rz)
    const shade = (x, y, z, w, d, c = 0x422638) =>
      b.part('shadow', c, x, y, z, w, d, 1, 'shade', -H)
    const rod = (c, x, y, z, x1, y1, z1, w, form = 'bar', d = w) =>
      b.line(tone(c, locked), x, y, z, x1, y1, z1, w, 'matte', form, d)
    return {
      ...b,
      tone: c => tone(c, locked),
      lock: v => {
        locked = v
      },
      pen,
      light,
      shade,
      rod,
      block: shape('box'),
      soft: shape('soft'),
      ball: shape('bud'),
      cone: shape('peak'),
      dot: shape('gem'),
      ring: shape('hoop'),
      drum: shape('drum'),
      skirt: shape('skirt'),
    }
  }
  return {
    artist,
    tone,
    dispose() {
      for (const g of Object.values(models)) g.dispose()
      for (const m of Object.values(materials)) m.dispose()
      pigments.clear()
    },
  }
}
