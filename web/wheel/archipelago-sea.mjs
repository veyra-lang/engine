import * as R from '@veyra-lang/engine/render'

const { sin, cos, hypot } = Math

// Deep water, shallows, surf, beach and exposed cliff. Every chart has
// its own time of day, with the sun behind the viewer's left shoulder.
export const tides = [
  [0x118dc1, 0x52e6d9, 0xc0fff0, 0xffd989, 0xb36a44, 0xfff0d7, 0xd5ebff],
  [0x06857e, 0x73f2ac, 0xfcffcc, 0xf6c783, 0xb85340, 0xffdcaf, 0xfff4df],
  [0x554999, 0x5d97df, 0xffcada, 0xffb887, 0x763961, 0xffc299, 0xffdeee],
  [0x181c50, 0x295ab3, 0x6cebe9, 0xd69493, 0x382758, 0xffcf9a, 0xb1cdff],
  [0x1e6abb, 0x3be4e6, 0xffecb6, 0xffce81, 0xc85953, 0xffdeb2, 0xfff0f3],
]
const crowns = [
  0x9acf53, 0xffb469, 0xe29d49, 0xa0e3db, 0x67c26a, 0xe2794e, 0xe5847b, 0x53c1aa, 0xe8869d,
  0x8e8bd6,
]

export function tidePaint() {
  const m = new R.Diffuse({ vertexColors: true })
  const clock = { value: 0 },
    glow = { value: new R.RGB() },
    reflection = { value: new R.RGB() },
    stem = { value: 0 }
  m.patch = shader => {
    shader.uniforms.reflection = reflection
    shader.uniforms.stem = stem
    shader.uniforms.flowTime = clock
    shader.uniforms.glintTint = glow
    shader.fragment = shader.fragment
      .replace(
        'void main(){',
        'uniform float flowTime,stem;\nuniform vec3 glintTint,reflection;\nvoid main(){',
      )
      .replace(
        '// lighting',
        `
        vec2 point=worldPoint.xz+vec2(stem,-1.842*stem);
        vec2 tile=worldPoint.xz;
        point+=vec2(.565*sin(tile.y*.436+stem),.462*sin(tile.x*.238+stem));
        float t=flowTime;
        float swell=sin(point.x*.31+point.y*.737+t*.29)+sin(point.x*.63-point.y*.387-t*.388);
        float glimmer=sin(1.37*point.x-1.42*point.y+.63*swell+.94*t);
        float crest=sin(point.y*4.85+.512*sin(point.x*1.77+t*.431)+swell+t);
        float streak=sin(point.x*2.045+point.y*.91-t*.988);
        vec2 rip=point*vec2(.49,.879)+vec2(.229*swell,.076*t);
        vec2 cell=floor(rip);
        float fill=fract(742.97*sin(dot(cell,vec2(51.223,14.797))));
        vec2 q=fract(rip)-vec2(.5,.31+.19*sin(fill*43.2+t));
        float w=abs(q.y-.49*q.x*q.x+.023*sin(point.x*3.23+t*.76));
        float spot=smoothstep(.69,.984,fill+.158*glimmer);
        float glaze=(1.-smoothstep(.022,.065,w))*(1.-smoothstep(.0,.47,abs(q.x)))*spot;
        vec2 lace=vec2(1.9*point.x+.66*t,2.24*point.y+t*.78);
        float ripple=cos(lace.x+.75*sin(lace.y))*.51+cos(lace.y-.6*cos(lace.x))*.49;
        float s=rawPrimary.y + .063*ripple+.023*swell;
        float edge=smoothstep(.63,.684,s);
        float wave=(1.-smoothstep(.021,.071,abs(s-.48-.052*sin(t*1.5+point.x*.73))))*
          smoothstep(-.4,.62,ripple-.28*glimmer);
        float crestLight=glaze*(.316+.416*smoothstep(.61,.92,streak));
        float shallows=.3*sin(point.x*.151+point.y*.329)+.46*sin(point.y*.179+sin(point.x*.50)+t*.114);
        float shine=smoothstep(.296,.7,shallows);
        radiance*=vec3(1.,.844,.894)*(.87+.25*shallows+.26*shine);
        float angle=tile.x*.037+tile.y*.013+.03*swell+.048*sin(tile.y*.434+t*.275);
        float trail=max(0.,1.-abs(angle+.284));
        float shimmer=trail*trail*trail*(.736+.371*glimmer+.094*crest);
        float haze=1.-smoothstep(-24.,14.,tile.y+.283*swell);
        radiance+=reflection*(shimmer+.51*haze)*(1.-rawPrimary.y)*(.63+.624*glaze);
        radiance+=vec3(.007,.061,.064)*shine;
        radiance*=vec3(.91,.97,1.)*(.98+.076*swell+.028*glimmer+.016*crest);
        float glitter=smoothstep(.968,.998,ripple)*smoothstep(.16,.971,glimmer);
        radiance+=glintTint*(crestLight+.439*glitter);
        radiance=mix(radiance,glintTint,edge*.94+wave*.79);
      `,
      )
    return shader
  }
  return { material: m, clock, glow, reflection, stem }
}

