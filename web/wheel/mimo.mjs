// Articulated Blender model packed by tools/mimo/sculpt.py.
// Joint surfaces share one material, including the embroidered pocket and eyes.
import { unzlibSync } from 'fflate'
import { joints, bytes } from './mimo-data.mjs'
import { file } from './files.mjs'
import { cast } from './cast.mjs'
import { bakers } from './skins.mjs'
import { tailored, coatPattern } from './millinery.mjs'

const hairs = { head: 9600, earL: 1720, earR: 1720, torso: 2850 }
const body = { earL: -1, earR: -2, head: -3, torso: -4 }
// The strands come in batches. Tips and roots differ in the second UV.
function fringe(R, { a, e }, name) {
  const count = hairs[name]
  if (!count) return
  const positions = new Float32Array(9 * count),
    normals = new Float32Array(9 * count),
    colors = new Float32Array(9 * count)
  let used = 0,
    n
  e.startNap(count)
  while ((n = e.napStrands(name === 'head', name.startsWith('ear')))) {
    positions.set(a.strandAt.subarray(0, 9 * n), 9 * used)
    normals.set(a.strandNormal.subarray(0, 9 * n), 9 * used)
    colors.set(a.strandTone.subarray(0, 9 * n), 9 * used)
    used += n
  }
  const uv = Float32Array.from({ length: 6 * count }, (_, i) =>
    i % 2 && i < 6 * used ? (i % 6 === 5 ? 2 : 1) : 0,
  )
  return new R.Geometry({ positions, normals, colors, uv }).setDrawRange(0, used * 3)
}
function unpack(R, vm) {
  const src = unzlibSync(file('mimo.bin'))
  if (src.length !== bytes) throw Error('Mimo mesh length mismatch')
  const { a, e, s } = vm
  let offset = 0
  const parts = {}
  for (const [name, x, y, z, n, m, coarse] of joints) {
    a.parcel.set(src.subarray(offset, offset + 12 * n + 2 * (m + coarse)))
    if (!e.unpackPart(n, m, body[name] ?? -5)) throw Error('Mimo vertex out of range')
    const geometry = cast(vm, true)
    const strands = fringe(R, vm, name)
    let proxy
    if (coarse) {
      if (!e.unpackOrder(coarse)) throw Error('Mimo detail index outside mesh')
      proxy = new R.Geometry({ indices: new Uint16Array(a.castOrder.subarray(0, coarse)) })
      for (const [key, value] of Object.entries(geometry.attributes)) proxy.setAttribute(key, value)
    }
    offset += s.parcelAt
    parts[name] = { geometry, proxy, fringe: strands, x, y, z }
  }
  if (offset !== src.length) throw Error('Mimo mesh directory mismatch')
  return parts
}

