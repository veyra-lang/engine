import { deckPlank, storyCloth } from './bake.mjs'
import { stone, cloth, crumb, conserve, spoon, noise2, enamel, hammered } from './bake.mjs'
import * as R from '@veyra-lang/engine/render'
import { batch, TAU, cream, butter, brass, red, jade, sea, ink, cocoa, clamp } from './kit.mjs'
const tints = [
  ['#f5cb82', '#a55428'],
  ['#dc9550', '#a5572f'],
  ['#ac4846', '#f3d9a1'],
  ['#b6dce9', '#779aae'],
  ['#89cac9', '#4f8795'],
  ['#ee713a', '#9d3e2e'],
  ['#f37762', '#b13546'],
  ['#2d847a', '#234b59'],
  ['#efa133', '#a35824'],
  ['#d49354', '#7e4c36'],
  ['#d3eaca', '#188275'],
  ['#c58a43', '#693c23'],
  ['#e1a158', '#a9632c'],
  ['#73afdb', '#6286be'],
  ['#e0aa63', '#8f5429'],
  ['#d58843', '#693e26'],
  ['#dcb796', '#977052'],
  ['#e1c298', '#8e5638'],
  ['#ab6834', '#7b3d21'],
  ['#d08331', '#a35427'],
  ['#c33638', '#a35427'],
]
const signature = [
  'bread',
  'wood',
  'book',
  'metal',
  'turner',
  'spring',
  'jam',
  'belt',
  'honey',
  'bridge',
  'plate',
  'brass',
  'wafer',
  'ice',
  'high',
  'drum',
  'cobble',
  'runner',
  'spoon',
  'bun',
  'tart',
]
const timber = String.raw`
float woodHash(vec2 q){
 vec3 p=fract(vec3(q.xyx)*.12221); p+=dot(p,p.zyx+31.617);
 return fract((p.x+p.z)*p.y);
}
float grainMap(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 float a=mix(woodHash(i),woodHash(i+vec2(1.,0.)),f.x);
 float b=mix(woodHash(i+vec2(0.,1.)),woodHash(i+vec2(1.)),f.x);
 return mix(a,b,f.y);
}
vec3 maple(vec2 p){
 float plank=floor(p.x),width=fract(p.x);
 float q=woodHash(vec2(plank,73.6));
 float segment=floor(p.y*.35+q);
 float x=width-.21-.58*woodHash(vec2(plank,segment));
 float y=fract(p.y*.35+q)-.5;
 float radius=length(vec2(x,y*2.7));
 float knot=(1.-smoothstep(.0,.47,radius))*smoothstep(.12,.79,woodHash(vec2(segment,plank)));
 float bend=grainMap(p*vec2(3.2,1.3));
 float longWave=.64*grainMap(p*vec2(6.7,.34))+.36*bend;
 float arc=.74*width+.093*longWave+.018*bend+.389*knot;
 float reed=sin(arc*113.+longWave*4.);
 float annual=pow(abs(reed),5.);
 float cracks=grainMap(vec2(arc*127.,p.y*.861));
 float dust=grainMap(p*vec2(252.,138.));
 float edge=1.-smoothstep(.001,.008,min(width,1.-width));
 float heart=1.-smoothstep(.0,.16,radius);
 float ridge=.092*reed+.058*annual;
 vec3 c=vec3(.91,.891,.863)+vec3(.13,.14,.16)*q;
 c*=.98+.146*(longWave-.5)+.158*(cracks-.5)+.074*(dust-.5);
 c*=1.-edge*.61-heart*.27-knot*.061-ridge*(.444+.94*knot);
 return c;
}
`
const roadTerms = {
  wood: `
    albedo*=maple(vec2(x*6.0,d));
 `,
  bread: `
    vec2 uv=vec2(p.x,d);
    float r=grainMap(uv*7.);
    float cell=grainMap(uv*24.+r*2.);
    float dust=grainMap(uv*101.);
    float toast=smoothstep(.388,.479,abs(x-.5)+.024*r);
    float crumb=1.-smoothstep(.077,.236,cell);
    albedo*=1.+(dust-.5)*.167+(r-.5)*.24+(cell-.5)*.134-crumb*.446;
    albedo=mix(albedo,albedo*vec3(.62,.341,.212),toast);
 `,
  bridge: `
    float step=fract(d*1.72);
    float plank=floor(d*1.72);
    float tongue=min(step,1.-step);
    albedo*=maple(vec2(d*1.72,p.x));
    albedo*=.42+.58*smoothstep(.0,.044,tongue);
    float stud=length(vec2((abs(x-.5)-.418)*5.05,(step-.5)*.8));
    albedo=mix(albedo,vec3(.23,.102,.049),1.-smoothstep(.05,.074,stud));
    albedo+=vec3(.11,.074,.04)*(1.-smoothstep(.024,.043,stud));
 `,
  book: `
    float hem=abs(x-.5);
    float corner=min(d,bookLength-d);
    float strip=min((.482-hem)*5.,corner-.112);
    float band=1.-smoothstep(.01,.026,abs(strip-.052));
    float line=1.-smoothstep(.006,.013,abs(strip-.126));
    albedo=mix(albedo,vec3(.95,.63,.17),band+.57*line);
    albedo*=.997+.026*sin(331.*p.x)*cos(286.*d);
 `,
  metal: `
    float stripe=.11*sin(x*14.+d*.28)+.062*cos(103.2*x);
    albedo*=.87+stripe;
    albedo=mix(albedo,vec3(.81,.914,.98),smoothstep(.43,.48,abs(x-.5)));
 `,
  turner: `
    float corner=min(d,bookLength-d);
    vec2 ends=vec2(abs(fract(x*6.+.5)-.5),max(.0,1.42-corner));
    float slit=length(ends);
    if(abs(x-.5)<.427&&slit<.107)discard;
    albedo*=.84+.16*sin(x*7.9);
    albedo+=vec3(.33)*(1.-smoothstep(.105,.142,slit));
 `,
  spring: `
    float r=fract(d*1.87+abs(x-.5)*3.12);
    float stamp=(1.-smoothstep(.146,.172,abs(r-.5)))*step(abs(x-.5),.364);
    albedo=mix(albedo,vec3(1.,.876,.38),stamp);
    emission+=stamp*vec3(.18,.09,.02);
 `,
  jam: `
    albedo+=vec3(.134,.026,.008)*sin(11.*p.x+sin(7.5*d))*sin(13.*d);
    albedo*=1.-.19*smoothstep(.392,.483,abs(x-.5));
 `,
  belt: `
    float tread=fract((d-velocity*moonTime)*1.88);
    albedo*=.63+.37*step(.06,tread);
    float chevron=abs(fract((d-velocity*moonTime)*.58+abs(x-.5)*2.)-.5);
    albedo=mix(albedo,vec3(.93,.65,.243),(1.-smoothstep(.071,.088,chevron))*step(abs(x-.5),.205));
 `,
  honey: `
    float s=sin(p.x*7.6+sin(d*5.36))*cos(4.7*d+.81*sin(7.*p.x));
    albedo*=1.+s*.126;
    albedo+=vec3(.086,.048,.009)*smoothstep(.42,.68,s);
 `,
  plate: `
    float m=abs(abs(x-.5)-.44);
    albedo=mix(albedo,vec3(.025,.176,.22),1.-smoothstep(.009,.014,m));
 `,
  brass: `
    float belt=abs(x-.5);
    albedo*=.82+.1*sin(p.x*53.)+.062*cos(d*4.95);
    albedo=mix(albedo,vec3(.32,.129,.054),1.-smoothstep(.027,.051,abs(belt-.44)));
 `,
  wafer: `
    vec2 grid=abs(fract(vec2(p.x,d)*2.7)-.5);
    float groove=max(grid.x,grid.y);
    albedo*=.72+.33*smoothstep(.22,.38,groove);
 `,
  ice: `
    float crystal=sin(7.*d+2.6*p.x+sin(17.*p.x))*sin(11.*p.x);
    albedo*=1.+crystal*.11;
 `,
}
roadTerms.high = roadTerms.bridge
roadTerms.cobble = stone
roadTerms.wood += deckPlank
roadTerms.book += storyCloth
roadTerms.runner = cloth
roadTerms.spoon = spoon
roadTerms.bread = crumb
roadTerms.bun = crumb
roadTerms.tart = crumb + conserve
roadTerms.brass += hammered
roadTerms.drum = roadTerms.brass
function coat(kind, length, velocity, seed, time) {
  const name = signature[kind]
  const metal = [3, 4, 11, 15].includes(kind)
  const gloss = metal || [6, 8, 10, 13].includes(kind)
  const paint = new R.Standard({
    roughness: gloss ? 0.285 : 0.79,
    metalness: metal ? 0.44 : 0.026,
    side: 'both',
    color: kind === 2 ? ['#c2553f', '#307978', '#a9474b', '#48678a'][seed % 4] : tints[kind][0],
    uniforms: {
      moonTime: time,
      bookLength: { value: length },
      velocity: { value: velocity },
      touchPoint: time.touchPoint,
      wheelLights: time.lights,
      wheelTints: time.tints,
    },
  })
  const optical = gloss
    ? `
    vec3 shine=reflect(-eyeDirection,normalView);
    float band=abs(shine.y*.77+.5*shine.x-.12);
    float bounced=pow(1.-clamp(dot(normalView,eyeDirection),0.,1.),3.);
    radiance+=vec3(.89,.73,.47)*(.15*pow(1.-min(band,1.),13.)+.116*bounced);
 `
    : ''
  paint.patch = shader => {
    shader.fragment = shader.fragment
      .replace(
        'void main(){',
        noise2 +
          timber +
          '\nuniform vec4 wheelLights[2],wheelTints[2];' +
          '\nuniform vec3 touchPoint;\nuniform float moonTime,bookLength,velocity;\nvoid main(){',
      )
      .replace(
        '// surface',
        `
      vec3 p=worldPoint; float x=rawPrimary.x; float d=rawPrimary.y;
      ${roadTerms[name]}
      float edgeLine=smoothstep(.462,.493,abs(x-.5));
      albedo*=1.-.214*edgeLine;
      float brassEdge=1.-smoothstep(.006,.012,abs(abs(x-.5)-.463));
      albedo=mix(albedo,vec3(.984,.811,.41),brassEdge*${kind === 16 || kind === 17 || kind === 18 || kind === 0 || kind > 18 ? '0.' : '.77'});
    `,
      )
      .replace(
        '// lighting',
        optical +
          (metal ? enamel : '') +
          `
      vec3 delta=(worldPoint-touchPoint)*vec3(.69,2.4,1.53);
      radiance*=.173+.827*smoothstep(.047,.449,length(delta));
      // Shade only the real receiving face, including moving slopes.
      if(wheelLights[0].w>0.||wheelLights[1].w>0.){
        for(int i=0;i<2;++i){
          vec4 lamp=wheelLights[i];
          vec3 toLamp=lamp.xyz-worldPoint;
          float d2=dot(toLamp,toLamp), limit2=lamp.w*lamp.w;
          if(d2<limit2){
            float attenuation=1.-d2/limit2;
            float cosine=max(0.,dot(normalView,toLamp)*inversesqrt(max(.02,d2)));
            vec4 hue=wheelTints[i];
            radiance+=(.14+.7*albedo)*hue.rgb*hue.a*attenuation*attenuation*(.36+.84*cosine);
          }
        }
      }
    `,
      )
    return shader
  }
  return paint
}
// The vertices are evaluated with the same crossfall, bend, lift and deck
// edge functions used under the real contact patch, including moving parts.
function surface(root, vm, i, time) {
  const { e, a } = vm,
    d = a.deck,
    kind = d.kind[i],
    length = d.b[i] - d.a[i]
  const n = Math.max(2, Math.ceil(length * 3.47))
  const vertices = (n + 1) * 2
  const pos = new Float32Array(vertices * 3),
    uv = new Float32Array(vertices * 2)
  const indices = []
  const walls = new Float32Array((n + 1) * 12),
    panels = []
  for (let j = 0; j <= n; j++) {
    const u = j / n,
      k = 2 * j
    uv.set([0, u * length, 1, u * length], k * 2)
    if (j < n) {
      indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      const base = 4 * j
      for (const edge of [0, 1, 2]) {
        const a = base + edge
        panels.push(a, a + 1, a + 4, a + 4, a + 1, a + 5)
      }
    }
  }
  for (const v of [0, n * 4]) panels.push(v, v + 1, v + 2, v, v + 2, v + 3)
  const top = new R.Geometry({ positions: pos, uv, indices })
  const skirt = new R.Geometry({ positions: walls, indices: panels })
  const material = coat(kind, length, d.carry[i], i, time)
  const side = new R.Standard({
    color: tints[kind][1],
    side: 'both',
    roughness: kind === 2 ? 0.86 : 0.62,
  })
  if ([0, 19, 20].includes(kind))
    side.patch = shader => {
      shader.fragment = shader.fragment
        .replace('void main(){', noise2 + '\nvoid main(){')
        .replace(
          '// surface',
          'vec2 crumb=worldPoint.xz+worldPoint.y*.87; albedo*=.723+.439*foodNoise(crumb*12.7)+.31*foodNoise(crumb*32.1);',
        )
      return shader
    }
  if (kind === 2)
    side.patch = shader => {
      shader.fragment = shader.fragment.replace(
        '// surface',
        'albedo*=.83+.18*sin(worldPoint.y*152.);',
      )
      return shader
    }
  const face = new R.Mesh(top, material),
    frame = new R.Mesh(skirt, side)
  face.castShadow = face.receiveShadow = frame.castShadow = frame.receiveShadow = true
  face.frustumCulled = frame.frustumCulled = false
  face.name = 'Ride ' + signature[kind] + ' ' + i
  frame.name = 'Edge ' + i
  root.add(face, frame)
  function sync() {
    for (let j = 0; j <= n; j++) {
      const s = d.a[i] + (j * length) / n
      const x = e.lane(i, s),
        w = e.widthAt(i, s) * 0.5
      const l = x - w,
        r = x + w
      const y = e.heightAt(i, l, s),
        h = e.heightAt(i, r, s)
      const bottom = d.depth[i]
      const k = j * 6
      pos[k] = l
      pos[k + 1] = y
      pos[k + 2] = -s
      pos[k + 3] = r
      pos[k + 4] = h
      pos[k + 5] = -s
      const q = j * 12
      walls[q] = l
      walls[q + 1] = y - 0.001
      walls[q + 2] = -s
      walls[q + 3] = l
      walls[q + 4] = y - bottom
      walls[q + 5] = -s
      walls[q + 6] = r
      walls[q + 7] = h - bottom
      walls[q + 8] = -s
      walls[q + 9] = r
      walls[q + 10] = h - 0.001
      walls[q + 11] = -s
    }
    for (const g of [top, skirt]) {
      g.attributes.position.needsUpdate = true
      g.computeVertexNormals()
      g.boundingBox = null
      g.boundingSphere = null
    }
  }
  sync()
  return {
    show(visible) {
      face.visible = frame.visible = visible
      if (visible && d.rate[i]) sync()
    },
    dispose() {
      root.remove(face, frame)
      top.dispose()
      skirt.dispose()
      material.dispose()
      side.dispose()
    },
  }
}
function rim(g, vm, i) {
  const { a, e } = vm,
    d = a.deck,
    { line, part, push, pop } = g
  const kind = d.kind[i],
    length = d.b[i] - d.a[i]
  crests(g, vm, i)
  const curved = d.rise[i] !== 0 || Math.abs(d.curve[i]) + 0.08 * Math.abs(d.dip[i]) > 0.001
  const steps = curved ? Math.max(3, Math.ceil(length * 0.8)) : 1
  const blocks = [0, 1, 2, 7, 9, 10, 11, 12, 14, 15].includes(kind)
  if (blocks)
    for (const side of [-1, 1]) {
      let ax = 0,
        ay = 0,
        az = 0
      for (let j = 0; j <= steps; j++) {
        const z = d.a[i] + (length * j) / steps
        const x = e.lane(i, z) + side * e.widthAt(i, z) * 0.5
        const y = e.heightAt(i, x, z)
        if (j > 0) {
          line(
            kind === 2 ? '#8f3d2c' : '#a56638',
            ax,
            ay - 0.058,
            -az,
            x,
            y - 0.058,
            -z,
            0.075,
            'bark',
            'block',
          )
          if (kind === 2)
            line('#693432', ax, ay - d.depth[i], -az, x, y - d.depth[i], -z, 0.077, 'bark', 'block')
        }
        ax = x
        ay = y
        az = z
      }
    }
  if (kind === 9 || kind === 14) {
    const ranges = Math.ceil(length / 1.94)
    for (const side of [-1, 1]) {
      let endX, endY, endZ
      for (let j = 0; j <= ranges; j++) {
        const s = d.a[i] + (length * j) / ranges
        const x = e.lane(i, s) + side * (e.widthAt(i, s) * 0.5 + 0.078)
        const y = e.heightAt(i, x, s)
        part('pipe', '#995128', x, y + 0.018, -s, 0.179, 1.376, 0.177, 'bark')
        for (let k = 0; k < 3; k++)
          part('pipe', cream, x, y + 0.463 + 0.044 * k, -s, 0.221, 0.044, 0.221, 'braid')
        part('taper', '#c68644', x, y + 0.681, -s, 0.194, 0.074, 0.192, 'bark')
        if (j > 0) {
          line('#733b25', x, y - 0.233, -s, endX, endY - 0.233, -endZ, 0.177, 'bark')
          const u = (x + endX) * 0.5,
            v = (s + endZ) * 0.5,
            h = (y + endY) * 0.5 + 0.343
          line('#ebbc74', x, y + 0.527, -s, u, h, -v, 0.066, 'braid')
          line('#ebbc74', u, h, -v, endX, endY + 0.527, -endZ, 0.066, 'braid')
          part(
            'flag',
            j % 2 ? red : cream,
            u + 0.023 * side,
            h - 0.142,
            -v,
            0.319,
            0.351,
            0.38,
            'cloth',
            0,
            Math.PI * 0.5,
            0.136 * side,
          )
        }
        endX = x
        endZ = s
        endY = y
      }
    }
  }
  if (kind === 4) {
    const s = (d.a[i] + d.b[i]) * 0.5,
      x = e.lane(i, s),
      y = e.heightAt(i, x, s)
    line('#87b0be', x + 1.91, y - 0.124, -s, x + 5.23, y + 0.8, -s, 0.65, 'brass', 'block', 0.171)
    line('#963a28', x + 5.1, y + 0.8, -s, x + 9.34, y + 1.65, -s, 0.99, 'bark', 'pillow', 0.572)
    part('bead', butter, x + 6.04, y + 1.26, -s, 0.14, 0.15, 0.13, 'brass')
  }
  if (kind === 3 || kind === 18) {
    for (const sign of [-1, 1]) {
      const count = Math.ceil(length)
      for (let j = 0; j < count; j++) {
        const p = d.a[i] + (j * length) / count,
          q = d.a[i] + ((j + 1) * length) / count
        const x = e.lane(i, p) + sign * e.widthAt(i, p) * 0.5,
          l = e.lane(i, q) + sign * e.widthAt(i, q) * 0.5
        line(
          kind === 18 ? '#c98646' : '#aad2dd',
          x,
          e.heightAt(i, x, p),
          -p,
          l,
          e.heightAt(i, l, q),
          -q,
          kind === 18 ? 0.219 : 0.147,
          kind === 18 ? 'bark' : 'brass',
        )
      }
    }
  }
  if (d.launch[i] !== 0) {
    const s = d.b[i] - 0.95,
      x = e.lane(i, s),
      y = e.heightAt(i, x, s)
    const manual = d.launch[i] < 0
    for (const sign of [-1, 1]) {
      const edge = x + sign * e.widthAt(i, s) * 0.503
      part('pipe', manual ? sea : red, edge, y + 0.362, -s, 0.077, 0.96, 0.077, 'bark')
      part('bead', butter, edge, y + 0.878, -s, 0.167, 0.167, 0.167, 'light')
      part(
        'flag',
        manual ? jade : red,
        edge + 0.241 * sign,
        y + 0.55,
        -s,
        0.448,
        0.437,
        0.39,
        'cloth',
      )
    }
    if (manual) {
      push(x, y + 0.045, -s, Math.atan(e.grade(i, s)))
      for (let k = 0; k < 3; k++)
        for (const a of [-1, 1]) {
          line(
            cream,
            0,
            0.0,
            -0.52 + k * 0.5,
            a * 0.62,
            0.0,
            -0.14 + k * 0.5,
            0.123,
            'light',
            'block',
          )
        }
      pop()
    }
  }
}
// Brass fittings stand out on the bright fairground and the night pier.
// All four charms share the marker batch and the existing pottery, metal
// and light materials. Their silhouettes carry the meaning without colour.
const powerColour = ['#ff7728', '#b776ff', '#ed4268', '#00bde1']
function charm(g, kind, t, fine) {
  const { part, push, pop, line } = g
  if (kind === 10) {
    // Orange airscrew with folded tips and an ivory stripe on each blade.
    part('ring', sea, 0, 0, -0.07, 1.12, 1.12, 0.9, 'pot')
    part('rim', butter, 0, 0, -0.016, 1.108, 1.108, 0.8, 'light')
    for (let k = 0; k < 3; k++) {
      push(0, 0, 0, 0, 0, t * 3.9 + (k * TAU) / 3)
      part('drop', '#ff6517', -0.04, 0.3, 0, 0.271, 0.47, 0.162, 'pot', -0.14, 0.22, 0.27)
      if (fine) {
        part('pillow', cream, -0.072, 0.397, 0.04, 0.229, 0.058, 0.094, 'pot', 0, 0.22, 0.27)
        part('bead', butter, -0.096, 0.48, 0.011, 0.151, 0.095, 0.11, 'light')
      }
      pop()
    }
    part('pipe', brass, 0, 0, 0.063, 0.321, 0.224, 0.321, 'brass', Math.PI / 2)
    part('drop', '#fff1aa', 0, 0, 0.17, 0.256, 0.256, 0.153, 'light')
  } else if (kind === 11) {
    // A broad quill and paired cut vanes. The tip points up the jump.
    push(0, -0.033, 0, 0.03, 0, -0.48 + 0.073 * Math.sin(2.2 * t))
    part('drop', '#793595', 0, 0.134, -0.023, 0.496, 0.977, 0.19, 'pot')
    part('drop', '#ffd6fb', 0.023, 0.156, 0.034, 0.391, 0.854, 0.146, 'light')
    for (const sign of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const y = -0.208 + 0.149 * k
        const reach = 0.137 + 0.042 * Math.sin(0.7 * k)
        part(
          'drop',
          sign > 0 ? '#de9fff' : '#ae67de',
          sign * reach,
          y,
          0.081,
          0.148,
          0.407 - k * 0.021,
          0.103,
          'pot',
          0,
          0,
          -sign * 0.78,
        )
      }
    }
    line(brass, 0, -0.623, 0.138, 0, 0.42, 0.138, 0.063, 'brass')
    part('loop', butter, 0, -0.551, 0.137, 0.212, 0.212, 0.392, 'brass')
    pop()
  } else if (kind === 12) {
    // A fluted scallop guards a single pearl.
    for (let k = -3; k <= 3; k++) {
      push(0, -0.352, 0, 0, 0, 0.356 * k)
      const reach = 0.897 - 0.037 * Math.abs(k)
      part('drop', k % 2 ? '#f34f74' : '#ff8b87', 0, reach * 0.51, 0, 0.283, reach, 0.221, 'pot')
      if (fine) part('drop', '#ffcc98', 0, reach * 0.596, 0.093, 0.05, reach * 0.56, 0.037, 'brass')
      pop()
    }
    part('pillow', brass, 0, -0.364, 0, 0.543, 0.172, 0.381, 'brass')
    part('drop', '#fff6db', 0, -0.121, 0.201, 0.407, 0.418, 0.409, 'pot')
    part('bead', '#ffffff', -0.066, -0.064, 0.376, 0.086, 0.082, 0.069, 'light')
  } else {
    // Anchor flukes, crossbar and shackle. Keep the sky visible between them.
    const blue = '#00a2be'
    part('loop', brass, 0, 0.413, 0, 0.335, 0.335, 0.731, 'brass')
    part('pipe', blue, 0, -0.066, 0, 0.149, 0.798, 0.149, 'pot')
    line(sea, -0.303, 0.193, 0, 0.303, 0.193, 0, 0.115, 'pot')
    part('bead', butter, 0, -0.383, 0, 0.207, 0.211, 0.183, 'brass')
    for (const sign of [-1, 1]) {
      part('bead', '#a8feff', 0.301 * sign, 0.192, 0, 0.131, 0.142, 0.134, 'light')
      line(blue, 0, -0.4, 0, 0.322 * sign, -0.297, 0, 0.149, 'pot')
      line(blue, 0.306 * sign, -0.315, 0, 0.45 * sign, -0.083, 0, 0.133, 'pot')
      part(
        'cone',
        '#28d9e8',
        sign * 0.417,
        -0.082,
        0,
        0.322,
        0.337,
        0.261,
        'pot',
        0,
        0,
        -sign * 0.42,
      )
    }
  }
}