function surface() {
  const values = { positions: [], colors: [], uv: [], indices: [] }
  const ink = new R.RGB()
  function vertex(x, y, z, c, tint = 1, u = 0, v = 0) {
    const n = values.positions.length / 3
    values.positions.push(x, y, z)
    ink
      .set(c)
      .multiplyScalar(tint)
      .toArray(values.colors, 3 * n)
    values.uv.push(u, v)
    return n
  }
  function quad(a, b, c, d) {
    values.indices.push(a, b, d, b, c, d)
  }
  function stitch(a, b) {
    for (let i = 0; i < a.length; i++) {
      const n = (i + 1) % a.length
      quad(a[i], b[i], b[n], a[n])
    }
  }
  const cap = (middle, edge) => {
    for (let i = 0; i < edge.length; i++)
      values.indices.push(middle, edge[(i + 1) % edge.length], edge[i])
  }
  function finish() {
    return new R.Geometry(values).computeVertexNormals()
  }
  return { vertex, quad, stitch, cap, finish }
}

// Adjacent shoreline loops use identical angular samples. The smooth
// wash is part of the lit water, so bridge and cliff shadows cross it.
export function terrain(vm, chapter, count, kit, camera) {
  const water = surface(),
    rock = surface()
  const { beach, dock } = vm.a
  const [deep, shallows, , sand, cliff] = tides[chapter]
  const w = camera.right + 8,
    h = camera.top / Math.sin(vm.s.slope) + 8
  water.quad(
    water.vertex(-w, 0, -h, deep),
    water.vertex(-w, 0, h, deep),
    water.vertex(w, 0, h, deep),
    water.vertex(w, 0, -h, deep),
  )
  const n = beach.x.length / dock.x.length
  for (let i = 0; i < 10; i++) {
    const x = dock.x[i],
      y = dock.y[i],
      z = dock.z[i]
    const grass = kit.tone(crowns[i], i >= count)
    const ring = (surface, h, r, c, wash = 0, rough = 0, tint = 1) =>
      Array.from({ length: n }, (_, j) => {
        const p = i * n + j
        const d = beach.shade[p]
        return surface.vertex(
          x + beach.x[p] + r * beach.nx[p],
          h + rough * d,
          z + beach.z[p] + r * beach.nz[p],
          c,
          tint + 0.049 * d,
          j / n,
          wash,
        )
      })
    let last = ring(water, 0.004, 1.514, deep)
    for (const [r, wash, shade] of [
      [0.744, 0.36, shallows],
      [0.276, 0.82, shallows],
      [-0.11, 1, shallows],
    ]) {
      const next = ring(water, 0.004, r, shade, wash)
      water.stitch(last, next)
      last = next
    }
    const ledge = ring(rock, y - 0.084, -0.174, grass, 0, 0.026, 0.81)
    const strata = [
      ring(rock, -0.14, 0.11, cliff, 0, 0.0, 0.58),
      ring(rock, 0.14, 0.146, sand, 0, 0.059, 0.84),
      ring(rock, 0.31, 0.03, sand, 0, 0.081, 1.13),
      ring(rock, 0.36, -0.16, cliff, 0, 0.075, 0.92),
      ring(rock, y - 0.193, -0.243, cliff, 0, 0.022, 1.11),
      ledge,
      ring(rock, y - 0.045, -0.252, grass),
    ]
    for (let j = 1; j < strata.length; j++) rock.stitch(strata[j - 1], strata[j])
    const lawn = ring(rock, y - 0.042, -0.252, grass)
    rock.cap(rock.vertex(x, y - 0.042, z - 0.62, grass, 1.17), lawn)
  }
  return { land: rock.finish(), sea: water.finish() }
}

function plankEdge(k, side, width, height) {
  return [k.x + side * width * cos(k.yaw), k.y + height, k.z - side * width * sin(k.yaw)]
}

