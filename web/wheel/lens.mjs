import { kitchenSun, windows } from './atmosphere.mjs'
import * as R from '@veyra-lang/engine/render'
import { rainfall } from './hours.mjs'

// Recover camera-space positions from the actual depth buffer. Projected
// hemisphere samples estimate both lost skylight and a little reflected
// colour from nearby surfaces. The scene remains in linear light throughout.
const lens = String.raw`
varying vec2 coord;
uniform sampler2D image,range;
uniform vec2 ray,rayOffset,pixel;
uniform float focus,nearPlane,farPlane,aperture,grade;
uniform float steps,hazeReach;
uniform vec3 hazeLight;
uniform mat4 cameraToWorld;
uniform float exposure,dayShare;
${windows}
${rainfall}
#ifdef BEAMS
uniform highp sampler2DShadow direct;
uniform mat4 rayToShadow;
uniform float density,beamSteps;
uniform vec3 beamColor;
float sunlight(vec3 p,float seed){
 vec3 origin=rayToShadow[3].xyz;
 vec3 travel=p*min(1.,16.7/max(.07,-p.z));
 vec3 stepRay=mat3(rayToShadow)*travel;
 vec3 delta=mat3(cameraToWorld)*travel;
 vec2 panel=throughGlass(cameraToWorld[3].xyz);
 vec2 shift=delta.yz-glassSlope*delta.x;
 float total=0.;
 for(int i=0;i<11;i++){
    if(float(i)>=beamSteps)break;
    float t=(float(i)+seed)/beamSteps;
    vec3 loc=origin+stepRay*t;
    if(loc.x>.002&&loc.y>.002&&loc.x<.998&&loc.y<.998&&loc.z>0.&&loc.z<1.){
      float scatter=chamber==1.?.029+.971*transmittance(panel+t*shift):1.;
      total+=scatter*texture(direct,loc);
    }
 }
 return (total/beamSteps)*smoothstep(.0,15.,-p.z)*density;
}
#endif
float distanceAt(vec2 uv){
 float h=texture(range,uv).r;
 return nearPlane*farPlane/(farPlane-h*(farPlane-nearPlane));
}
vec3 worldAt(vec2 uv,float z){return vec3((2.*uv-1.+rayOffset)*ray*z,-z);}
float scatter(vec2 p){
 return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
}
vec3 curve(vec3 x){
 // A soft shoulder preserves the colour of the brightest brass and enamel.
 vec3 toe=max(x-vec3(.62),vec3(0.));
 vec3 soft=min(x,.62)+.38*toe/(toe+.38);
 vec3 print=x*(1.86*x+.06)/(x*(1.77*x+.57)+.205);
 return mix(soft,print,chamber>=0.?.87:.42);
}
void main(){
 float z=distanceAt(coord);
 vec3 p=worldAt(coord,z);
 vec3 ax=dFdx(p),ay=dFdy(p);
 vec3 nr=cross(ax,ay);
 nr*=inversesqrt(max(1.e-14,dot(nr,nr)));
 vec3 surface=texture(image,coord).rgb;
 float seed=scatter(gl_FragCoord.xy);
 if(rushAmount>.01){
   // Smear only the rim of the frame. The rider and the road ahead stay sharp.
   vec2 out2=coord-heart;
   float rim=smoothstep(.12,.62,dot(out2,out2)*2.6)*rushAmount;
   if(rim>.004){
     vec3 sum=surface;
     for(int i=1;i<6;i++){
       float t=(float(i)-.5+seed)*.0125*rim;
       sum+=vec3(texture(image,coord-out2*t*1.12).r,texture(image,coord-out2*t).g,texture(image,coord-out2*t*.88).b);
     }
     surface=sum/6.;
   }
 }
 const mat2 rotor=mat2(-.73737,.67549,-.67549,-.73737);
 vec2 spoke=vec2(cos(seed*6.283),sin(seed*6.283));
 float nearWeight=1.-smoothstep(focus-2.61,focus-1.10,z);
 float farWeight=smoothstep(focus+1.45,focus*3.4,z);
 float coc=(farWeight+nearWeight)*aperture;
 float radius=.17+.178*min(z*.2,1.8);
 vec2 projected=.5*radius/(max(.82,z)*ray);
 vec3 glow=vec3(0.),blur=vec3(0.),bounce=vec3(0.);
 float samples=1.,obscurity=0.;
 bool close=z<25.;
 for(int i=0;i<14;i++){
   if(float(i)>=steps)break;
   spoke=rotor*spoke;
   float t=(float(i)+.51)/steps;
   vec2 stepv=spoke*sqrt(t);
   if(close){
      vec2 uv=coord+projected*spoke*(.033+.96*t*t);
      vec3 offset=worldAt(uv,distanceAt(uv))-p;
      float sq=max(.000002,dot(offset,offset));
      float cosine=max(0.,dot(nr,offset)*inversesqrt(sq)-.126);
      float weight=cosine*(1.-smoothstep(radius*radius*.071,radius*radius*1.52,sq));
      obscurity+=weight;
      bounce+=min(texture(image,uv).rgb,vec3(1.3))*weight;
   }
   vec2 uv=coord+pixel*stepv*max(coc,1.27);
   vec3 tint=texture(image,uv).rgb;
   float w=step(z-.66,distanceAt(uv))*.92+.08;
   blur+=w*tint;
   glow+=max(vec3(0.),min(tint,vec3(2.4))-.714);
   samples+=w;
 }
 float occ=clamp(2.39*obscurity/steps,0.,.68);
 vec3 colour=surface*(1.-occ)+bounce/steps*(.31*surface+.021);
 vec3 disk=(blur+surface)/samples;
 float blurWeight=smoothstep(.32,1.96,coc);
 colour+=clamp(surface-disk,-.12,.12)*.17*(1.-blurWeight);
 colour=mix(colour,disk,blurWeight*.83);
 if(chamber==1.){
    vec3 hit=(cameraToWorld*vec4(p,1.)).xyz;
    float beam=transmittance(throughGlass(hit));
    float strength=smoothstep(.1,.53,abs(z-focus)/max(.1,focus))*.33+.67;
    colour*=mix(vec3(1.),vec3(.683,.749,.831)+dayShare*vec3(.602,.468,.312)*beam,strength);
    colour+=dayShare*vec3(.054,.061,.071)*clerestory(p)*smoothstep(max(.0,focus-1.),focus+5.17,z);
 }

 vec2 ap=coord-.5;
 float edge=dot(ap,ap);
 colour+=(.122/steps)*glow;
#ifdef BEAMS
 float lightCone=sunlight(p,seed);
 colour+=beamColor*lightCone*dayShare;
#endif
 // The far end of a long room receives a broad pool of light. Carry it
 // over the haze and sky together so the floor has no visible cut line.
 if(hazeReach>0. && z>.42*hazeReach){
   vec3 path=normalize(mat3(cameraToWorld)*p);
   float lift=path.y-.041;
   float airBand=1./(1.+85.*lift*lift);
   float front=max(0.,-path.z);
   float skylight=.28+.72*pow(front,9.);
   float reach=smoothstep(.42,.956,z/hazeReach);
   vec3 air=colour*(.72+.28*smoothstep(-.19,.079,path.y));
   air+=hazeLight*airBand*skylight*dayShare;
   colour=mix(colour,air,reach);
 }
 colour=wet(colour,z);
 colour*=exposure*(1.+flash*.42);
 if(glint>.001){
   float ring=length((coord-heart)*vec2(ray.x/ray.y,1.));
   float wave=1.-glint;
   colour+=glintColor*glint*(.16*exp(-6.*ring*ring)+.34*exp(-90.*pow(ring-wave*.62,2.))*glint);
 }
 colour*=1.071-.393*edge;
 float g=dot(colour,vec3(.24,.69,.07));
 colour=mix(vec3(g),colour,1.053);
 vec3 shadows=mix(vec3(.021,.036,.061),vec3(.021,.024,.062),grade);
 colour=colour+shadows*pow(max(0.,1.-2.06*g),3.)*.145;
 colour=curve(max(vec3(0.),colour));
 gl_FragColor=vec4(colour,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=vec3(.0057*(seed-.5));
}
`

