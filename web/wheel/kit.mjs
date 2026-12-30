import { addFirelight } from './firelight.mjs'
import {
  joinery,
  handwork,
  timber,
  leafFace,
  leafLight,
  clothFibre,
  crust,
  berry,
  berryGlow,
  milk,
  ember,
  silverLining,
} from './smallwork.mjs'
import { noise2, stone, enamel, hammered } from './bake.mjs'
import * as R from '@veyra-lang/engine/render'
import { carvedModels } from './forms.mjs'

export const TAU = 2 * Math.PI
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
export const cream = '#fff0c8',
  butter = '#ffca41',
  brass = '#d58c35',
  pink = '#ff8b89',
  fur = '#b86538',
  red = '#cc4125',
  jade = '#0a8781',
  sea = '#135368',
  cocoa = '#502432',
  ink = '#291a29'
export function random(seed = 12) {
  let state = seed
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}
const rindGrain = `
   float pulp=sin(worldPoint.x*111.+worldPoint.z*67.)*sin(worldPoint.y*137.+worldPoint.x*13.);
   albedo*=1.+.031*pulp;
`
const brushed = `
   vec3 refl=reflect(-eyeDirection,normalView);
   float stripe=pow(abs(sin(refl.y*5.49+.55*refl.x)),16.);
   vec3 env=mix(vec3(.51,.28,.16),vec3(.69,.86,.92),smoothstep(-.5,.57,refl.y));
   float fres=pow(max(0.,1.-dot(eyeDirection,normalView)),3.);
   radiance+=albedo*(.48*env+.3*stripe)+fres*env*(.38+.23*stripe);
`
function gear() {
  const points = []
  for (let k = 0; k < 14; k++)
    for (let j = 0; j < 4; j++) {
      const a = (TAU * (k + [0, 0.13, 0.51, 0.63][j])) / 14,
        r = j === 1 || j === 2 ? 0.5 : 0.398
      points.push([r * Math.cos(a), r * Math.sin(a)])
    }
  return R.extrude(points, { depth: 1 }).translate(0, 0, -0.5)
}
function crescent() {
  const path = []
  for (let i = 0; i <= 22; i++) {
    const a = 1.09 + ((TAU - 2.18) * i) / 22
    path.push([0.5 * Math.cos(a), 0.5 * Math.sin(a)])
  }
  const x = 0.5 * Math.cos(1.09),
    y = 0.5 * Math.sin(1.09)
  for (let i = 1; i < 20; i++) {
    const t = i / 20
    path.push([x - 0.38 * Math.sin(t * Math.PI), (2 * t - 1) * y])
  }
  return R.extrude(path, { depth: 1 }).translate(0, 0, -0.5)
}
function earBowl() {
  const path = [
    [0, -0.09],
    [0.19, -0.078],
    [0.32, -0.041],
    [0.4, 0.035],
    [0.46, 0.12],
    [0.5, 0.158],
  ]
  return R.lathe(path, 25).rotateX(-Math.PI * 0.5)
}
function tintBase(g) {
  const p = g.attributes.position
  if (g.attributes.color) return g
  const c = new Float32Array(p.count * 3)
  for (let j = 0; j < p.count; j++) {
    const h = p.getY(j),
      mix = 0.918 + 0.151 * clamp(h, -0.5, 0.5)
    c[j * 3] = mix
    c[j * 3 + 1] = mix
    c[j * 3 + 2] = mix + 0.043 * (0.5 - h)
  }
  g.setAttribute('color', new R.Attribute(c, 3))
  return g
}
export function library(vm, { low = false } = {}) {
  const models = {
    ...carvedModels(vm, low),
    ...handwork(low),
    box: R.box(),
    felt: R.plane(),
    block: joinery(),
    pillow: R.roundedBox(1, 1, 1, 2, 0.19),
    puff: R.sphere(0.5, low ? 13 : 23, low ? 10 : 17),
    bead: R.sphere(0.5, 9, 7),
    drop: R.sphere(0.5, low ? 11 : 14, low ? 7 : 9),
    bar: R.cylinder(0.5, 0.5, 1, 8),
    pipe: R.cylinder(0.5, 0.5, 1, low ? 18 : 24),
    taper: R.cylinder(0.338, 0.5, 1, 18),
    cone: R.cone(0.5, 1, 12),
    cup: R.cylinder(0.5, 0.364, 1, 28, 1, true),
    dish: R.lathe(
      [
        [0, -0.48],
        [0.22, -0.48],
        [0.34, -0.39],
        [0.45, -0.08],
        [0.5, 0.33],
        [0.498, 0.49],
        [0.47, 0.5],
        [0.438, 0.28],
        [0.39, -0.06],
        [0.24, -0.26],
        [0, -0.27],
      ],
      26,
    ),
    dome: R.sphere(0.5, 23, 10, 0, TAU, 0, Math.PI / 2).scale(1, 2, 1),
    ring: R.torus(0.463, 0.037, low ? 5 : 6, low ? 24 : 30),
    rim: R.torus(0.482, 0.018, low ? 5 : 6, low ? 26 : 34),
    loop: R.torus(0.422, 0.078, low ? 6 : 8, low ? 19 : 24),
    arch: R.torus(0.455, 0.045, 10, 23, Math.PI),
    handle: R.torus(0.44, 0.06, 8, 21, Math.PI),
    rock: R.dodecahedron(0.544),
    chip: R.icosahedron(0.5),
    ear: earBowl(),
    moon: crescent(),
    gear: gear(),
    flag: R.extrude(
      [
        [0, 0],
        [0.5, -1],
        [1, 0],
      ],
      { depth: 0.08 },
    ).translate(-0.5, 0.5, -0.04),
  }
  for (const g of Object.values(models)) tintBase(g)
  function surface(name, options = {}, modify = '', finish = '') {
    const m = new R.Standard({ roughness: 0.72, metalness: 0.012, vertexColors: true, ...options })
    m.name = name
    if (modify || finish)
      m.patch = shader => {
        shader.fragment = shader.fragment
          .replace('void main(){', noise2 + '\nvoid main(){')
          .replace('// surface', modify)
          .replace('// lighting', finish)
        return shader
      }
    return m
  }
  const glint = `
    float fres=pow(1.-clamp(dot(normalView,eyeDirection),0.,1.),3.);
    radiance+=fres*vec3(.19,.132,.066)*(.54+.5*max(normalView.y,0.));
 `
  const materials = {
    shade: new R.Flat({
      vertexColors: true,
      transparent: true,
      opacity: 0.59,
      side: 'both',
      depthWrite: false,
    }),
    steam: new R.Flat({
      vertexColors: true,
      transparent: true,
      opacity: 0.223,
      side: 'both',
      depthWrite: false,
    }),
    matte: surface('Honeyed matte'),
    fur: surface('Velvet nap', { roughness: 0.93 }, rindGrain, glint),
    wax: surface('Cured rind', { roughness: 0.58 }, '', glint),
    cloth: surface('Cotton', { roughness: 0.97, side: 'both' }, clothFibre, glint),
    brass: surface('Brushed copper', { roughness: 0.29, metalness: 0.56 }, hammered, enamel),
    stone: surface('Paving', { roughness: 0.73 }, stone),
    chalk: surface(
      'Limestone',
      { roughness: 0.91, side: 'both' },
      `
       vec2 p=worldPoint.xz+worldPoint.y*vec2(.138,.247);
       float iron=foodNoise(p*2.7);
       float layer=foodNoise(vec2(worldPoint.y*7.7,p.y+iron*.41));
       albedo*=.714+.276*iron+.179*layer;
       albedo=mix(albedo,vec3(.132,.126,.118),.531*smoothstep(.72,.93,layer));
       normalView=combNormal(iron+layer*.34,worldPoint,normalView,.043);
    `,
    ),
    cloud: surface('Cloud bank', { roughness: 1, side: 'both' }, '', silverLining),
    sponge: surface(
      'Open crumb',
      { roughness: 0.83, side: 'both' },
      `
      vec2 grain=worldPoint.xy+worldPoint.z*vec2(.533,.143);
      float fluff=foodBand(grain*17.148);
      float sugar=foodBand(grain*76.5);
      float vent=foodPore(grain*8.491+vec2(fluff,sugar)*.211);
      float tiny=foodPore(grain*19.46+.263*fluff);
      float air=max(vent,.643*tiny);
      float edge=smoothstep(.864,.966,rawPrimary.y+.046*fluff);
      albedo=mix(vec3(.941,.687,.375),vec3(.694,.266,.073),edge);
      albedo*=1.-air*.477+.221*(sugar-.5)+.182*(fluff-.5);
      normalView=combNormal(fluff*.269+sugar*.057-air*.37,worldPoint,normalView,.018);
    `,
    ),
    bread: surface('Scored crust', { roughness: 0.74, side: 'both' }, crust),
    rasp: surface('Drupelets', { roughness: 0.36, side: 'both' }, berry, berryGlow),
    flowered: surface('Rose enamel', { roughness: 0.29, side: 'both' }, milk, enamel),
    wick: surface('Candlelight', { roughness: 0.59, side: 'both' }, ember),
    waterfall: surface(
      'Waterfall',
      { roughness: 0.18, side: 'both' },
      `
       float chain=foodNoise(rawPrimary*vec2(23.,17.));
       albedo+=vec3(.339,.513,.53)*smoothstep(.341,.819,chain);
    `,
      glint,
    ),
    braid: surface(
      'Hemp',
      { roughness: 0.938 },
      `
       vec3 root=worldPoint;
       float turn=sin((root.x+root.y+root.z)*89.+(normalView.x+.93*normalView.z)*4.7);
       albedo*=.916+.22*turn;
    `,
    ),
    conserve: surface(
      'Raspberry preserves',
      { roughness: 0.147, side: 'both' },
      `
       vec2 jam=worldPoint.xy+worldPoint.z*vec2(.618,1.1);
       float jar=foodBand(jam*6.53);
       float pips=foodBand(jam*38.);
       albedo*=.103+.929*jar+.196*pips;
       float lamp=pow(max(0.,dot(eyeDirection,baseNormal)),4.);
       albedo*=.611+.526*lamp;
       albedo+=vec3(.225,.135,.064)*smoothstep(.867,.957,pips);
    `,
      enamel,
    ),
    check: surface(
      'Hand stitched gingham',
      { roughness: 0.933, side: 'both' },
      `
       vec2 checks=rawPrimary*vec2(18.,2.11);
       vec2 warp=step(.51,fract(checks));
       float shade=.51*(warp.x+warp.y);
       albedo=mix(vec3(.924,.815,.62),albedo,shade);
       albedo*=1.+.09*foodWave(checks.x*94.)*foodWave(checks.y*107.);
       albedo*=.821+.261*foodBand(rawPrimary*217.);
    `,
    ),
    towel: surface(
      'Tea towel',
      { roughness: 0.847, side: 'both' },
      `
       float hem=min(rawPrimary.x,1.-rawPrimary.x);
       float inlay=abs(hem-.09),stripe=abs(hem-.151);
       float red=1.-smoothstep(.023,.026,inlay)+1.-smoothstep(.005,.007,stripe);
       albedo=mix(albedo,vec3(.471,.054,.038),red);
       float fibre=.097*foodBand(rawPrimary*225.)+.128*foodWave(rawPrimary.x*219.)*foodWave(rawPrimary.y*369.);
       albedo*=.893+fibre;
       normalView=combNormal(fibre,worldPoint,normalView,.013);
    `,
    ),
    wovenReed: surface(
      'Wicker',
      { roughness: 0.767, side: 'both' },
      `
       vec2 row=rawPrimary*vec2(31.,14.);
       float fiber=foodWave(row.x*6.283+floor(row.y)*3.142);
       float depth=.42+.31*fiber+.14*foodWave(row.y*6.283)+.08*foodWave(row.y*18.849);
       albedo*=.617+.571*depth;
       normalView=combNormal(depth,worldPoint,normalView,.018);
    `,
    ),
    pot: surface('Glaze', { roughness: 0.27, side: 'both' }, '', enamel),
    bark: surface('Plum wood', { roughness: 0.81 }, timber),
    sweet: surface('Conserve', { roughness: 0.27 }, '', glint),
    pulp: surface('Bread', { roughness: 0.91, side: 'both' }, rindGrain),
    botanical: surface('Leaf veins', { roughness: 0.72, side: 'both' }, leafFace, leafLight),
    woven: surface(
      'Woven checks',
      { roughness: 0.95, side: 'both' },
      `
       vec2 grid=worldPoint.xz*1.61+worldPoint.y*.46;
       vec2 woven=smoothstep(.467,.507,fract(grid));
       vec3 clothTint=mix(vec3(.979,.862,.653),albedo,.5*(woven.x+woven.y));
       float stitch=cos(worldPoint.x*266.)*sin(worldPoint.z*243.);
       albedo=clothTint*(1.+.041*stitch);
    `,
    ),
    tile: surface(
      'Glazed tile',
      { roughness: 0.384 },
      `
       vec3 face=abs(normalView);
       vec2 grid=face.y>.64?worldPoint.xz:face.x>.59?worldPoint.zy:worldPoint.xy;
       vec2 uv=grid*.942;
       vec2 f=abs(fract(uv)-.5);
       float seam=smoothstep(.472,.489,max(f.x,f.y));
       float pigment=.973+.116*sin(dot(floor(uv),vec2(36.347,13.71)));
       albedo=mix(albedo*pigment,vec3(.513,.512,.453),seam);
    `,
      glint,
    ),
    water: surface(
      'Sink',
      { roughness: 0.193, side: 'both' },
      `
       float foam=sin(6.*worldPoint.x+cos(7.*worldPoint.z))*cos(16.*worldPoint.z);
       normalView=normalize(normalView+vec3(.11*foam,0.,.132*foam));
       albedo*=1.+.136*foam;
    `,
      brushed,
    ),
    silk: surface(
      'Aerostat silk',
      { roughness: 0.673 },
      `
       float gore=fract(rawPrimary.x*14.);
       float lat=rawPrimary.y;
       float stripe=floor(rawPrimary.x*14.);
       vec3 cloth=mix(albedo,vec3(.923,.722,.413),mod(stripe,2.));
       cloth*=1.-.328*smoothstep(.441,.493,abs(gore-.5));
       float crown=smoothstep(.838,.861,lat);
       float trim=1.-smoothstep(.007,.018,abs(lat-.816));
       float curlicue=1.-smoothstep(.006,.014,abs(lat-.421-.057*cos(rawPrimary.x*43.982)));
       albedo=mix(cloth,vec3(.72,.231,.086),crown);
       albedo=mix(albedo,vec3(1.,.844,.364),max(trim,curlicue));
    `,
      glint,
    ),
    apple: surface(
      'Orchard skin',
      { roughness: 0.366, side: 'both' },
      `
       float fleck=foodWave(worldPoint.x*106.+worldPoint.z*24.)*foodWave(worldPoint.y*88.-worldPoint.z*73.);
       albedo+=vec3(.138,.083,.051)*smoothstep(.85,.96,fleck);
       albedo*=1.+.057*sin(22.*rawPrimary.x+1.4*sin(rawPrimary.y*4.79));
    `,
      glint,
    ),
    shell: surface('Ear bloom', { roughness: 0.92, side: 'both' }, '', glint),
    light: new R.Flat({ vertexColors: true, side: 'both' }),
    pearl: surface('Porcelain', { roughness: 0.26, side: 'both' }),
    ink: surface('Polished', { roughness: 0.219 }),
  }
  const breeze = { value: 0 }
  addFirelight(R, materials, models, surface, breeze)
  tintBase(models.tongue)
  const botanical = materials.botanical
  const leafShader = botanical.patch
  botanical.patch = shader => {
    leafShader(shader)
    shader.uniforms.leafTime = breeze
    shader.vertex = shader.vertex
      .replace('void main(){', 'uniform float leafTime;\nvoid main(){')
      .replace(
        '// world-position',
        'float sway=sin(1.47*leafTime+.73*worldPosition.x+.91*worldPosition.z); worldPosition.xz+=rawPrimary.y*vec2(.024,.012)*sway*smoothstep(.03,3.,worldPosition.y);',
      )
    return shader
  }
  materials.shade.patch = shader => {
    shader.fragment = shader.fragment.replace(
      '// surface',
      'rgba.a*=1.-smoothstep(.082,.496,length(rawPrimary-.5));',
    )
    return shader
  }
  materials.steam.patch = shader => {
    shader.uniforms.steamClock = breeze
    shader.fragment = shader.fragment
      .replace('void main(){', noise2 + '\nuniform float steamClock;\nvoid main(){')
      .replace(
        '// surface',
        `
        vec2 st=rawPrimary-.5;
        float eddy=foodNoise(rawPrimary*3.721+vec2(worldPoint.x,-steamClock*.731));
        float vapour=foodNoise(rawPrimary*6.341+eddy+vec2(worldPoint.z,-steamClock*.835));
        st.x+=.249*(eddy-.5);
        float plume=(1.-smoothstep(.119,.459,length(st)))*smoothstep(.182,.866,vapour);
        rgba.a*=plume*(1.-smoothstep(1.095,3.8,worldPoint.y));
      `,
      )
    return shader
  }
  return {
    low,
    breeze,
    models,
    materials,
    dispose() {
      for (const g of Object.values(models)) g.dispose()
      for (const m of Object.values(materials)) m.dispose()
    },
  }
}

