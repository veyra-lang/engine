// Small metalwork and fabric parts share a single indexed mesh per pivot.
// Store the metal fraction and lamp power in UVs. Moving parts still have
// real geometry, so silhouettes, occlusion and shadows use the same pose.
import * as R from '@veyra-lang/engine/render'
import { TAU } from './kit.mjs'

const zero = new R.Vec3(),
  axis = new R.Vec3(0, 1, 0)
const point = new R.Vec3(),
  stretch = new R.Vec3(),
  angles = new R.Euler()
const turn = new R.Quat(),
  matrix = new R.Mat4(),
  normal = new R.Mat3(),
  tint = new R.RGB()

export function frame(x, y, z, rx = 0, ry = 0, rz = 0, w = 1, h = 1, d = 1) {
  return matrix.compose(
    point.set(x, y, z),
    turn.setFromEuler(angles.set(rx, ry, rz, 'XYZ')),
    stretch.set(w, h, d),
  )
}

export function link(ax, ay, az, bx, by, bz, width) {
  const v = stretch.set(bx - ax, by - ay, bz - az),
    length = Math.max(0.000001, v.length())
  turn.setFromUnitVectors(axis, v.multiplyScalar(1 / length))
  return matrix.compose(
    point.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2),
    turn,
    stretch.set(width, length, width),
  )
}

export function metalwork() {
  const pulse = { value: 1 }
  const paint = new R.Standard({
    vertexColors: true,
    side: 'both',
    roughness: 0.48,
    metalness: 0.18,
    uniforms: { lampPower: pulse },
  })
  paint.patch = shader => {
    // A row of lights needs one instance colour per bulb. Its brass cap
    // and dark screw still use their own colour.
    shader.vertex = shader.vertex.replace(
      'vertexTint.rgb*=instanceColor;',
      'vertexTint.rgb*=mix(vec3(1.),instanceColor,step(.001,abs(uv.y)));',
    )
    shader.fragment = shader.fragment
      .replace('void main(){', 'uniform float lampPower;\nvoid main(){')
      .replace(
        '// surface',
        `
        float trimMetal=clamp(rawPrimary.x,0.,1.);
        // Negative lamp power selects tinted glass with a hot filament.
        bool glass=rawPrimary.y<0.;
        float glow=abs(rawPrimary.y);
        metalnessValue=trimMetal*.71;
        roughnessValue=glass?.23:glow>.01?.265:mix(.63,.258,trimMetal);
        if(glass){
          float facing=clamp(dot(normalView,eyeDirection),0.,1.);
          float bulb=smoothstep(.04,1.,facing);
          vec3 core=vec3(.69,.61,.43)*pow(facing,8.);
          emission+=(albedo*(.17+.75*bulb)+core)*glow*lampPower;
          albedo*=.25;
        }else emission+=albedo*glow*lampPower;
      `,
      )
      .replace(
        '// lighting',
        `
        vec3 gloss=reflect(-eyeDirection,normalView);
        float glint=pow(max(0.,1.-abs(gloss.y+.28*gloss.x-.17)),9.);
        radiance+=trimMetal*(albedo+.114)*(.107+.49*glint);
        if(glow>.01){
          float rim=clamp(1.-abs(dot(normalView,eyeDirection)),0.,1.);
          rim*=rim;
          radiance+=albedo*(.14+.24*rim)*lampPower;
        }
      `,
      )
    return shader
  }
  return { paint, pulse }
}

// Shape templates never reach the renderer. The builder releases CPU
// templates after the merged geometry is complete.
function shape(name, low) {
  switch (name) {
    case 'disc':
      return R.cylinder(0.5, 0.5, 1, low ? 12 : 24)
    case 'plate':
      return R.cylinder(0.5, 0.5, 1, low ? 24 : 48)
    case 'peg':
      return R.cylinder(0.5, 0.5, 1, low ? 5 : 8)
    case 'hex':
      return R.cylinder(0.5, 0.5, 1, 6)
    case 'cone':
      return R.cylinder(0.31, 0.5, 1, low ? 6 : 11)
    case 'ball':
      return R.sphere(0.5, low ? 7 : 12, low ? 4 : 7)
    case 'globe':
      return R.sphere(0.5, low ? 14 : 24, low ? 8 : 14)
    case 'pearl':
      return R.sphere(0.5, low ? 5 : 8, low ? 3 : 5)
    case 'rim':
      return R.torus(0.47, 0.03, low ? 4 : 6, low ? 16 : 30)
    case 'curl':
      return R.torus(0.42, 0.08, low ? 4 : 6, low ? 14 : 22)
    case 'box':
      return R.box()
    case 'tile':
      return low ? R.box() : R.roundedBox(1, 1, 1, 1, 0.1)
    default:
      throw Error('Unknown fitting ' + name)
  }
}