export function filmLens(renderer) {
  const gl = renderer.getContext()
  const world = new R.Scene(),
    camera = new R.Orthographic(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    image: { value: null },
    range: { value: null },
    ray: { value: new R.Vec2() },
    rayOffset: { value: new R.Vec2() },
    beamSteps: { value: 11 },
    pixel: { value: new R.Vec2() },
    focus: { value: 5 },
    nearPlane: { value: 0.05 },
    farPlane: { value: 182 },
    aperture: { value: 5 },
    grade: { value: 0 },
    hazeReach: { value: 0 },
    hazeLight: { value: new R.RGB() },
    cameraToWorld: { value: new R.Mat4() },
    glassSlope: { value: new R.Vec2(kitchenSun[1] / kitchenSun[0], kitchenSun[2] / kitchenSun[0]) },
    chamber: { value: -1 },
    lastWindow: { value: 0 },
    steps: { value: 14 },
    rayToShadow: { value: new R.Mat4() },
    direct: { value: null },
    density: { value: 0.143 },
    beamColor: { value: new R.Vec3(0.767, 0.531, 0.27) },
    exposure: { value: 1 },
    dayShare: { value: 1 },
    rainAmount: { value: 0 },
    rainClock: { value: 0 },
    rainSlant: { value: 0 },
    flash: { value: 0 },
    rushAmount: { value: 0 },
    glint: { value: 0 },
    glintColor: { value: new R.RGB() },
    heart: { value: new R.Vec2(0.5, 0.42) },
  }
  const surface = new R.Program({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader:
      'varying vec2 coord;void main(){coord=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: lens,
  })
  const beams = new R.Program({
    uniforms,
    depthTest: false,
    depthWrite: false,
    defines: { BEAMS: 1 },
    vertexShader: surface.vertexShader,
    fragmentShader: lens,
  })
  const quad = new R.Mesh(R.plane(2, 2), surface)
  quad.frustumCulled = false
  world.add(quad)
  renderer.info.autoReset = false
  let buffer,
    type = gl.getExtension('EXT_color_buffer_float') ? 'half' : 'byte',
    multisample = true,
    failed = false
  function shoot(scene, eye, quality, distance, staged, theme, shadow, level = 1) {
    renderer.info.reset()
    const { width: w, height: h, pressure } = quality
    if (failed || w * h > 1024 * 1024 * 10) {
      if (buffer) {
        buffer.dispose()
        buffer = null
      }
      renderer.render(scene, eye)
      return
    }
    // Keep one light range through automatic resizing. Clipping highlights
    // before applying the film curve changes the exposure of the entire room.
    for (;;) {
      if (!buffer) buffer = new R.Target(w, h, { depthTexture: new R.DepthTexture(w, h), type })
      buffer.setSize(w, h)
      buffer.samples = multisample && pressure === 0 && w * h <= 2360000 ? 4 : 0
      try {
        renderer.setRenderTarget(buffer)
        break
      } catch (cause) {
        renderer.setRenderTarget(null)
        const samples = buffer.samples
        buffer.dispose()
        buffer = null
        // Some GPUs expose half floats but reject a multisample or large
        // attachment. Retain the depth and grade before falling back to direct.
        if (samples) multisample = false
        else if (type === 'half') type = 'byte'
        else {
          failed = true
          console.warn('Using direct lighting on this device', cause.message)
          renderer.render(scene, eye)
          return
        }
      }
    }
    renderer.render(scene, eye)
    renderer.setRenderTarget(null)
    const p = eye.projectionMatrix.elements
    uniforms.image.value = buffer.texture
    uniforms.range.value = buffer.depthTexture
    uniforms.ray.value.set(1 / p[0], 1 / p[5])
    uniforms.rayOffset.value.set(p[8], p[9])
    uniforms.pixel.value.set(1 / w, 1 / h)
    uniforms.nearPlane.value = eye.near
    uniforms.farPlane.value = eye.far
    uniforms.focus.value = distance
    uniforms.hazeReach.value = level > 4 ? scene.fog.far : 0
    if (level > 4) {
      uniforms.hazeLight.value.set(
        [
          0x816046, 0x6a462c, 0x432744, 0x777e84, 0x766443, 0x805939, 0x786357, 0x195761, 0x682f36,
          0x35234d,
        ][theme],
      )
    }
    uniforms.cameraToWorld.value.copy(eye.matrixWorld)
    uniforms.chamber.value = level <= 4 ? theme : -1
    uniforms.lastWindow.value = scene.userData.lastClerestory ?? 0
    uniforms.grade.value = theme === 2 || theme >= 8 ? 1 : 0
    uniforms.aperture.value = Math.min(
      8.5,
      Math.max(1.3, Math.min(w, h) * (staged ? 0.0059 : 0.0024)),
    )
    // Spend fewer taps under load. Keep the same light transport and grade.
    uniforms.steps.value = [14, 10, 8, 6, 5, 4][pressure]
    uniforms.beamSteps.value = [11, 11, 8, 6, 5, 4][pressure]
    const shafts = shadow?.map?.depthTexture
    if (shafts) {
      uniforms.direct.value = shadow.map.depthTexture
      uniforms.rayToShadow.value.multiplyMatrices(shadow.matrix, eye.matrixWorld)
      uniforms.density.value =
        level <= 4
          ? [0.023, 0.159, 0.015, 0.024][theme]
          : [0.031, 0.041, 0.022, 0.043, 0.047, 0.036, 0.029, 0.081, 0.031, 0.021][theme]
      if (theme === 7) uniforms.beamColor.value.set(0.123, 0.569, 0.694)
      else if (theme === 9) uniforms.beamColor.value.set(0.475, 0.397, 0.851)
      else uniforms.beamColor.value.set(0.767, 0.531, 0.27)
    }
    quad.material = shafts ? beams : surface
    renderer.render(world, camera)
  }
  function film({ rush, rain, flash, exposure, dim, clock, slant, glint, tint }) {
    uniforms.rushAmount.value = rush
    uniforms.rainAmount.value = rain
    uniforms.rainClock.value = clock
    uniforms.rainSlant.value = slant
    uniforms.flash.value = flash
    uniforms.exposure.value = exposure
    uniforms.dayShare.value = dim
    uniforms.glint.value = glint
    if (tint !== undefined) uniforms.glintColor.value.set(tint)
  }
  return {
    shoot,
    film,
    dispose() {
      buffer?.dispose()
      quad.geometry.dispose()
      surface.dispose()
      beams.dispose()
    },
  }
}
