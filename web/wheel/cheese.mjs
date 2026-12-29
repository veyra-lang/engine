import * as R from '@veyra-lang/engine/render'
import { carveRind } from './relief.mjs'
import { rounds } from './skins.mjs'
import { wheelEffects } from './wheel-effects.mjs'

// All molds on the same wheel use the same strips. Sharing these two static
// index streams keeps switching cheap even when every garment is previewed.
const strips = new Map()
function topology(w, h, stride) {
  const key = w + '/' + h + '/' + stride
  if (!strips.has(key)) {
    const lastRow = h - 1
    const count = 6 * ((w - 1) / stride) * (lastRow / stride - 1)
    const data = w * h < 65536 ? new Uint16Array(count) : new Uint32Array(count)
    let n = 0
    for (let row = 0; row < lastRow; row += stride) {
      for (let col = 0; col < w - 1; col += stride) {
        const k = row * w + col,
          j = k + stride * w
        if (row > 0) {
          data[n++] = k
          data[n++] = k + stride
          data[n++] = j
        }
        if (row + stride < lastRow) {
          data[n++] = j
          data[n++] = k + stride
          data[n++] = j + stride
        }
      }
    }
    strips.set(key, new R.Attribute(data, 1))
  }
  return strips.get(key)
}

export function cheeseGeometry(vm, label = 0) {
  if (!Number.isInteger(label) || !rounds[label]) throw RangeError('Unknown cheese')
  const [cut, shell] = rounds[label].colors.map(c => new R.RGB(c))
  const n =
      label < 4
        ? vm.e.rind(label)
        : vm.e.rindPress(label, shell.r, shell.g, shell.b, cut.r, cut.g, cut.b),
    w = vm.e.rindWidth(),
    h = n / w
  const a = vm.a.wax
  const pos = new Float32Array(3 * n),
    ink = new Float32Array(3 * n),
    normals = new Float32Array(3 * n),
    uv = new Float32Array(2 * n)
  const width = vm.s.halfWidth
  for (let i = 0; i < n; i++) {
    const k = 3 * i
    pos[k] = a.x[i]
    pos[k + 1] = a.y[i]
    pos[k + 2] = a.z[i]
    ink[k] = a.red[i]
    ink[k + 1] = a.green[i]
    ink[k + 2] = a.blue[i]
    normals[k] = a.nx[i]
    normals[k + 1] = a.ny[i]
    normals[k + 2] = a.nz[i]
    uv[i * 2] = (i % w) / (w - 1)
    uv[i * 2 + 1] = 0.5 + (0.5 * a.x[i]) / width
  }
  return new R.Geometry({ positions: pos, colors: ink, indices: topology(w, h, 1), uv, normals })
}
function lighter(source, w) {
  const h = source.attributes.position.count / w
  const proxy = new R.Geometry({ indices: topology(w, h, 2) })
  for (const [key, value] of Object.entries(source.attributes)) proxy.setAttribute(key, value)
  return proxy
}
const mould = String.raw`
in vec3 localRind;
uniform vec3 firstPaw,secondPaw;
uniform float recipe;
uniform vec3 wheelMetric;
uniform vec3 waxLight;
uniform sampler2D silk;
uniform vec3 pressColour;
uniform float atlasSplit;
float grainHash(vec3 k){
  k=fract(k*vec3(.11369,.13787,.0973));
  k+=dot(k,k.yzx+19.19);
  return fract((k.x+k.y)*k.z);
}
float bubbles(vec3 p){
  vec3 q=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec2 e=vec2(1.,0.);
  return mix(mix(mix(grainHash(q),grainHash(q+e.xyy),f.x),mix(grainHash(q+e.yxy),grainHash(q+e.xxy),f.x),f.y),
    mix(mix(grainHash(q+e.yyx),grainHash(q+e.xyx),f.x),mix(grainHash(q+e.yxx),grainHash(q+e.xxx),f.x),f.y),f.z);
}
`
export function moonwheel(root, vm) {
  const firstPaw = { value: new R.Vec3() },
    secondPaw = { value: new R.Vec3() }
  const recipe = { value: -1 }
  const hardware = wheelEffects(root, vm)
  const wheelMetric = { value: new R.Vec3(vm.s.halfWidth, vm.s.wheelRadius, 0) }
  const silk = { value: null }
  const pressColour = { value: new R.RGB() }
  const atlasSplit = { value: 1 }
  const material = new R.Standard({
    roughness: 0.52,
    metalness: 0,
    vertexColors: true,
    uniforms: {
      firstPaw,
      secondPaw,
      recipe,
      wheelMetric,
      silk,
      pressColour,
      atlasSplit,
      waxLight: hardware.edge,
    },
  })
  material.patch = shader => {
    shader.vertex = shader.vertex.replace(
      'void main(){',
      'out vec3 localRind;\nvoid main(){localRind=position;',
    )
    shader.fragment = shader.fragment
      .replace('void main(){', mould + '\nvoid main(){')
      .replace(
        '// surface',
        `
       vec3 rindUV=localRind*vec3(.153,.378,.378)/wheelMetric.xyy;
       float vein=bubbles(rindUV*18.6);
       float cell=bubbles(rindUV*48.+vein);
       float grain=bubbles(rindUV*141.+vec3(cell,0.,0.));
       float cream=smoothstep(.72,.91,grain+.147*cell);
       float brine=smoothstep(.83333,.87566,length(localRind.yz)/wheelMetric.y);
       float wall=smoothstep(.956,.984,length(localRind.yz)/wheelMetric.y);
       vec2 p=vec2(-sign(localRind.x)*localRind.z,localRind.y)/wheelMetric.y*(.682/.58);
       float wheelEdge=length(p);
       float inkArea=1.-smoothstep(.89,.988,wheelEdge);
       vec3 tread=texture(silk,vec2(rawPrimary.x,rawPrimary.y*atlasSplit)).rgb;
       // Resolve the print in object coordinates, independent of how many
       // triangles cover the face. Both sides read in the same direction.
       if(recipe>3.5 && recipe!=19.){
         vec2 lookup=.5+.5*clamp(p,vec2(-.995),vec2(.995));
         vec2 uv=vec2(lookup.x,atlasSplit+lookup.y*(1.-atlasSplit));
         albedo=mix(albedo,texture(silk,uv).rgb,inkArea);
       }
       if(recipe==19.){
          // This pattern passes through the axis. Evaluate it exactly
          // at the fragment instead of interpolating the striped vertices.
          float phi=atan(p.x,p.y+1e-8);
          float spiral=sin(6.*phi+5.533*wheelEdge);
          float aa=clamp(.65*fwidth(spiral),.008,.33);
          float middle=1.-smoothstep(.114,.133,wheelEdge);
          vec3 icing=vec3(.998,.814,.497);
          vec3 ruby=vec3(.763,.036,.029);
          vec3 mint=mix(ruby,vec3(.926,.928,.659),smoothstep(-aa,aa,spiral));
          mint=mix(mint,vec3(.014,.433,.367),1.-smoothstep(.31-aa,.31+aa,abs(spiral)));
          mint=mix(mint,icing,middle);
          albedo=mix(albedo,mint*(.858+.089*abs(spiral)),inkArea);
          float w=localRind.x/wheelMetric.x*(.286/.224);
          float phase=8.*rawPrimary.x*6.283185307+4.12*w;
          float roll=sin(phase);
          float fade=(.24+.74*clamp((abs(localRind.y/wheelMetric.y)-.19)*7.7,.0,1.))*
                     (1.-smoothstep(.98,1.16,abs(w)));
          float softness=clamp(.62*fwidth(roll),.016,.36);
          vec3 stripe=mix(pressColour,ruby,fade*smoothstep(.35-softness,.35+softness,roll));
          tread=mix(stripe,icing,fade*(1.-smoothstep(.356-softness,.356+softness,abs(roll))));
       }
       albedo=mix(albedo,tread,wall);
       // Thin inlays carry the light around to the chase camera.
       if(dot(waxLight,waxLight)>0.){
         float shaft=abs(localRind.x)/wheelMetric.x;
         float band=1.-smoothstep(.013,.052,abs(shaft-.694));
         float spill=1.-smoothstep(.02,.23,abs(shaft-.694));
         emission+=waxLight*wall*(band*.63+spill*.135);
       }
       float notch=sin((92.+8.*brine)*rindUV.x+2.35*vein+cell);
       float microscopic=.044*(grain-.5)+.031*(cell-.5)+.003*notch;
       vec3 slope=dFdx(microscopic)*cross(dFdy(worldPoint),normalView)
                  +dFdy(microscopic)*cross(normalView,dFdx(worldPoint));
       normalView=normalize(normalView-.01085*wheelMetric.y*slope/max(.0000001,length(cross(dFdx(worldPoint),dFdy(worldPoint)))));
       albedo*=1.+.112*(cell-.5)+.072*(grain-.5)+.168*(vein-.5);
       albedo=mix(albedo,vec3(1.,.884,.617),cream*(recipe>3.5?.036:.096));
       float culture=recipe<3.5?recipe:0.;
       if(culture>1.5){
          float specks=bubbles(rindUV*vec3(57.,49.,37.));
          float bit=smoothstep(.741,.837,specks+.13*(grain-.5));
          vec3 chunk=culture>2.5?vec3(.353,.024,.169):vec3(.139,.175,.012);
          albedo=mix(albedo,chunk,bit*(1.-brine)*.956);
       }
       roughnessValue=.433+.137*cell-brine*(culture>.5&&culture<1.5?.24:.126);
       if(recipe>3.5){
         bool brass=recipe==16.||recipe==21.||recipe==25.||recipe==34.;
         bool syrup=recipe==7.||recipe==8.||recipe==11.||recipe==15.||
           recipe==17.||recipe==19.||recipe==23.||recipe==33.||recipe>34.5;
         bool sugar=recipe==6.||recipe==13.||recipe==18.||recipe==20.||recipe==26.;
         if(brass || syrup){
           roughnessValue=brass?.28:.256+.06*cell;
           metalnessValue=brass?.39:.076;
           vec3 ray=reflect(-eyeDirection,normalView);
           float gloss=smoothstep(.71,.95,dot(ray,normalize(vec3(-.69,.55,.44))));
           emission+=vec3(.143,.126,.112)*gloss;
         }
         if(sugar){
           albedo+=vec3(.057,.041,.023)*smoothstep(.76,.963,grain);
           roughnessValue=.57+.122*grain;
         }
       }
    `,
      )
      .replace(
        '// lighting',
        `
       float glancing=1.-clamp(dot(eyeDirection,normalView),0.,1.);
       float bounce=clamp(dot(normalView,vec3(-.29,-.768,.36)),0.,1.);
       radiance+=vec3(.141,.056,.003)*bounce*albedo;
       radiance+=vec3(.201,.112,.036)*pow(glancing,3.);
       float patchShade=min(distance(firstPaw,worldPoint),distance(secondPaw,worldPoint));
       radiance*=.31+.69*smoothstep(.017,.168,patchShade);
    `,
      )
    return shader
  }
  const collection = new Map()
  const garnish = new R.Standard({
    vertexColors: true,
    roughness: 0.47,
    metalness: 0.118,
    side: 'both',
  })
  const rind = new R.Mesh(null, material)
  const trim = new R.Mesh(null, garnish)
  trim.name = 'Moonwheel · raised garnish'
  trim.receiveShadow = trim.castShadow = true
  rind.name = 'Moonwheel • aged round'
  rind.castShadow = rind.receiveShadow = true
  root.add(rind, trim)
  style(0)
  function release(entry) {
    entry.geometry.dispose()
    entry.proxy.dispose()
    entry.sculpt.dispose()
    entry.smallSculpt?.dispose()
    entry.shell.dispose()
  }
  function style(value) {
    if (!Number.isInteger(value) || !rounds[value]) throw RangeError('Unknown cheese')
    if (value === recipe.value) return
    let target = collection.get(value)
    if (!target) {
      const geometry = cheeseGeometry(vm, value)
      const proxy = lighter(geometry, vm.e.rindWidth())
      const sculpt = carveRind(vm, value)
      const pixels = vm.a.selvedge.rgba,
        width = vm.e.rindTexels()
      const wrapRows = pixels.length / width
      const printed = value > 3 && value !== 19
      const rows = wrapRows + (printed ? width : 0)
      const data = new Uint8Array(width * rows * 4)
      const tile = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength)
      data.set(tile)
      if (printed) {
        const { r, g, b } = new R.RGB(rounds[value].colors[0])
        for (let top = 0; top < width;) {
          const n = vm.e.waxPrint(value, top, width, r, g, b)
          if (n <= 0) throw Error('Empty print strip')
          data.set(tile.subarray(0, n * width * 4), (wrapRows + top) * width * 4)
          top += n
        }
      }
      const shell = new R.Texture(data, width, rows)
      shell.wrapS = 'repeat'
      shell.generateMipmaps = true
      shell.minFilter = 'linear-mip-linear'
      shell.anisotropy = 4
      target = { geometry, proxy, sculpt, shell, wrapRows }
    }
    // Keep only recent previews. The complete wardrobe never resides on the GPU.
    collection.delete(value)
    collection.set(value, target)
    if (collection.size > 3) {
      const oldest = collection.keys().next().value
      release(collection.get(oldest))
      collection.delete(oldest)
    }
    recipe.value = value
    pressColour.value.set(rounds[value].colors[1])
    atlasSplit.value = target.wrapRows / target.shell.height
    hardware.style(rounds[value].effect)
    rind.geometry = target.geometry
    trim.geometry = target.sculpt
    silk.value = target.shell
  }
  function update(actor, pressure, distance) {
    const item = collection.get(recipe.value)
    const coarse = distance > 5.67 || (distance > 4.5 && pressure >= 2)
    rind.geometry = coarse ? item.proxy : item.geometry
    if (coarse) item.smallSculpt ??= carveRind(vm, recipe.value, true)
    trim.geometry = coarse ? item.smallSculpt : item.sculpt
    const p = vm.a.limb
    actor.updateWorldMatrix(true, false)
    hardware.update(actor, pressure, distance)
    for (let k = 0; k < 2; k++) {
      const point = k ? secondPaw.value : firstPaw.value
      point.set(p.pawX[k], p.pawY[k] - 0.031, p.pawZ[k] + 0.014).applyMatrix4(actor.matrixWorld)
    }
  }
  return {
    update,
    style,
    frame: hardware.frame,
    pools: hardware.pools,
    dispose() {
      hardware.dispose()
      rind.removeFromParent()
      trim.removeFromParent()
      for (const entry of collection.values()) release(entry)
      collection.clear()
      material.dispose()
      garnish.dispose()
    },
  }
}