function pickup(g, vm, index, kind, x, y, z, t) {
  const { part, push, pop } = g
  const { e, s, a } = vm
  const tint = powerColour[kind - 10]
  const at = -z
  const distance = at - s.cs
  if (a.gate.taken[index]) {
    if (t && s.lastPower === kind && s.sailAge < 44 && distance > -4.1) {
      const f = s.sailAge / 44
      const scale = 0.173 * (1 - f)
      for (let i = 0; i < 9; i++) {
        const u = (TAU * i) / 9
        const r = 0.37 + 1.04 * f
        part(
          'chip',
          i % 2 ? tint : cream,
          x + Math.sin(u) * r,
          y + 0.98 + (1.1 + Math.cos(u)) * f,
          z + Math.cos(u) * r,
          scale,
          scale * 1.47,
          scale,
          'light',
        )
      }
    }
    return
  }
  const time = t ? t * 3.41 + index : 0
  const k = a.gate.block[index]
  const slope = Math.atan(e.grade(k, at))
  push(x, y + 0.047, z, slope, 0, Math.atan(a.deck.tilt[k]))
  part('ring', tint, 0, 0, 0, 1.37, 1.37, 0.414, 'light', Math.PI / 2)
  part('rim', cream, 0, 0.005, 0, 1.083, 1.083, 0.414, 'light', Math.PI / 2)
  pop()
  const bob = 1.316 + Math.sin(time) * 0.089
  push(x, y + bob, z, -0.066, 0.32 * Math.sin(time * 0.61), 0.064 * Math.sin(time))
  charm(g, kind, t, distance < 15)
  if (distance < 19)
    for (const sign of [-1, 1]) {
      const dy = sign * 0.137 * Math.sin(time * 0.75)
      part('chip', tint, 0.728 * sign, dy, 0, 0.126, 0.287, 0.105, 'light')
      part('chip', cream, 0.728 * sign, dy, 0, 0.237, 0.072, 0.105, 'light')
    }
  pop()
}