export function forge(low) {
  const vertices = [],
    normals = [],
    colors = [],
    uv = [],
    indices = []
  const forms = new Map()
  const stack = [new R.Mat4()],
    model = new R.Mat4()
  let depth = 0
  function push(...args) {
    const target = (stack[depth + 1] ??= new R.Mat4())
    target.multiplyMatrices(stack[depth], frame(...args))
    depth++
  }
  function pop() {
    if (!depth) throw Error('Missing fitting frame')
    depth--
  }
  function vertex(x, y, z, nx, ny, nz, metal, glow) {
    const p = zero.set(x, y, z).applyMatrix4(model)
    vertices.push(p.x, p.y, p.z)
    p.set(nx, ny, nz).applyMatrix3(normal).normalize()
    normals.push(p.x, p.y, p.z)
    colors.push(tint.r, tint.g, tint.b)
    uv.push(metal, glow)
  }
  function cast(form, color, transform, metal = 0, glow = 0) {
    if (typeof form === 'string') {
      if (!forms.has(form)) forms.set(form, shape(form, low))
      form = forms.get(form)
    }
    model.multiplyMatrices(stack[depth], transform)
    normal.getNormalMatrix(model)
    tint.set(color)
    const v = form.attributes.position.array,
      n = form.attributes.normal.array
    const base = vertices.length / 3
    for (let i = 0; i < v.length; i += 3)
      vertex(v[i], v[i + 1], v[i + 2], n[i], n[i + 1], n[i + 2], metal, glow)
    if (form.index) for (const id of form.index.array) indices.push(base + id)
    else for (let j = 0; j < v.length / 3; j++) indices.push(base + j)
  }
  function part(
    form,
    color,
    x,
    y,
    z,
    w,
    h = w,
    d = w,
    rx = 0,
    ry = 0,
    rz = 0,
    metal = 0,
    glow = 0,
  ) {
    cast(form, color, frame(x, y, z, rx, ry, rz, w, h, d), metal, glow)
  }
  function rod(color, ax, ay, az, bx, by, bz, width, metal = 0, glow = 0) {
    cast('peg', color, link(ax, ay, az, bx, by, bz, width), metal, glow)
  }
  function facet(color, a, b, c, metal = 0, glow = 0) {
    model.copy(stack[depth])
    normal.getNormalMatrix(model)
    tint.set(color)
    const k = vertices.length / 3
    const ab = point.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const ac = stretch.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    ab.cross(ac).normalize()
    for (const v of [a, b, c]) vertex(...v, ab.x, ab.y, ab.z, metal, glow)
    indices.push(k, k + 1, k + 2)
  }
  function finish() {
    if (depth) throw Error('Unclosed fitting frame')
    for (const form of forms.values()) form.dispose()
    forms.clear()
    return new R.Geometry({ positions: vertices, normals, colors, uv, indices })
  }
  return { low, push, pop, part, rod, facet, finish }
}

// Each rig owns its geometry. A single shared finish handles all solid
// parts. The light halos own a small independent unlit program.
export function rig(owner, name, low) {
  const root = new R.Group(),
    { paint, pulse } = metalwork()
  root.name = name
  owner.add(root)
  function piece(label, draw, count = 0, parent = root) {
    const b = forge(low)
    draw(b)
    const geometry = b.finish()
    const mesh = count ? new R.Instances(geometry, paint, count) : new R.Mesh(geometry, paint)
    mesh.name = label
    mesh.castShadow = false
    mesh.receiveShadow = true
    if (count) {
      mesh.instanceMatrix.setUsage(R.DynamicDrawUsage)
      mesh.frustumCulled = false
    }
    parent.add(mesh)
    return mesh
  }
  function dispose() {
    root.removeFromParent()
    root.traverse(node => {
      node.geometry?.dispose()
      if (node.isInstancedMesh) node.dispose()
      if (node.material && node.material !== paint) node.material.dispose()
    })
    paint.dispose()
  }
  return { root, low, paint, pulse, piece, dispose }
}

