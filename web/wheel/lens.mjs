import * as R from '@veyra-lang/engine/render'

// Recover camera-space positions from the actual depth buffer. Projected
// hemisphere samples estimate both lost skylight and a little reflected
// colour from nearby surfaces. The scene remains in linear light throughout.
const lens = String.raw`
varying vec2 coord;
uniform sampler2D image,range;
uniform vec2 ray,pixel;
uniform float focus,nearPlane,farPlane,aperture,grade;
uniform float steps,hazeReach;
uniform vec3 hazeLight;
uniform mat4 cameraToWorld;
#ifdef BEAMS
uniform highp sampler2DShadow direct;
uniform mat4 rayToShadow;
uniform float density;
uniform vec3 beamColor;
float sunlight(vec3 p,float seed){
 vec3 origin=rayToShadow[3].xyz;
 vec3 stepRay=mat3(rayToShadow)*(p*min(1.,13.7/max(.07,-p.z)));
 float total=0.;
 for(int i=0;i<11;i++){
    vec3 loc=origin+stepRay*((float(i)+seed)/11.);
    if(loc.x>.002&&loc.y>.002&&loc.x<.998&&loc.y<.998&&loc.z>0.&&loc.z<1.)total+=texture(direct,loc);
 }
 return (total/11.)*smoothstep(.0,14.,-p.z)*density;
}
#endif
float distanceAt(vec2 uv){
 float h=texture(range,uv).r;
 return nearPlane*farPlane/(farPlane-h*(farPlane-nearPlane));
}
vec3 worldAt(vec2 uv,float z){return vec3((2.*uv-1.)*ray*z,-z);}
float scatter(vec2 p){
 return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
}
vec3 curve(vec3 x){
 // A soft shoulder preserves the colour of the brightest brass and enamel.
 vec3 toe=max(x-vec3(.62),vec3(0.));
 return min(x,.62)+.38*toe/(toe+.38);
}
void main(){
 float z=distanceAt(coord);
 vec3 p=worldAt(coord,z);
 vec3 ax=dFdx(p),ay=dFdy(p);
 vec3 nr=cross(ax,ay);
 nr*=inversesqrt(max(1.e-14,dot(nr,nr)));
 vec3 surface=texture(image,coord).rgb;
 float seed=scatter(gl_FragCoord.xy);
 const mat2 rotor=mat2(-.73737,.67549,-.67549,-.73737);
 vec2 spoke=vec2(cos(seed*6.283),sin(seed*6.283));
 float nearWeight=1.-smoothstep(focus-2.22,focus-.76,z);
 float farWeight=smoothstep(focus+.416,focus*2.813,z);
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
 float occ=clamp(2.12*obscurity/steps,0.,.61);
 vec3 colour=surface*(1.-occ)+bounce/steps*(.31*surface+.021);
 colour=mix(colour,(blur+surface)/samples,smoothstep(.22,1.96,coc)*.85);
 vec2 ap=coord-.5;
 float edge=dot(ap,ap);
 colour+=(.137/steps)*glow;
#ifdef BEAMS
 float lightCone=sunlight(p,seed);
 colour+=beamColor*lightCone;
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
   air+=hazeLight*airBand*skylight;
   colour=mix(colour,air,reach);
 }
 colour*=1.067-.445*edge;
 float g=dot(colour,vec3(.24,.69,.07));
 colour=mix(vec3(g),colour,1.078);
 vec3 shadows=mix(vec3(.021,.036,.061),vec3(.021,.024,.062),grade);
 colour=colour+shadows*pow(max(0.,1.-2.06*g),3.)*.28;
 colour=curve(max(vec3(0.),colour));
 gl_FragColor=vec4(colour,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=vec3(.0057*(seed-.5));
}
`

export function filmLens(renderer) {
  const gl = renderer.getContext()
  const high = !!gl.getExtension('EXT_color_buffer_float')
  const world = new R.Scene(),
    camera = new R.Orthographic(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    image: { value: null },
    range: { value: null },
    ray: { value: new R.Vec2() },
    pixel: { value: new R.Vec2() },
    focus: { value: 5 },
    nearPlane: { value: 0.05 },
    farPlane: { value: 182 },
    aperture: { value: 5 },
    grade: { value: 0 },
    hazeReach: { value: 0 },
    hazeLight: { value: new R.RGB() },
    cameraToWorld: { value: new R.Mat4() },
    steps: { value: 14 },
    rayToShadow: { value: new R.Mat4() },
    direct: { value: null },
    density: { value: 0.143 },
    beamColor: { value: new R.Vec3(0.767, 0.531, 0.27) },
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
    failed = false
  function shoot(scene, eye, quality, distance, staged, theme, shadow, level = 1) {
    renderer.info.reset()
    const { width: w, height: h, pressure } = quality
    if (pressure >= 4 || failed || w * h > 1024 * 1024 * 10) {
      if (buffer) {
        buffer.dispose()
        buffer = null
      }
      renderer.render(scene, eye)
      return
    }
    const hdr = high && w * h < 4800000
    const type = hdr ? 'half' : 'byte'
    if (buffer && buffer.texture.type !== type) {
      buffer.dispose()
      buffer = null
    }
    if (!buffer) buffer = new R.Target(w, h, { depthTexture: new R.DepthTexture(w, h), type })
    buffer.setSize(w, h)
    buffer.samples = pressure === 0 && w * h <= 2360000 ? 4 : 0
    try {
      renderer.setRenderTarget(buffer)
    } catch (cause) {
      renderer.setRenderTarget(null)
      buffer.dispose()
      buffer = null
      failed = true
      console.warn('Using direct lighting on this device', cause.message)
      renderer.render(scene, eye)
      return
    }
    renderer.render(scene, eye)
    renderer.setRenderTarget(null)
    const tangent = Math.tan((eye.fov * Math.PI) / 360)
    uniforms.image.value = buffer.texture
    uniforms.range.value = buffer.depthTexture
    uniforms.ray.value.set(tangent * eye.aspect, tangent)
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
      uniforms.cameraToWorld.value.copy(eye.matrixWorld)
    }
    uniforms.grade.value = theme === 2 || theme >= 8 ? 1 : 0
    uniforms.aperture.value = Math.min(14, Math.max(3, Math.min(w, h) * (staged ? 0.014 : 0.0048)))
    uniforms.steps.value = pressure === 0 ? 14 : pressure === 1 ? 10 : 6
    const shafts = shadow?.map?.depthTexture && pressure <= 1
    if (shafts) {
      uniforms.direct.value = shadow.map.depthTexture
      uniforms.rayToShadow.value.multiplyMatrices(shadow.matrix, eye.matrixWorld)
      uniforms.density.value =
        level <= 4
          ? [0.081, 0.178, 0.044, 0.061][theme]
          : [0.031, 0.041, 0.022, 0.043, 0.047, 0.036, 0.029, 0.081, 0.031, 0.021][theme]
      if (theme === 7) uniforms.beamColor.value.set(0.123, 0.569, 0.694)
      else if (theme === 9) uniforms.beamColor.value.set(0.475, 0.397, 0.851)
      else uniforms.beamColor.value.set(0.767, 0.531, 0.27)
    }
    quad.material = shafts ? beams : surface
    renderer.render(world, camera)
  }
  return {
    shoot,
    dispose() {
      buffer?.dispose()
      quad.geometry.dispose()
      surface.dispose()
      beams.dispose()
    },
  }
}