// Every plank shares endpoints with its neighbour. The dark caulk is a
// separate strip of the top surface, with no cracks or floating decals.
export function road(brush, vm, count, chapter) {
  const body = surface()
  const {
    s,
    e,
    a: { dock },
  } = vm
  for (let i = 0; i < 9; i++) {
    brush.lock(i + 1 >= count)
    const distance = hypot(dock.x[i + 1] - dock.x[i], dock.z[i + 1] - dock.z[i])
    const boards = Math.ceil(distance / 0.61)
    const width = 1.033
    const sample = t => {
      e.sail(i + t, 1)
      const x = s.px,
        z = s.pz
      // Slip the boards under the round threshold by one centimetre.
      // The top plating and inlaid centre own the contact at this seam.
      const rim = Math.min(
        hypot(x - dock.x[i], z - dock.z[i]),
        hypot(x - dock.x[i + 1], z - dock.z[i + 1]),
      )
      return {
        x,
        y: s.py - 0.011 * Math.min(1, Math.max(0, (2.57 - rim) * 1.44)),
        z,
        yaw: s.heading,
        rim,
      }
    }
    const timber = [
      [0xf9bd68, 0xf1a755, 0xf9c883],
      [0xfc9b48, 0xffcb78, 0xffbd68],
      [0xefa47f, 0xee9293, 0xffc28c],
      [0x9463a1, 0x745a9f, 0x9b62a3],
      [0xf8a65a, 0xffcf86, 0xf78559],
    ][chapter]
    const spice = brush.tone(chapter > 1 ? 0x4a2846 : 0x81402d)
    const posts = [null, null]
    function span(a, b, c) {
      const row = (p, side, h) => body.vertex(...plankEdge(p, side, width, h), c)
      const l0 = row(a, -1, 0.0),
        r0 = row(a, 1, 0.0),
        l1 = row(b, -1, 0.0),
        r1 = row(b, 1, 0.0)
      body.quad(l0, l1, r1, r0)
      for (const side of [-1, 1]) {
        const face = (p, d) => body.vertex(...plankEdge(p, side, width, d), spice, d < 0 ? 0.65 : 1)
        if (side > 0) body.quad(face(a, 0), face(b, 0), face(b, -0.216), face(a, -0.216))
        else body.quad(face(a, -0.216), face(b, -0.216), face(b, 0), face(a, 0))
      }
    }
    for (let row = 0; row < boards; row++) {
      const t = row / boards
      const a = sample(t),
        b = sample((row + 1) / boards)
      const d0 = a.rim,
        d1 = b.rim
      if (Math.min(d0, d1) < 0.822) continue
      const seam = sample((row + 0.938) / boards)
      span(a, seam, brush.tone(timber[(row * 7 + i) % 3]))
      span(seam, b, spice)
      if (chapter > 0 && Math.min(d0, d1) > 1.79) {
        const trim = chapter === 3 ? 0xffbe53 : chapter === 1 ? 0xf9dd84 : 0xffe6b6
        for (const sign of [-1, 1]) {
          const at = (p, w) => body.vertex(...plankEdge(p, sign, w, 0.004), brush.tone(trim))
          if (sign < 0)
            body.quad(at(a, width), at(seam, width), at(seam, width - 0.107), at(a, width - 0.107))
          else
            body.quad(at(a, width - 0.107), at(seam, width - 0.107), at(seam, width), at(a, width))
        }
      }
      if (Math.min(d0, d1) < 3.57 || row % 4) continue
      for (let j = 0; j < 2; j++) {
        const [x, y, z] = plankEdge(a, j ? 1 : -1, width * 0.928, 0)
        brush.rod(0x86412c, x, 0.0, z, x, y + 0.556, z, 0.175)
        brush.drum(0xffdd97, x, y + 0.494, z, 0.216, 0.144, 0.216)
        if (chapter > 1 && (i + j + row / 4) % 2 === 0) {
          brush.light(
            'bud',
            chapter === 3 ? 0xffdb68 : 0xff9f6b,
            x,
            y + 0.688,
            z,
            0.295,
            0.391,
            0.295,
          )
          brush.drum(0x34214e, x, y + 0.902, z, 0.239, 0.088, 0.239)
        }
        const p = posts[j]
        if (p) {
          const mx = (p.x + x) * 0.5,
            my = (p.y + y) * 0.5 + 0.185,
            mz = (p.z + z) * 0.5
          brush.rod(0x87432c, p.x, p.y + 0.404, p.z, mx, my, mz, 0.065)
          brush.rod(0x87432c, mx, my, mz, x, y + 0.404, z, 0.065)
        }
        posts[j] = { x, y, z }
      }
    }
  }
  brush.lock(false)
  return body.finish()
}
