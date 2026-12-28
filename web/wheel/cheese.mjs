import * as R from '@veyra-lang/engine/render'
import { carveRind } from './relief.mjs'

export function cheeseGeometry(vm, label = 0) {
  const n = vm.e.rind(label),
    w = vm.e.rindWidth(),
    h = n / w
  const a = vm.a.wax
  const pos = new Float32Array(3 * n),
    ink = new Float32Array(3 * n),
    faces = []
  for (let i = 0; i < n; i++) {
    pos.set([a.x[i], a.y[i], a.z[i]], 3 * i)
    ink.set([a.red[i], a.green[i], a.blue[i]], 3 * i)
    if (i % w < w - 1 && i < (h - 1) * w) {
      if (i >= w) faces.push(i, i + 1, i + w)
      if (i < (h - 2) * w) faces.push(i + w, i + 1, i + w + 1)
    }
  }
  const shape = new R.Geometry({ positions: pos, colors: ink, indices: faces })
  shape.computeVertexNormals()
  const normal = shape.attributes.normal
  for (let j = 0; j < h; j++) {
    const a = 3 * j * w,
      b = a + (w - 1) * 3
    for (let d = 0; d < 3; d++)
      normal.array[a + d] = normal.array[b + d] = (normal.array[a + d] + normal.array[b + d]) * 0.5
  }
  for (let i = 0; i < w; i++) {
    normal.setXYZ(i, -1, 0, 0)
    normal.setXYZ(n - 1 - i, 1, 0, 0)
  }
  return shape
}
function lighter(source, w) {
  const faces = []
  const h = source.attributes.position.count / w
  for (let row = 0; row < h - 1; row += 2) {
    for (let i = 0; i < w - 1; i += 2) {
      const j = row * w + i,
        k = j + 2 * w
      if (row > 0) faces.push(j, j + 2, k)
      if (row < h - 3) faces.push(k, j + 2, k + 2)
    }
  }
  const proxy = new R.Geometry({ indices: faces })
  for (const [key, value] of Object.entries(source.attributes)) proxy.setAttribute(key, value)
  return proxy
}
const mould = String.raw`
in vec3 localRind;
uniform vec3 firstPaw,secondPaw;
uniform float recipe;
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
  const recipe = { value: 0 }
  const material = new R.Standard({
    roughness: 0.52,
    metalness: 0,
    vertexColors: true,
    uniforms: { firstPaw, secondPaw, recipe },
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
       float vein=bubbles(localRind*18.6);
       float cell=bubbles(localRind*48.+vein);
       float grain=bubbles(localRind*141.+vec3(cell,0.,0.));
       float cream=smoothstep(.72,.91,grain+.147*cell);
       float brine=smoothstep(.315,.331,length(localRind.yz));
       float notch=sin((92.+8.*brine)*localRind.x+2.35*vein+cell);
       float microscopic=.044*(grain-.5)+.031*(cell-.5)+.003*notch;
       vec3 slope=dFdx(microscopic)*cross(dFdy(worldPoint),normalView)
                  +dFdy(microscopic)*cross(normalView,dFdx(worldPoint));
       normalView=normalize(normalView-.0041*slope/max(.0000001,length(cross(dFdx(worldPoint),dFdy(worldPoint)))));
       albedo*=1.+.112*(cell-.5)+.093*(grain-.5)+.168*(vein-.5);
       albedo=mix(albedo,vec3(1.,.884,.617),cream*.164);
       if(recipe>1.5){
          float specks=bubbles(localRind*vec3(57.,49.,37.));
          float bit=smoothstep(.741,.837,specks+.13*(grain-.5));
          vec3 chunk=recipe>2.5?vec3(.353,.024,.169):vec3(.139,.175,.012);
          albedo=mix(albedo,chunk,bit*(1.-brine)*.956);
       }
       roughnessValue=.433+.137*cell-brine*(recipe>.5&&recipe<1.5?.24:.126);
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
  const rind = new R.Mesh(cheeseGeometry(vm), material)
  collection.set(0, {
    geometry: rind.geometry,
    proxy: lighter(rind.geometry, vm.e.rindWidth()),
    sculpt: null,
  })
  let trim = null
  rind.name = 'Moonwheel • aged round'
  rind.castShadow = rind.receiveShadow = true
  root.add(rind)
  function style(value) {
    if (!Number.isInteger(value) || value < 0 || value > 3)
      throw RangeError('Choose a cheese from 0 to 3')
    if (value === recipe.value) return
    let target = collection.get(value)
    if (!target) {
      const geometry = cheeseGeometry(vm, value)
      const proxy = lighter(geometry, vm.e.rindWidth())
      const sculpt = carveRind(vm, value)
      target = { geometry, proxy, sculpt }
      collection.set(value, target)
    }
    recipe.value = value
    rind.geometry = target.geometry
    if (trim) trim.removeFromParent()
    if (target.sculpt) {
      trim = new R.Mesh(target.sculpt, garnish)
      trim.name = 'Moonwheel · raised garnish'
      trim.receiveShadow = trim.castShadow = true
      root.add(trim)
    }
  }
  function update(actor, pressure, distance) {
    const item = collection.get(recipe.value)
    rind.geometry = pressure >= 2 || distance > 5.67 ? item.proxy : item.geometry
    const p = vm.a.limb
    actor.updateWorldMatrix(true, false)
    for (let k = 0; k < 2; k++) {
      const point = k ? secondPaw.value : firstPaw.value
      point.set(p.pawX[k], p.pawY[k] - 0.031, p.pawZ[k] + 0.014).applyMatrix4(actor.matrixWorld)
    }
  }
  return {
    update,
    style,
    dispose() {
      rind.removeFromParent()
      trim?.removeFromParent()
      for (const entry of collection.values()) {
        entry.geometry.dispose()
        entry.proxy.dispose()
        entry.sculpt?.dispose()
      }
      collection.clear()
      material.dispose()
      garnish.dispose()
    },
  }
}