const triangleUp = new R.Vec3(0, 1, 0),
  dir = new R.Vec3(),
  colour = new R.RGB()
const local = new R.Mat4(),
  p = new R.Vec3(),
  q = new R.Quat(),
  rotation = new R.Euler(),
  scale = new R.Vec3()
function compose(x, y, z, rx, ry, rz, w = 1, h = 1, d = 1) {
  local.compose(p.set(x, y, z), q.setFromEuler(rotation.set(rx, ry, rz, 'YXZ')), scale.set(w, h, d))
}
// World decoration is batched by shape, finish and shadow policy. Dynamic
// batches retain their matrix slots and update in place as the rig moves.
export function batch(root, kit, { fixed = false, cast = true, name = '' } = {}) {
  const group = new R.Group()
  group.name = name
  root.add(group)
  const buckets = new Map(),
    frames = Array.from({ length: 14 }, () => new R.Mat4())
  let depth = 0,
    emitShadow = cast
  function begin() {
    for (const slot of buckets.values()) slot.count = 0
    frames[0].identity()
    depth = 0
  }
  function push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, k = 1) {
    compose(x, y, z, rx, ry, rz, k, k, k)
    frames[depth + 1].multiplyMatrices(frames[depth], local)
    depth++
  }
  function pop() {
    depth--
  }
  function submit(form, tone, finish) {
    const dark =
      emitShadow &&
      finish !== 'light' &&
      finish !== 'shade' &&
      finish !== 'corona' &&
      finish !== 'blaze'
    const key = form + '/' + finish + (dark ? '/s' : '')
    let slot = buckets.get(key)
    if (!slot) {
      if (!kit.models[form] || !kit.materials[finish]) throw Error('Unknown art ' + key)
      slot = { form, finish, dark, count: 0, cap: 0, rows: [] }
      buckets.set(key, slot)
    }
    const i = slot.count++
    const row = (slot.rows[i] ??= { transform: new R.Mat4() })
    row.transform.multiplyMatrices(frames[depth], local)
    row.colour = tone
  }
  function part(form, tone, x, y, z, w, h = w, d = w, finish = 'matte', rx = 0, ry = 0, rz = 0) {
    if (w < 0.000002 || h < 0.000002 || d < 0.000002) return
    compose(x, y, z, rx, ry, rz, w, h, d)
    submit(form, tone, finish)
  }
  function line(tone, ax, ay, az, bx, by, bz, w, finish = 'matte', form = 'bar', d = w) {
    dir.set(bx - ax, by - ay, bz - az)
    const length = dir.length()
    if (length < 0.00001) return
    p.set(0.5 * (ax + bx), 0.5 * (ay + by), 0.5 * (az + bz))
    q.setFromUnitVectors(triangleUp, dir.multiplyScalar(1 / length))
    local.compose(p, q, scale.set(w, length, d))
    submit(form, tone, finish)
  }
  function flush() {
    if (depth !== 0) throw Error('Unclosed transform in ' + name)
    for (const slot of buckets.values()) {
      if (slot.count > slot.cap) {
        slot.mesh?.removeFromParent()
        slot.mesh?.dispose()
        slot.cap = fixed ? slot.count : Math.max(3, Math.ceil(slot.count * 1.3))
        const mesh = new R.Instances(kit.models[slot.form], kit.materials[slot.finish], slot.cap)
        mesh.name = name + ' · ' + slot.form + ' ' + slot.finish
        mesh.castShadow = slot.dark
        mesh.receiveShadow = slot.finish !== 'light'
        mesh.frustumCulled = false
        mesh.instanceMatrix.setUsage(fixed ? R.DynamicDrawUsage : R.StreamDrawUsage)
        group.add(mesh)
        slot.mesh = mesh
      }
      const mesh = slot.mesh
      if (!mesh) continue
      mesh.count = slot.count
      mesh.visible = slot.count > 0
      for (let i = 0; i < slot.count; i++) {
        const row = slot.rows[i]
        mesh.setMatrixAt(i, row.transform)
        mesh.setColorAt(i, colour.set(row.colour))
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.boundingSphere = null
      if (fixed) slot.rows.length = 0
    }
  }
  function dispose() {
    group.removeFromParent()
    for (const slot of buckets.values()) slot.mesh?.dispose()
    buckets.clear()
  }
  begin()
  return {
    group,
    begin,
    push,
    pop,
    part,
    line,
    flush,
    dispose,
    shadow(value) {
      emitShadow = !!value
    },
  }
}