// All fine surface variation is attached to the model. Fade the weave when a
// thread becomes smaller than a pixel, so the fabric does not shimmer in motion.
function finish(R, shade) {
  const m = new R.Standard({
    vertexColors: true,
    roughness: 0.72,
    side: 'both',
    shadowSide: 'back',
    uniforms: {
      costume: shade,
      mainDye: { value: new R.Vec3(-1, 0, 0) },
      hemDye: { value: new R.Vec3() },
    },
  })
  m.name = 'Mimo · glazed eyes, woven cotton, soft fur'
  m.patch = shader => {
    shader.vertex = shader.vertex
      .replace('out vec3 worldPoint;', 'out vec3 worldPoint; out vec3 coat;')
      .replace('// local-position', 'coat=position;')
    shader.fragment = shader.fragment
      .replace(
        'in vec3 worldPoint;',
        'in vec3 worldPoint; in vec3 coat; uniform float costume; uniform vec3 mainDye, hemDye;',
      )
      .replace(
        'void main(){',
        `
       float hairSeed(vec2 p){
         vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
         q+=dot(q,q.zyx+31.71);
         return fract((q.x+q.y)*q.z);
       }
       float strandNoise(vec2 p){
         vec2 t=floor(p),f=fract(p);
         f=f*f*(3.-2.*f);
         return mix(mix(hairSeed(t),hairSeed(t+vec2(1.,0.)),f.x),
                    mix(hairSeed(t+vec2(0.,1.)),hairSeed(t+vec2(1.)),f.x),f.y);
       }
       void main(){
   `,
      )
      .replace(
        '// surface',
        `
      albedo=clamp(albedo,0.,1.);
      float kind=round(rawPrimary.x);
      if(mainDye.x>=0. && abs(rawPrimary.y+5.)<.1 && (kind==1. || kind==4.)){
         float cottonLight=dot(albedo,vec3(.29,.57,.14));
         float cream=smoothstep(.425,.756,cottonLight);
         vec3 dyed=kind==4.?hemDye:mainDye;
         albedo=mix(dyed*(.788+.749*cottonLight),albedo,.793*cream);
      }
      if(kind<.5 && rawPrimary.y>.5){
          float silhouette=dot(normalize(surfaceNormal),eyeDirection);
          if(abs(silhouette)>.29)discard;
          baseNormal=normalize(surfaceNormal);
          normalView=baseNormal;
      }
      float rim=1.-clamp(dot(normalView,eyeDirection),0.,1.);
      float footprint=length(fwidth(coat));
      float fibre=1.-smoothstep(.00065,.0051,footprint);
      if(kind<.5){
        // Keep the pink inner ears, blush, muzzle and specular glints
        // intact. Only the warmer guard hairs take the chosen pigment.
        if(costume>.5&&rawPrimary.y> -4.5){
           float ginger=smoothstep(.02,.23,albedo.r-albedo.g)*smoothstep(.006,.17,albedo.g-albedo.b);
           float rosy=1.-smoothstep(.012,.205,albedo.g-albedo.b);
           if(rawPrimary.y<-.5&&rawPrimary.y>-2.5&&albedo.b>albedo.g*.42)ginger=0.;
           if(rawPrimary.y< -2.5 && rawPrimary.y> -3.5 && albedo.b>albedo.g*.41)ginger*=.28;
           vec3 biscuit=mix(albedo,vec3(.895,.659,.433)*(.57+albedo.r*.5),ginger);
           if(costume<1.5){
              vec3 shade=vec3(.38,.112,.031);
              float patchy=1.-smoothstep(.032,.039,length((coat.xy-vec2(.082,.103))*vec2(.85,1.05)));
              biscuit=mix(biscuit,shade,patchy*smoothstep(.074,.116,coat.z));
              albedo=biscuit;
           }else if(costume<2.5){
              albedo=mix(albedo,albedo*vec3(.39,.27,.189),ginger);
           }else{
              albedo=mix(albedo,vec3(.945,.61,.283)*(.54+.47*albedo.r),ginger);
           }
        }
        vec2 face=vec2(abs(coat.x)+.013,coat.y+.012);
        float arc=atan(face.y,face.x);
        float bend=.007*sin(arc*23.+6.2*coat.z)+.004*sin(43.*coat.x+coat.y*18.);
        float crosswise=mix(coat.x*.86+.069*sin(coat.z*9.5+coat.y*4.)+.001*sin(coat.y*90.),
             (arc+.79*bend)*.179, smoothstep(.02,.14,coat.z)*step(-3.5,rawPrimary.y));
        float along=length(face)+.5*coat.z;
        float strand=strandNoise(vec2(664.*crosswise,57.*along))-.5;
        float clump=strandNoise(vec2(272.*crosswise,39.*along))-.5;
        float grain=(strand*.51+clump*.32)*fibre;
        albedo*=1.+grain;
        if(rawPrimary.y>.5){
           normalView=normalize(surfaceNormal);
           albedo*=1.11+.17*clamp(rawPrimary.y-1.,0.,1.);
        }
        roughnessValue=.83;
      }else if(kind<1.5){
        albedo*=1.+.059*fibre*(cos(coat.y*1530.)+sin(coat.x*1550.+coat.z*832.));
         float fleck=strandNoise(coat.xy*632.);
         if(coat.z>.115&&coat.y<.078&&rawPrimary.y< -4.5)albedo+=vec3(.52,.39,.2)*(1.-smoothstep(.005,.047,length(coat.xy-vec2(-.071,.009))))*fibre*step(.69,fleck);
      }else if(kind<2.5)roughnessValue=.35;
      else if(kind<3.5)emission+=albedo*.92;
      else if(kind<4.5){roughnessValue=.63;albedo*=1.+.21*fibre*(strandNoise(coat.xy*628.)-.5);}
      else if(kind<5.5){roughnessValue=.32;metalnessValue=.54;emission+=albedo*.29;}
   `,
      )
      .replace(
        '// lighting',
        `
      if(kind<1.5){
         float edge=(.25+.57*max(normalView.y,0.))*rim*rim*rim;
         radiance+=edge*mix(vec3(.77,.39,.21),sqrt(max(albedo,vec3(0.))),.56)*(kind<.5?1.:.34);
         radiance+=vec3(.139,.115,.084)*albedo*(.83+normalView.y*.18);
         if(kind<.5)radiance+=.38*albedo*rim*rim;
      }else if(kind<2.5){
         vec3 reflection=reflect(-eyeDirection,normalView);
         float softbox=smoothstep(.78,.97,dot(reflection,normalize(vec3(-.25,.78,.62))));
         radiance+=vec3(.09,.071,.056)*(.51*softbox+.11*rim*rim);
      }else if(kind>4.5&&kind<5.5){
         float horizon=smoothstep(.15,.55,reflect(-eyeDirection,normalView).y);
         radiance+=albedo*(.08+.5*horizon);
      }
   `,
      )
    return shader
  }
  return m
}

