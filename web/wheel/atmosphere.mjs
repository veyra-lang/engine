// The same direction lights the counter and projects each kitchen window
// through the steam. Both the glass grid and the shafts stay in world space.
export const kitchenSun = [18, 9.5, -10.16]

export const weatherSky = String.raw`
vec3 daylight(vec3 d,vec3 sky){
   vec3 sun=normalize(vec3(-.386,.371,-1.));
   float cosine=max(0.,dot(sun,d));
   float below=1.-smoothstep(-.19,.18,d.y);
   vec2 p=d.xz*(1.46/max(.116,d.y+.41));
   p.x+=.018*clock;
   float n=noise(p);
   float mass=.49*n+.271*noise(p*2.39+n)+.151*noise(p*5.73)+.088*noise(p*13.93);
   float vapour=smoothstep(.486,.786,mass)*smoothstep(-.036,.133,d.y);
   vec3 air=mix(vec3(.421,.575,.684),vec3(1.34,1.121,.922),smoothstep(.415,.746,mass));
   air+=vec3(.375,.286,.149)*smoothstep(.63,.94,cosine);
   sky=mix(sky,air,vapour);
   sky+=vec3(.817,.636,.371)*(.152*pow(cosine,6.)+.59*pow(cosine,49.)+1.6*pow(cosine,512.));
   return sky+vec3(.045,.037,.023)*below;
}
`

export const windows = String.raw`
uniform float chamber,lastWindow;
uniform vec2 glassSlope;
vec2 throughGlass(vec3 p){
 return p.yz+glassSlope*(14.1-p.x);
}
float transmittance(vec2 panel){
 float bay=abs(mod(panel.y+5.25,21.)-10.5);
 float transom=abs(panel.x-4.994);
 vec2 grille=abs(fract(vec2(transom/1.987,bay/2.06)+.5)-.5);
 float opening=1.-smoothstep(3.43,4.38,max(bay,transom));
 return opening*(.427+.573*smoothstep(.0,.137,min(grille.x,grille.y)));
}

// High transoms re-emit diffuse sky through long panes. The camera ray is
// clipped by scene depth, the window plane and the measured depth of the bay.
// In the projected pane plane its integral is a softened line of light.
float throughPane(vec3 origin, vec3 ray, float reach, float glass, float pane) {
  vec2 tilt=vec2(.414,.844);
  float nearEdge=origin.z-glass;
  float limit=min(reach,nearEdge/max(.01,-ray.z));
  vec2 ellipse=vec2(1.425,.58);
  vec2 at=(origin.xy+tilt*nearEdge-vec2(pane,9.41))*ellipse;
  vec2 stepv=(ray.xy+tilt*ray.z)*ellipse;
  float speed=max(.047,dot(stepv,stepv));
  float mid=-dot(stepv,at)/speed;
  vec2 offset=at+stepv*mid;
  float s=nearEdge+ray.z*mid;
  float depth=smoothstep(.15,2.351,s)*(1.-smoothstep(10.73,15.117,s));
  float span=smoothstep(-1.3,.766,limit-mid)*smoothstep(.0,2.31,mid);
  float haze=.08*exp(-.379*dot(offset,offset))+.92*exp(-2.127*dot(offset,offset));
  return haze*span*depth*min(1.37,inversesqrt(speed));
}
float clerestory(vec3 p) {
  vec3 ray=mat3(cameraToWorld)*normalize(p);
  vec3 origin=cameraToWorld[3].xyz;
  float distance=min(40.,length(p));
  float z=-7.588+21.*floor((origin.z+7.588)/21.);
  float light=0.;
  for(int j=0;j<2;j++){
    if(z<lastWindow-.01)break;
    light+=throughPane(origin,ray,distance,z,5.156);
    light+=.683*throughPane(origin,ray,distance,z,3.682);
    light+=.447*throughPane(origin,ray,distance,z,.736);
    z-=21.;
  }
  return light*smoothstep(.29,.83,-ray.z);
}
`