// The bell cage travels with its red mooring and falls silent after a hit.
function bellBuoy(g, x, y, z, p, j, t) {
  const { part, push, pop } = g
  const down = p.hit[j] > 0 ? 0.54 : 1
  const radius = p.size[j] * 2
  push(x, y + 0.015, z, 0, 0, -0.066 * p.side[j], radius)
  part('loop', red, 0, 0.133, 0, 1.04, 1.04, 1.71, 'pot', Math.PI / 2)
  part('taper', red, 0, 0.281, 0, 0.73, 0.49, 0.73, 'pot')
  part('pipe', cream, 0, 0.266, 0, 0.708, 0.102, 0.708, 'pot')
  for (const sign of [-1, 1])
    part('bar', sea, 0.207 * sign, 0.54 * down, 0, 0.052, 0.679 * down, 0.052, 'brass')
  part('pipe', red, 0, 0.94 * down, 0, 0.492, 0.118, 0.492, 'pot')
  part('bead', '#fff6be', 0, 1.056 * down, 0, 0.215, 0.173, 0.215, 'light')
  push(0, 0.89 * down, 0, 0, 0, 0.22 * Math.sin(t * 3.17) * p.side[j])
  part('taper', butter, 0, -0.136, 0, 0.334, 0.254, 0.333, 'brass')
  part('bead', brass, 0, -0.301, 0, 0.087, 0.101, 0.082, 'brass')
  pop()
  pop()
}