// Tubular wire with a fixed topology and a continuous cross section.
// Each segment chain keeps its own two endpoint collars under the bolt.
export function wire(hardware, runs, intervals, radius, color) {
  const sides = hardware.low ? 4 : 6
  const count = runs * (intervals + 1) * sides
  const positions = new Float32Array(count * 3),
    normals = positions.slice(),
    colors = positions.slice()
  const indices = [],
    cs = [],
    sn = []
  tint.set(color)
  for (let i = 0; i < count; i++) tint.toArray(colors, 3 * i)
  for (let j = 0; j < sides; j++) {
    cs.push(Math.cos((TAU * j) / sides))
    sn.push(Math.sin((TAU * j) / sides))
    for (let i = 0; i < runs * (intervals + 1); i++) {
      if (i % (intervals + 1) === intervals) continue
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides)
      indices.push(a, b, a + sides, b, b + sides, a + sides)
    }
  }
  const geo = new R.Geometry({
    positions,
    normals,
    colors,
    indices,
    uv: new Float32Array(count * 2),
  })
  const mesh = new R.Mesh(geo, hardware.paint)
  mesh.name = 'Copper lamp cord'
  mesh.frustumCulled = false
  hardware.root.add(mesh)
  for (const name of ['position', 'normal']) geo.attributes[name].setUsage(R.DynamicDrawUsage)
  function ring(i, x, y, z, dx, dy, dz) {
    const projected = Math.max(0.00001, Math.hypot(dy, dz))
    const s = 1 / projected,
      f = 1 / Math.hypot(dx, projected)
    for (let j = 0; j < sides; j++) {
      const k = 3 * (i * sides + j)
      const nx = cs[j] * projected * f,
        ny = (sn[j] * dz - cs[j] * dx * dy * f) * s,
        nz = (-sn[j] * dy - cs[j] * dx * dz * f) * s
      normals[k] = nx
      normals[k + 1] = ny
      normals[k + 2] = nz
      positions[k] = x + radius * nx
      positions[k + 1] = y + radius * ny
      positions[k + 2] = z + radius * nz
    }
  }
  function upload() {
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true
  }
  return { ring, upload }
}

export function halos(owner, count) {
  const p = new Float32Array(12 * count),
    c = p.slice(),
    sizes = p.slice()
  const uv = [],
    indices = []
  for (let i = 0; i < count; i++) {
    const a = 4 * i
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
    uv.push(-1, -1, 1, -1, 1, 1, -1, 1)
  }
  const geometry = new R.Geometry({ positions: p, colors: c, normals: sizes, uv, indices })
  const material = new R.Program({
    transparent: true,
    blending: 'add',
    depthTest: true,
    depthWrite: false,
    vertexShader: `
    varying vec2 offset;
    varying vec3 energy;
    void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);
      eye.xy+=uv*normal.x;
      eye.z+=normal.y;
      offset=uv;
      energy=color;
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    varying vec2 offset;
    varying vec3 energy;
    void main(){
      float r=dot(offset,offset);
      if(r>1.) discard;
      float falloff=max(0.,exp(-4.3*r)-.014);
      gl_FragColor=vec4(energy,falloff*.39);
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new R.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.name = 'Lantern glass · halo'
  owner.add(mesh)
  for (const id of ['position', 'normal', 'color'])
    geometry.attributes[id].setUsage(R.DynamicDrawUsage)
  return {
    mesh,
    set(i, x, y, z, colour, intensity, radius) {
      for (let j = 0; j < 4; j++) {
        const k = 12 * i + 3 * j
        p[k] = x
        p[k + 1] = y
        p[k + 2] = z
        c[k] = colour.r * intensity
        c[k + 1] = colour.g * intensity
        c[k + 2] = colour.b * intensity
        sizes[k] = radius
        sizes[k + 1] = radius * 0.19
      }
    },
    upload() {
      for (const id of ['position', 'normal', 'color']) geometry.attributes[id].needsUpdate = true
    },
  }
}