export function createMimo(R, vm) {
  const parts = unpack(R, vm)
  const shade = { value: 0 },
    paint = finish(R, shade),
    armPaint = finish(R, { value: 0 })
  const torso = new R.Group(),
    head = new R.Group(),
    bones = {}
  for (const [name, p] of Object.entries(parts)) {
    const node = new R.Mesh(p.geometry, paint)
    node.name = 'Mimo · ' + name
    if (name !== 'head') node.position.set(p.x, p.y, p.z)
    node.castShadow = node.receiveShadow = true
    node.frustumCulled = false
    if (p.fringe) {
      const strands = new R.Mesh(p.fringe, paint)
      strands.name = 'Mimo · velvet'
      strands.frustumCulled = false
      strands.receiveShadow = true
      node.add(strands)
      p.strands = strands
    }
    ;(name === 'torso' || name.startsWith('look') ? torso : head).add(node)
    bones[name] = node
  }
  const hats = [bones.hat, bones.hat1, bones.hat2, bones.hat3]
  const coats = [bones.look0, bones.look1, bones.look2, bones.look3]
  const tilts = [-0.301, 0.23, 0.16, -0.172]
  const rack = new Map()
  function accessory(name, parent) {
    const node = new R.Mesh(null, paint)
    node.name = 'Mimo · ' + name
    node.visible = false
    node.castShadow = node.receiveShadow = true
    node.frustumCulled = false
    parent.add(node)
    return node
  }
  const cap = accessory('headpiece', head),
    pin = accessory('moving trim', cap)
  const badge = accessory('apron rosette', torso)
  let chosen = -1,
    tier = -1,
    motion
  function retire(item) {
    item.hat.dispose()
    item.detail?.dispose()
    item.badge.dispose()
  }
  function fit() {
    const key = chosen * 2 + Number(tier === 2)
    const item = rack.get(key) ?? tailored(vm, chosen, tier === 2)
    rack.delete(key)
    rack.set(key, item)
    if (rack.size > 4) {
      const old = rack.keys().next().value
      retire(rack.get(old))
      rack.delete(old)
    }
    cap.geometry = item.hat
    badge.geometry = item.badge
    pin.visible = !!item.detail
    pin.geometry = item.detail ?? null
    if (item.detail) {
      pin.position.set(...item.origin).multiplyScalar(0.001)
      pin.rotation.set(0, 0, 0)
    }
    motion = item.motion
  }
  function skin(next) {
    if (!Number.isInteger(next) || !bakers[next]) throw RangeError('Unknown baker')
    if (chosen === next) return
    chosen = next
    shade.value = coatPattern(next)
    for (let i = 0; i < 4; i++) {
      hats[i].visible = i === next
      coats[i].visible = i === shade.value
    }
    cap.visible = badge.visible = next >= 4
    if (next < 4) {
      pin.visible = false
      paint.uniforms.mainDye.value.set(-1, 0, 0)
    } else {
      const [fabric, hem] = bakers[next].colors.map(c => new R.RGB(c))
      paint.uniforms.mainDye.value.set(fabric.r, fabric.g, fabric.b)
      paint.uniforms.hemDye.value.set(hem.r, hem.g, hem.b)
      cap.position.set(next % 2 ? -0.017 : 0.017, 0.186, -0.019)
      fit()
    }
  }
  skin(0)
  function update({
    blink = 0,
    smile = 0,
    earFlutter = 0,
    earKick = 0,
    time = 0,
    effort = 0,
  } = {}) {
    const b = Math.min(1, Math.max(0, blink))
    const y = Math.max(0.052, 1 - 0.962 * b)
    bones.eyeL.scale.y = bones.eyeR.scale.y = y
    bones.eyeL.position.y = bones.eyeR.position.y = 0.011 - 0.002 * b - 0.003 * effort
    const hat = chosen < 4 ? hats[chosen] : cap
    const lean = chosen < 4 ? tilts[chosen] : chosen % 2 ? 0.111 : -0.126
    hat.rotation.set(
      0.06 + 0.027 * Math.sin(time * 5.1),
      0.03,
      lean + 0.022 * Math.cos(time * 4.51),
    )
    if (pin.visible) {
      const wobble = Math.sin(time * 3.74) * 0.112 + earKick * 0.33 - earFlutter * 0.32
      if (motion === 'steam') {
        pin.position.y = 0.196 + 0.006 * Math.sin(time * 5.341)
        pin.rotation.z = wobble * 0.7
      } else if (motion === 'spin') pin.rotation.z = -time * 2.63
      else if (motion === 'halo') pin.rotation.z = time * 0.47
      else if (motion === 'orbit') pin.rotation.y = time * 0.839
      else pin.rotation.z = motion === 'sway' ? -wobble : wobble
    }
    bones.earL.rotation.z = -earFlutter - Math.max(0, earKick)
    bones.earR.rotation.z = earFlutter + Math.max(0, -earKick)
    bones.smile.scale.y = 1 + 0.22 * smile
    bones.smile.scale.x = 1 + 0.1 * smile
  }
  const objects = Object.keys(parts)
  function quality(pressure = 0, distance = 0) {
    const next = pressure >= 2 || distance > 6.8 ? 2 : pressure >= 1 || distance > 4.5 ? 1 : 0
    if (tier === next) return
    tier = next
    if (chosen >= 4) fit()
    for (const name of objects) {
      const p = parts[name]
      if (p.strands) p.strands.visible = tier === 0
      bones[name].geometry = tier === 2 && p.proxy ? p.proxy : p.geometry
    }
  }
  update()
  function dispose() {
    torso.removeFromParent()
    head.removeFromParent()
    for (const p of Object.values(parts)) {
      p.geometry.dispose()
      p.proxy?.dispose()
      p.fringe?.dispose()
    }
    paint.dispose()
    armPaint.dispose()
    for (const item of rack.values()) retire(item)
    rack.clear()
  }
  return { torso, head, update, quality, skin, fur: armPaint, dispose }
}