// Keep the wheel and the player's paws clear. The four feedback paths
// hug the axle, trail the tread or flank the pressure patch.
function wake(g, vm, t) {
  const { s, e } = vm
  if (s.phase !== 0 || s.side) return
  const thrust = Math.min(1, e.powerLeft(10) / 38)
  const plume = Math.min(1, e.powerLeft(11) / 38)
  const shell = Math.min(1, e.powerLeft(12) / 44)
  const keel = Math.min(1, e.powerLeft(13) / 36)
  const burst = s.shieldFlash / 68
  if (!(thrust || plume || shell || keel || burst)) return
  const { part, push, pop, line } = g
  push(s.cx, s.cy, -s.cs, 0, -s.yaw, -s.lean)
  for (const sign of [-1, 1]) {
    if (thrust && s.vs > 1.6) {
      const wind = thrust * Math.min(1, s.vs / 9)
      for (let k = 0; k < 6; k++) {
        const f = (t * 1.67 + k * 0.317 + sign * 0.077 + 1) % 1
        const pinch = Math.sin(Math.PI * f)
        const x = sign * (0.27 + 0.391 * f + 0.088 * Math.sin(k))
        const y = -0.339 + 0.179 * Math.sin(k * 14.7) + 0.13 * f * f
        const z = 0.581 + f * 1.496 * wind
        const w = (0.014 + 0.053 * pinch) * wind
        part(
          'drop',
          k % 2 ? '#ff9524' : '#fff3af',
          x,
          y,
          z,
          w,
          w,
          0.508 * pinch * wind,
          'light',
          -0.079 * f,
          sign * 0.21,
        )
      }
    }
    if (plume)
      for (let k = 0; k < 3; k++) {
        const x = (0.454 + k * 0.117) * sign
        const y = 0.148 + 0.112 * Math.cos(5.4 * t) + 0.113 * k
        part(
          'drop',
          k === 1 ? '#fff1fd' : '#da96ff',
          x,
          y,
          0.288,
          0.111 * plume,
          (0.52 - k * 0.044) * plume,
          0.132 * plume,
          'pot',
          0.41,
          0,
          -sign * 0.56,
        )
      }
    if (shell || burst) {
      const r = 1.65 + (burst && t ? 1 - burst : 0)
      const extent = Math.max(shell, burst)
      part(
        'rim',
        burst ? '#fff6db' : '#ffb8bb',
        0.366 * sign,
        0,
        0,
        r,
        r,
        0.615 * extent,
        'light',
        0,
        Math.PI / 2,
      )
      const phase = t * 1.975 + 0.18 * sign
      for (let k = 0; k < 3; k++) {
        const arc = phase + (k * TAU) / 3
        const rad = 0.113 * extent
        part(
          'bead',
          k ? '#ff84aa' : cream,
          0.366 * sign,
          0.481 * r * Math.cos(arc),
          0.481 * r * Math.sin(arc),
          rad,
          rad,
          rad,
          'light',
        )
      }
    }
    if (keel && s.grounded) {
      const h = Math.atan(e.grade(s.support, s.contactS))
      push(0.422 * sign, -0.631, 0, h, 0, 0)
      part('pillow', '#1c7d91', 0, 0, 0, 0.173 * keel, 0.122 * keel, 0.961, 'pot')
      part('block', '#53f1ff', 0, 0.058, 0, 0.119 * keel, 0.041 * keel, 0.977, 'light')
      pop()
    }
  }
  pop()
}

