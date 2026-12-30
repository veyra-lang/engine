// Seven skies for one night. An hour replaces the light and the sky of a
// course. Geometry, colliders and the painted road never change.
const base = {
  stars: 0,
  moon: 0,
  aurora: 0,
  rain: 0,
  exposure: 1,
  lampColor: 0xffb25e,
}
export const skies = [
  {
    ...base,
    name: 'Dusk',
    zenith: 0x3a4c9c,
    horizon: 0xff9058,
    mist: 0xd98274,
    sun: 0xffa45c,
    power: 5.1,
    ground: 0xc06a4e,
    sky: 0xa9b4f2,
    h: 1.05,
    lamp: 3.2,
    stars: 0.18,
  },
  {
    ...base,
    name: 'Blue hour',
    zenith: 0x18409e,
    horizon: 0x9cc4ff,
    mist: 0x5f8bd4,
    sun: 0xa9c6ff,
    power: 3,
    ground: 0x6474b8,
    sky: 0x9fc3ff,
    h: 1.02,
    lamp: 8.6,
    stars: 0.4,
    moon: 0.7,
  },
  {
    ...base,
    name: 'Lantern hour',
    zenith: 0x17164e,
    horizon: 0xc4567e,
    mist: 0x643a78,
    sun: 0xc79aff,
    power: 2.5,
    ground: 0x743c68,
    sky: 0xa08cff,
    h: 0.84,
    lamp: 12,
    stars: 0.75,
    moon: 0.85,
  },
  {
    ...base,
    name: 'Midnight',
    zenith: 0x040824,
    horizon: 0x24478f,
    mist: 0x152960,
    sun: 0xa4c4ff,
    power: 2.5,
    ground: 0x223064,
    sky: 0x6c98ff,
    h: 0.68,
    lamp: 13.5,
    stars: 1,
    moon: 1,
    exposure: 1.06,
  },
  {
    ...base,
    name: 'Witching hour',
    zenith: 0x060a28,
    horizon: 0x1a6e68,
    mist: 0x10404e,
    sun: 0x8cffdc,
    power: 2.2,
    ground: 0x24484e,
    sky: 0x70d8d8,
    h: 0.72,
    lamp: 13,
    stars: 0.9,
    moon: 0.55,
    aurora: 1,
    exposure: 1.06,
  },
  {
    ...base,
    name: 'Small hours',
    zenith: 0x1c2738,
    horizon: 0x5a7186,
    mist: 0x3d5268,
    sun: 0xa9c0de,
    power: 2.7,
    ground: 0x4a5a6c,
    sky: 0xa9c4e0,
    h: 1.06,
    lamp: 10,
    rain: 1,
    exposure: 1.08,
  },
  {
    ...base,
    name: 'Sunrise',
    zenith: 0x5b92ea,
    horizon: 0xffc263,
    mist: 0xffb48a,
    sun: 0xffc886,
    power: 6.1,
    ground: 0xffa478,
    sky: 0xcfe0ff,
    h: 1.12,
    lamp: 1.5,
  },
]

export const nightSky = String.raw`
uniform vec3 zenith,rimLight,moonTint;
uniform float hourOn,starlight,auroraGlow,storm,moonUp,flash;
float starField(vec2 p,float size){
  vec2 cell=floor(p),f=fract(p)-.5;
  float seed=hash(cell);
  vec2 shift=vec2(hash(cell+7.1),hash(cell+3.7))-.5;
  float d=length(f-shift*.7);
  float twinkle=.7+.3*sin(clock*(1.+3.*seed)+seed*40.);
  return step(.86,seed)*smoothstep(size*(.4+seed),0.,d)*twinkle;
}
vec3 curtain(vec3 d){
  float up=max(.04,d.y);
  vec2 p=d.xz/up;
  vec3 sum=vec3(0.);
  for(int i=0;i<3;i++){
    float k=float(i);
    float bend=noise(p*(.32+.11*k)+vec2(clock*.05,k*4.7))*3.4;
    float line=abs(sin(p.x*(.52+.1*k)+bend+clock*.07));
    float ray=.62+.38*noise(vec2(p.x*5.+bend*3.,clock*.4+k));
    sum+=mix(vec3(.06,.95,.52),vec3(.55,.22,.98),clamp(k*.42+d.y*.7,0.,1.))*pow(1.-line,5.)*ray/(1.+k*.6);
  }
  return sum*smoothstep(.02,.24,d.y)*smoothstep(1.1,.3,d.y);
}
vec3 hourSky(vec3 d){
  float lift=smoothstep(-.06,.52,d.y);
  vec3 c=mix(rimLight,zenith,pow(lift,.62));
  c=mix(c,rimLight*.55,smoothstep(.0,-.3,d.y));
  float aim=max(.12,d.y+.32);
  vec2 q=d.xz/aim;
  if(d.y>-.05){
    float clear=smoothstep(.0,.2,d.y);
    vec2 s=d.xz/max(.2,d.y+.42);
    float stars=starField(s*19.,.12)+.72*starField(s*37.+11.,.15)+.5*starField(s*61.+3.,.17);
    c+=vec3(.92,.96,1.)*stars*starlight*clear*1.5;
    c+=curtain(d)*auroraGlow*.92;
  }
  vec3 to=normalize(vec3(.27,.205,-1.));
  float cosine=dot(to,d);
  float disc=smoothstep(.99585,.9963,cosine);
  float crater=.84+.16*noise(d.xy*48.+3.);
  c+=moonTint*moonUp*(disc*1.75*crater+.22*pow(max(0.,cosine),46.)+.1*pow(max(0.,cosine),9.));
  float n=noise(q*1.5+vec2(clock*.02,0.));
  float mass=.55*n+.3*noise(q*3.1+n*1.4+clock*.03)+.15*noise(q*7.3);
  float cover=smoothstep(mix(.52,.26,storm),mix(.82,.7,storm),mass)*smoothstep(-.02,.2,d.y);
  vec3 lit=mix(rimLight*.9+zenith*.25,rimLight*1.15+moonTint*.16,smoothstep(.5,.8,mass));
  c=mix(c,lit*mix(1.,.62,storm),cover*mix(.62,.95,storm));
  return c+vec3(.62,.74,1.)*flash*(.3+.7*cover);
}
`

// Rain is drawn through the lens. Three sheets at different depths follow
// the camera's motion, and near geometry hides the far ones.
export const rainfall = String.raw`
uniform float rainAmount,rainClock,rainSlant,flash,rushAmount,glint;
uniform vec3 glintColor;
uniform vec2 heart;
float drop(vec2 p,float seed){
  vec2 id=floor(p);
  float r=fract(sin(dot(id,vec2(127.1,311.7))+seed)*43758.5453);
  vec2 f=fract(p);
  float x=abs(f.x-.15-.7*r);
  return step(.54,r)*smoothstep(.05,.0,x)*smoothstep(.0,.25,f.y)*smoothstep(1.,.35,f.y);
}
vec3 wet(vec3 colour,float z){
  if(rainAmount<=0.)return colour;
  float ratio=ray.x/ray.y;
  float sum=0.;
  for(int i=0;i<3;i++){
    float k=float(i);
    float far=2.6+k*4.2;
    if(z<far)break;
    vec2 p=vec2((coord.x-.5)*ratio+(coord.y-.5)*(.11+rainSlant),coord.y);
    p*=vec2(26.+19.*k,3.1+1.7*k);
    p.y+=rainClock*(5.8-.9*k);
    sum+=drop(p,k*17.)*(.42-.1*k);
  }
  return colour+vec3(.62,.75,.92)*sum*rainAmount;
}
`
