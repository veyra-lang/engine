// WebGPU counterpart of the built-in surface path in programs.mjs.
// The camera uses OpenGL clip space. Only Z changes at the WebGPU boundary.
export const shader = `
struct Sun { direction: vec4f, color: vec4f }
struct Lamp { position: vec4f, color: vec4f }
struct Frame {
  projection: mat4x4f, view: mat4x4f, eye: vec4f, sky: vec4f, ground: vec4f,
  mist: vec4f, fog: vec4f, suns: array<Sun,4>, lamps: array<Lamp,8>,
  lightClip:mat4x4f, shadow:vec4f,
}
struct ObjectData {
  world: mat4x4f, tint: vec4f, emission: vec4f, surface: vec4f, flags: vec4f, details:vec4f,
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> obj: ObjectData;
struct MapUV { x:vec4f, y:vec4f }
@group(1) @binding(0) var<uniform> coords:array<MapUV,7>;
@group(1) @binding(1) var baseFilter:sampler;
@group(1) @binding(2) var baseImage:texture_2d<f32>;
@group(1) @binding(3) var alphaFilter:sampler;
@group(1) @binding(4) var alphaImage:texture_2d<f32>;
@group(1) @binding(5) var roughFilter:sampler;
@group(1) @binding(6) var roughImage:texture_2d<f32>;
@group(1) @binding(7) var metalFilter:sampler;
@group(1) @binding(8) var metalImage:texture_2d<f32>;
@group(1) @binding(9) var glowFilter:sampler;
@group(1) @binding(10) var glowImage:texture_2d<f32>;
@group(1) @binding(11) var ambientFilter:sampler;
@group(1) @binding(12) var ambientImage:texture_2d<f32>;
@group(1) @binding(13) var normalFilter:sampler;
@group(1) @binding(14) var normalImage:texture_2d<f32>;
fn uvFor(i:u32,uv:vec4f)->vec2f {
  let m=coords[i];
  let xy=vec3f(select(uv.xy,uv.zw,m.x.w>0.),1.);
  return vec2f(dot(xy,m.x.xyz),dot(xy,m.y.xyz));
}
fn tintAt(uv:vec4f)->vec4f {
  var c=vec4f(1.);
  if(coords[0].y.w>0.){c=textureSample(baseImage,baseFilter,uvFor(0u,uv));}
  if(coords[1].y.w>0.){c.a*=textureSample(alphaImage,alphaFilter,uvFor(1u,uv)).g;}
  return c;
}
@group(2) @binding(0) var depthSampler:sampler_comparison;
@group(2) @binding(1) var sunMap:texture_depth_2d;
struct Vertex {
  @location(8) uv:vec4f,
  @location(0) point:vec3f, @location(1) normal:vec3f, @location(2) color:vec4f,
  @location(3) x:vec4f, @location(4) y:vec4f, @location(5) z:vec4f,
  @location(6) translation:vec4f, @location(7) tint:vec3f,
}
struct Fragment {
  @builtin(position) clip:vec4f,
  @location(0) point:vec3f, @location(1) normal:vec3f,
  @location(2) color:vec4f, @location(3) depth:f32, @location(4) uv:vec4f,
}
fn safeUnit(v:vec3f)->vec3f {
  return v*inverseSqrt(max(dot(v,v),1e-28));
}
@vertex fn place(in:Vertex)->Fragment {
  let world = obj.world * mat4x4f(in.x,in.y,in.z,in.translation);
  let p=world*vec4f(in.point,1.);
  let eye=frame.view*p;
  var out:Fragment;
  out.clip=frame.projection*eye;
  out.point=p.xyz;
  let x=cross(world[1].xyz,world[2].xyz);
  let y=cross(world[2].xyz,world[0].xyz);
  let z=cross(world[0].xyz,world[1].xyz);
  let sign=select(1.,-1.,dot(x,world[0].xyz)<0.);
  out.normal=sign*safeUnit(mat3x3f(x,y,z)*in.normal);
  out.color = obj.tint*vec4f(in.tint,1.)*select(vec4f(1.),in.color,obj.flags.x>0.);
  out.uv=in.uv;
  out.depth = -eye.z;
  return out;
}
struct Mask { @builtin(position) clip:vec4f, @location(0) uv:vec4f, @location(1) alpha:f32 }
@vertex fn caster(in:Vertex)->Mask {
  let world = obj.world * mat4x4f(in.x,in.y,in.z,in.translation);
  let p = frame.lightClip*(world*vec4f(in.point,1.));
  return Mask(vec4f(p.xy,(p.z+p.w)*.5,p.w),in.uv,select(1.,in.color.a,obj.flags.x>0.));
}
@fragment fn mask(in:Mask) {
  if (obj.tint.a*in.alpha*tintAt(in.uv).a<obj.flags.y){discard;}
}
fn litAt(p:vec3f,n:vec3f)->f32 {
  let q=frame.lightClip*vec4f(p+n*frame.shadow.z,1.);
  let t=q.xyz/q.w*vec3f(.5,-.5,.5)+vec3f(.5);
  if(any(t<vec3f(0.))||any(t>vec3f(1.))){return 1.;}
  let depth=t.z+frame.shadow.w;
  var v=textureSampleCompareLevel(sunMap,depthSampler,t.xy,depth);
  if(frame.shadow.x<=0.){return v;}
  let step=frame.shadow.xy;
  v+=textureSampleCompareLevel(sunMap,depthSampler,t.xy+step*vec2f(.84,-.34),depth);
  v+=textureSampleCompareLevel(sunMap,depthSampler,t.xy+step*vec2f(-.34,-.84),depth);
  v+=textureSampleCompareLevel(sunMap,depthSampler,t.xy+step*vec2f(-.84,.34),depth);
  v+=textureSampleCompareLevel(sunMap,depthSampler,t.xy+step*vec2f(.34,.84),depth);
  return v*.2;
}
const invPi=.31830988618;
fn reflectance(base:vec3f,n:vec3f,l:vec3f,eye:vec3f,rough:f32,metal:f32)->vec3f {
  let nl=max(dot(n,l),0.);
  if(obj.surface.x<1.5){return base*(nl*invPi);}
  let nv=max(dot(n,eye),.0001);
  let h=safeUnit(eye+l);
  let nh=max(dot(h,n),0.);
  let lv=max(dot(l,h),0.);
  let a=max(.0025,rough*rough);
  let aa=a*a;
  let den=nh*nh*(aa-1.)+1.;
  let distribution=aa/max(1e-11,den*den);
  let v=nl*sqrt(aa+(1.-aa)*nv*nv)+nv*sqrt(aa+(1.-aa)*nl*nl);
  let visibility=.5/max(1e-6,v);
  let f0=mix(vec3f(.04),base,metal);
  let f=mix(f0,vec3f(1.),pow(clamp(1.-lv,0.,1.),5.));
  return nl*invPi*((vec3f(1.)-f)*(1.-metal)*base+distribution*f*visibility);
}
fn display(linear:vec3f)->vec3f {
  let x=max(vec3f(0.),linear);
  return select(x*12.92,1.055*pow(x,vec3f(1./2.4))-vec3f(.055),x>vec3f(.0031308));
}
@fragment fn paint(in:Fragment,@builtin(front_facing) front:bool)->@location(0) vec4f {
  let px=dpdx(in.point);
  let py=-dpdy(in.point);
  let geometric=safeUnit(cross(px,py));
  let rgba=in.color*tintAt(in.uv);
  let albedo=rgba.rgb;
  var emission=obj.emission.rgb;
  var radiance=albedo+emission;
  if(obj.surface.x>.5) {
    let normal=select(-safeUnit(in.normal),safeUnit(in.normal),front);
    let basis=select(normal,geometric,obj.flags.z>0.);
    var n=basis;
    var rough=obj.surface.y;
    var metal=obj.surface.z;
    var indirect=1.;
    if(coords[6].y.w>0.) {
      let uv=uvFor(6u,in.uv);
      let du=dpdx(uv);
      let dv=-dpdy(uv);
      let coX=cross(py,basis);
      let coY=cross(basis,px);
      let t=coX*du.x+coY*dv.x;
      let b=coX*du.y+coY*dv.y;
      let scale=inverseSqrt(max(max(dot(t,t),dot(b,b)),1.e-22));
      let bump=textureSample(normalImage,normalFilter,uv).xyz*2.-1.;
      n=safeUnit(basis*bump.z+(bump.x*obj.details.x*t+bump.y*obj.details.y*b)*scale);
    }
    if(obj.surface.x>1.5){
      if(coords[2].y.w>0.){rough*=textureSample(roughImage,roughFilter,uvFor(2u,in.uv)).g;}
      if(coords[3].y.w>0.){metal*=textureSample(metalImage,metalFilter,uvFor(3u,in.uv)).b;}
    }
    if(coords[4].y.w>0.){emission*=textureSample(glowImage,glowFilter,uvFor(4u,in.uv)).rgb;}
    if(coords[5].y.w>0.){indirect=mix(1.,textureSample(ambientImage,ambientFilter,uvFor(5u,in.uv)).r,obj.details.z);}
    let eye=safeUnit(frame.eye.xyz-in.point);
    var direct=vec3f(0.);
    for(var i=0u;i<u32(frame.sky.w);i++) {
      let sun=frame.suns[i];
      var visible=1.;
      if(i==0u&&frame.eye.w>0.&&obj.emission.w>0.){
        visible=litAt(in.point,basis);
      }
      direct+=visible*sun.color.rgb*reflectance(albedo,n,sun.direction.xyz,eye,rough,metal);
    }
    for(var i=0u;i<u32(frame.ground.w);i++){
      let lamp=frame.lamps[i];
      let delta=lamp.position.xyz-in.point;
      let len=max(length(delta),.0001);
      var fade=1.;
      if(lamp.position.w>0.){fade=max(0.,1.-pow(len/lamp.position.w,4.));}
      let power=fade*fade/max(.01,pow(len,lamp.color.w));
      direct+=lamp.color.xyz*power*reflectance(albedo,n,delta/len,eye,rough,metal);
    }
    let ambient=mix(frame.ground.rgb,frame.sky.rgb,.5+.5*n.y);
    radiance=emission+direct+indirect*ambient*invPi*albedo*(1.-metal);
  }
  if(obj.surface.w>0.) {
    if(frame.fog.z>0.) {
      let k=frame.fog.z*in.depth;
      radiance=mix(radiance,frame.mist.rgb,1.-exp(-k*k));
    } else if(frame.fog.y>frame.fog.x){
      radiance=mix(radiance,frame.mist.rgb,smoothstep(frame.fog.x,frame.fog.y,in.depth));
    }
  }
  if(rgba.a<obj.flags.y){discard;}
  return vec4f(display(radiance),rgba.a);
}
`