function crossing(g, vm, i) {
  const {
    a: { deck: d },
    e,
  } = vm
  const { part, line } = g
  const begin = d.a[i],
    end = d.b[i],
    span = end - begin
  const lifting = d.effect[i] === 5
  const y0 = d.y0[i]
  for (const sign of [-1, 1]) {
    const x0 = d.x0[i] + sign * (d.w0[i] * 0.5 + 0.15)
    const x1 = d.x1[i] + sign * (d.w1[i] * 0.5 + 0.15)
    if (lifting) {
      // The counterweight descends as the front of the bridge rises.
      const tip = d.y1[i]
      const mast = y0 + 3.17
      const weight = y0 + 1.89 - (tip - y0) * 0.69
      part('taper', jade, x0, y0 + 1.32, -begin, 0.321, 3.89, 0.314, 'pot')
      part('gear', brass, x0, mast, -begin, 0.625, 0.625, 0.175, 'brass', tip - y0, Math.PI / 2)
      part('pipe', butter, x0, y0, -begin, 0.591, 0.345, 0.591, 'brass', 0, 0, Math.PI / 2)
      line(sea, x0, mast, -begin, x1, tip, -end, 0.053, 'brass')
      line(sea, x0, mast, -begin, x0, weight, -begin + 0.423, 0.064, 'brass')
      part('taper', red, x0, weight, -begin + 0.423, 0.486, 0.683, 0.486, 'pot')
      part('bead', butter, x1, tip + 0.027, -end, 0.237, 0.252, 0.237, 'light')
    } else {
      const y = y0 + d.y[i]
      const lit = d.elapsed[i] > 26 ? '#ff472e' : '#ffda86'
      for (let j = 0; j < 8; j++) {
        const q = begin + span * ((j + 0.5) / 8)
        const x = e.lane(i, q) + sign * (0.5 * e.widthAt(i, q) + 0.08)
        part(
          'pillow',
          j % 2 ? red : cream,
          x,
          y - 0.054,
          -q,
          0.378,
          0.324,
          span * 0.116,
          'pot',
          0,
          Math.atan2(x0 - x1, span),
        )
        part('bead', lit, x, y + 0.127, -q, 0.159, 0.141, 0.159, 'light')
      }
      part('pipe', sea, x0, y + 0.691, -begin, 0.108, 1.672, 0.108, 'pot')
      part('loop', red, x0, y + 1.605, -begin, 1.041, 1.041, 1.31, 'pot')
      part('pipe', cream, x0, y + 1.605, -begin, 0.868, 0.133, 0.868, 'pot', Math.PI / 2)
      for (let k = 0; k < 2; k++)
        for (const dir of [-1, 1]) {
          const at = y + 1.445 + 0.258 * k
          line(
            red,
            x0,
            at,
            -begin + 0.1,
            x0 + dir * 0.228,
            at + 0.169,
            -begin + 0.1,
            0.111,
            'pot',
            'block',
          )
        }
    }
  }
}

function crests(g, vm, i) {
  const {
    a: { deck: d },
    e,
  } = vm
  const { line, part } = g
  if (!d.rise[i]) return
  // Stitch the shoulder through a material change without cutting a corner.
  const start = d.h0[i],
    end = d.h1[i],
    peak = d.hc[i]
  for (const side of [-1, 1]) {
    const width = at => e.lane(i, at) + side * (0.5 * e.widthAt(i, at) - 0.147)
    if (peak >= d.a[i] && peak < d.b[i]) {
      const x = width(peak) + side * 0.196
      const y = e.heightAt(i, x, peak)
      part('bar', sea, x, y + 0.301, -peak, 0.09, 0.691, 0.09, 'pot')
      part('bead', butter, x, y + 0.673, -peak, 0.2, 0.204, 0.2, 'light')
    }
    for (let k = 0; k < 12; k++) {
      const step = (end - start) / 12
      const a = Math.max(d.a[i], start + (k + 0.13) * step)
      const b = Math.min(d.b[i], start + (k + 0.83) * step)
      if (b <= a) continue
      const p = width(a),
        q = width(b)
      line(
        k % 2 ? cream : '#ff7644',
        p,
        e.heightAt(i, p, a) + 0.039,
        -a,
        q,
        e.heightAt(i, q, b) + 0.039,
        -b,
        0.093,
        'pot',
        'block',
      )
    }
  }
}

function token(g, vm, j, t, reduced) {
  const { a, s, e } = vm,
    p = a.gate
  const { part, line, push, pop } = g
  const kind = p.kind[j],
    x = e.gateX(j),
    y = e.gateY(j),
    z = -p.s[j],
    r = p.size[j]
  switch (kind) {
    case 5:
      bellBuoy(g, x, y, z, p, j, reduced ? 0 : t)
      break
    case 10:
    case 11:
    case 12:
    case 13:
      pickup(g, vm, j, kind, x, y, z, reduced ? 0 : t)
      break
    case 6: {
      if (s.found & (1 << p.id[j])) return
      push(x, y, z, 0.076 * Math.sin(t * 4.1), Math.sin(t * 3.13 + j) * 0.63)
      part('loop', brass, 0, 0, 0, 0.724, 0.724, 1.031, 'brass')
      part('ring', '#fff6c1', 0, 0, 0.054, 0.662, 0.662, 0.591, 'light')
      part('moon', butter, 0, 0, 0.01, 0.46, 0.46, 0.128, 'brass', 0, 0, -0.54)
      part('chip', '#fff7a4', 0.105, 0.023, 0.042, 0.083, 0.121, 0.083, 'light')
      for (let k = 0; k < 6; k++) {
        const a = t * 0.98 + (TAU * k) / 6,
          h = 0.093 * (0.74 + 0.26 * Math.cos(t * 7 + k))
        part(
          'chip',
          k % 2 ? cream : butter,
          0.478 * Math.sin(a),
          0.471 * Math.cos(a),
          0.135 * Math.sin(a * 2),
          h * 0.66,
          h,
          h * 0.73,
          'light',
        )
      }
      pop()
      break
    }
    case 1:
    case 4: {
      const active = p.hit[j] === 0
      const base = active ? y + r : y + r * 0.42
      push(x, base, z, 0.0, t * 1.7, -p.dx[j] / r)
      part('puff', kind === 1 ? '#779933' : '#d83643', 0, 0, 0, r * 2, r * 1.91, r * 2, 'sweet')
      part(
        'drop',
        kind === 1 ? '#963526' : '#698438',
        0,
        0.116 * r,
        r * 0.93,
        r * 0.61,
        r * 0.59,
        r * 0.239,
        'pulp',
      )
      part(
        'drop',
        '#83a845',
        0.082 * r,
        0.96 * r,
        0.0,
        0.76 * r,
        0.264 * r,
        0.374 * r,
        'cloth',
        0,
        0.22,
        0.46,
      )
      part('bar', cocoa, 0, r * 0.98, 0, r * 0.1, r * 0.48, r * 0.1, 'bark')
      pop()
      break
    }
    case 2: {
      push(x, y + r, z, 0, 0.04 * Math.sin(t), -0.024)
      part('pipe', '#d99556', 0, 0, 0, r * 2, r * 4.86, r * 2, 'bark', 0, 0, Math.PI * 0.5)
      for (const sign of [-1, 1]) {
        part(
          'pipe',
          red,
          sign * r * 2.97,
          0,
          0,
          r * 0.62,
          r * 1.27,
          r * 0.62,
          'bark',
          0,
          0,
          Math.PI * 0.5,
        )
        part(
          'pipe',
          brass,
          sign * r * 2.4,
          0,
          0,
          r * 1.84,
          0.119,
          r * 1.84,
          'brass',
          0,
          0,
          Math.PI * 0.5,
        )
      }
      pop()
      break
    }
    case 3: {
      push(x, y + 0.065, z, 0, t * 2.9, 0.038 * p.side[j])
      part('pipe', sea, 0, 2.638, 0, 0.197, 3.8, 0.197, 'brass')
      part('block', red, 0, 4.35, 0, 0.561, 1.7, 0.54, 'pot')
      for (let k = 0; k < 6; k++)
        part('loop', '#c7dfe6', 0, 0.731, 0, r * 1.98, 1.398, 0.437, 'brass', 0, (TAU * k) / 12)
      part('pipe', brass, 0, 1.3, 0, 0.431, 0.2, 0.434, 'brass')
      pop()
      break
    }
    case 8:
    case 9: {
      if (kind === 8 && p.id[j] === 0) return
      const goal = kind === 9,
        valid = goal ? s.phase === 2 : !!a.mark.lit[p.id[j]]
      const w = goal ? 3.44 : e.widthAt(p.block[j], p.s[j]) * 0.49
      const h = goal ? 5.47 : 2.96
      for (const sign of [-1, 1]) {
        const q = x + w * sign
        part('pipe', sea, q, y + h * 0.47, z, 0.155, h * 1.1, 0.155, 'bark')
        part('bead', butter, q, y + h * 1.079, z, 0.27, 0.25, 0.27, 'brass')
        if (!goal)
          part(
            'flag',
            valid ? jade : red,
            q + sign * 0.39,
            y + h * 0.808,
            z,
            0.699,
            0.613,
            0.68,
            'cloth',
            0,
            0.115 * Math.sin(t * 2.8 + sign),
          )
        for (let k = 0; k < 4; k++)
          part('pipe', k % 2 ? cream : jade, q, y + 0.21 + k * 0.19, z, 0.167, 0.186, 0.167, 'bark')
      }
      if (goal) {
        part('block', sea, x, y + h - 0.016, z, w * 2.17, 0.91, 0.386, 'bark')
        for (let k = 0; k < 23; k++)
          for (let line = 0; line < 2; line++) {
            part(
              'block',
              (k + line) % 2 ? cream : jade,
              x + (0.0 + k - 11) * 0.293,
              y + h - 0.211 + line * 0.343,
              z + 0.183,
              0.296,
              0.351,
              0.033,
              'cloth',
            )
          }
        part('pipe', red, x, y + h, z + 0.19, 1.56, 0.248, 1.56, 'pot', Math.PI * 0.5)
        part('moon', butter, x, y + h, z + 0.34, 1.146, 1.138, 0.102, 'brass', 0, 0, -0.347)
      }
      break
    }
  }
}
// Track markers use the same height and lateral offset as the collision
// model. Work is bounded by the visible distance, even on the last route.
function rewards(g, vm, t) {
  const { s, a, e } = vm
  const p = a.penny
  const { part, push, pop } = g
  for (let i = 0; i < s.moneyCount; i++) {
    const distance = p.s[i] - s.cs
    if (distance > 36) continue
    const age = s.prizeAge / 120
    if (p.taken[i] && (i !== s.lastPickup || age > 0.24)) continue
    const pull = s.attachment === 2 ? e.pullCoin?.(i) : 0
    const flying = pull > 0 && pull <= 1
    // A coin already behind the rider can still be pulled into the shot.
    if (distance < -1.2 && !flying) continue
    const lift = p.taken[i] ? age * 7 : 0.065 * Math.sin(t * 3.4 + i * 0.77)
    const size = p.taken[i] ? Math.max(0.03, 1 - age * 4) : 1
    const angle = Math.sin(t * 3.05 + i * 0.61) * 1.12
    if (flying) {
      const x = e.moneyX(i),
        y = e.moneyY(i) + lift
      push(
        x + (s.cx - x) * pull,
        y + (s.cy + 0.35 - y) * pull + 1.28 * pull * (1 - pull),
        -p.s[i] + distance * pull,
        -0.08,
        angle,
        0.035,
        size,
      )
    } else push(e.moneyX(i), e.moneyY(i) + lift, -p.s[i], -0.08, angle, 0.035, size)
    part('pipe', '#d6761e', 0, 0, 0, 0.411, 0.086, 0.411, 'brass', Math.PI * 0.5)
    // A pulled coin can cross the camera. Strike the back as well.
    const faces = flying ? 2 : 1
    for (let face = 0; face < faces; face++) {
      if (face) push(0, 0, 0, 0, Math.PI)
      part('pipe', '#ffd652', 0, 0, 0.041, 0.37, 0.025, 0.37, 'brass', Math.PI * 0.5)
      if (distance < 24) {
        part('ring', '#fff092', 0, 0, 0.052, 0.346, 0.346, 0.446, 'light')
        part('block', '#cc6314', 0, 0, 0.063, 0.078, 0.199, 0.018, 'pot', 0, 0, -0.074)
        part('block', '#fff75b', -0.025, 0.01, 0.073, 0.042, 0.192, 0.013, 'light', 0, 0, -0.074)
      }
      if (face) pop()
    }
    pop()
  }
}

function cues(g, vm, i, t) {
  const {
    a: { deck: d },
    e,
  } = vm
  if (!d.effect[i]) return
  if (d.effect[i] === 5 || d.effect[i] === 6) return crossing(g, vm, i)
  const { part, push, pop, line } = g
  const a = d.a[i],
    span = d.b[i] - a
  for (let k = 0; k < 4; k++) {
    const z = a + span * (0.14 + 0.24 * k)
    const x = e.lane(i, z),
      y = e.heightAt(i, x, z)
    const size = e.widthAt(i, z) * 0.5
    const bank = Math.atan(d.tilt[i])
    push(x, y + 0.017, -z, Math.atan(e.grade(i, z)), 0, bank)
    if (d.effect[i] === 1) {
      // A dark crack runs in from the edge as this brittle bridge gives.
      const warm = d.elapsed[i] / (120 * d.pull[i])
      const reach = Math.min(size * 1.76, size * (0.376 + warm * 1.37))
      const sign = k % 2 ? -1 : 1
      const x0 = sign * size
      for (let j = 0; j < 3; j++) {
        line(
          '#893d20',
          x0 - (sign * reach * j) / 3,
          0,
          j % 2 ? 0.24 : -0.09,
          x0 - (sign * reach * (j + 1)) / 3,
          0,
          j % 2 ? -0.09 : 0.24,
          0.048 + Math.min(1, warm) * 0.059,
          'bark',
          'block',
          0.048,
        )
      }
      for (const side of [-1, 1])
        part(
          'block',
          warm > 0.76 ? '#ff3e1a' : '#ffe6b4',
          side * (size - 0.078),
          0.006,
          0,
          0.132,
          0.066,
          span * 0.133,
          'light',
          0,
          -0.18,
        )
    } else if (d.effect[i] === 2) {
      part('block', jade, 0, 0.006, 0, 0.071, 0.016, span * 0.222, 'cloth')
      for (const sign of [-1, 1])
        part('bead', butter, sign * (size - 0.126), 0.047, 0, 0.208, 0.159, 0.208, 'brass')
    } else if (d.effect[i] === 4) {
      const sign = Math.sign(d.pull[i])
      const phase = t * 1.26
      const dx = sign * (phase - Math.floor(phase) - 0.5) * 0.81
      for (let j = -1; j < 2; j++)
        for (const r of [-1, 1]) {
          const mid = dx + j * 0.88
          line(
            '#fff0ad',
            mid + sign * 0.21,
            0,
            0,
            mid - sign * 0.21,
            0,
            0.41 * r,
            0.074,
            'light',
            'block',
            0.066,
          )
        }
    } else if (d.effect[i] === 3) {
      for (const side of [-1, 1])
        part(
          'block',
          '#73ffe0',
          side * (size - 0.065),
          0.006,
          0,
          0.08,
          0.037,
          span * 0.178,
          'light',
        )
    }
    pop()
  }
}

export function roadway(world, kit, vm, pools) {
  const root = new R.Group()
  world.add(root)
  const { a, s } = vm,
    time = {
      value: 0,
      touchPoint: { value: new R.Vec3() },
      lights: { value: pools?.centres ?? new Float32Array(8) },
      tints: { value: pools?.colours ?? new Float32Array(8) },
    }
  const tiles = []
  for (let i = 0; i < s.pieces; i++) {
    const geo = surface(root, vm, i, time),
      animated = !!a.deck.rate[i]
    const detail = batch(root, kit, { name: 'Rail ' + i, fixed: !animated })
    if (!animated) {
      rim(detail, vm, i)
      detail.flush()
    }
    tiles.push({ geo, animated, detail })
  }
  const objects = batch(root, kit, { name: 'Markers' })
  function draw(t, reduced = false) {
    time.value = t
    if (s.grounded && s.support >= 0)
      time.touchPoint.value.set(
        s.pressureX,
        vm.e.heightAt(s.support, s.pressureX, s.pressureS),
        -s.pressureS,
      )
    else time.touchPoint.value.set(s.cx, s.cy - vm.e.reach(s.lean), -s.cs)
    for (const [i, tile] of tiles.entries()) {
      const visible = a.deck.a[i] < s.cs + 43 && a.deck.b[i] > s.cs - 9
      tile.geo.show(visible)
      tile.detail.group.visible = visible
      if (visible && tile.animated) {
        tile.detail.begin()
        rim(tile.detail, vm, i)
        tile.detail.flush()
      }
    }
    objects.begin()
    rewards(objects, vm, t)
    wake(objects, vm, reduced ? 0 : t)
    for (let i = 0; i < s.pieces; i++) {
      if (a.deck.a[i] < s.cs + 35 && a.deck.b[i] > s.cs - 4) cues(objects, vm, i, t)
    }
    for (let j = 0; j < s.gates; j++)
      if (a.gate.s[j] > s.cs - 5.2 && a.gate.s[j] < s.cs + 44) token(objects, vm, j, t, reduced)
    objects.flush()
  }
  return {
    draw,
    dispose() {
      for (const q of tiles) {
        q.geo.dispose()
        q.detail.dispose()
      }
      objects.dispose()
      root.removeFromParent()
    },
  }
}
