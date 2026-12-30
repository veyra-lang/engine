import { cast } from './cast.mjs'

const shaped = (vm, what, ...rule) => {
  vm.e['mould' + what](...rule)
  return cast(vm, true)
}
// handwork.vey shapes these: a seed and a kind for each plant.
export const handwork = (vm, low) => ({
  block: shaped(vm, 'Plank'),
  billow: shaped(vm, 'Billow', low),
  canopy: shaped(vm, 'Spray', 18319, 0, low).computeVertexNormals(),
  spray: shaped(vm, 'Spray', 9477, 1, low).computeVertexNormals(),
  herb: shaped(vm, 'Spray', 14637, 2, low).computeVertexNormals(),
  vine: shaped(vm, 'Spray', 3471, 3, low).computeVertexNormals(),
  cord: shaped(vm, 'Coil', low).computeVertexNormals(),
})

export const timber = String.raw`
  vec3 face=abs(baseNormal);
  vec2 cut=face.y>.56?worldPoint.xz:face.x>.59?worldPoint.yz:worldPoint.yx;
  float m=foodBand(cut*vec2(4.53,.61));
  float warp=foodBand(cut*vec2(17.,1.43));
  float knot=foodBand(cut*vec2(1.37,.74));
  float arc=cut.x*9.3+.67*m+.243*warp+1.663*knot;
  float fiber=foodWave(arc*6.283)+.63*foodWave(arc*17.24+.519*warp);
  float dust=foodBand(cut*vec2(91.,11.1));
  float pores=.24*warp+.34*m+.096*fiber+.173*dust;
  albedo*=.41+.863*pores+.27*knot;
  normalView=combNormal(pores,worldPoint,normalView,.018);
  roughnessValue=.53+.218*warp;
`
export const leafFace = String.raw`
  vec2 st=rawPrimary;
  float blade=abs(st.x-.5);
  float vein=1.-smoothstep(.007,.017+fwidth(blade),blade);
  float cut=foodWave(57.21*(st.y-.417*blade));
  float patina=foodBand(worldPoint.xz*4.137+worldPoint.y);
  albedo*=.791+.307*patina+.195*vein+.067*cut;
  normalView=normalize(normalView+.054*vec3(cut,vein,patina-.5));
`
export const leafLight = String.raw`
  float stream=max(0.,dot(-normalView,sunDirection[0]));
  float edge=pow(1.-abs(clamp(dot(normalView,eyeDirection),-1.,1.)),2.);
  radiance+=albedo*vec3(.887,.751,.169)*(.46*stream+.28*edge);
  radiance+=vec3(.059,.051,.003)*(edge*.72+.13);
`
export const clothFibre = String.raw`
  vec3 face=abs(baseNormal);
  vec2 square=face.y>.624?worldPoint.xz:face.x>.636?worldPoint.zy:worldPoint.xy;
  vec2 mill=square*vec2(183.3,207.8);
  float slub=foodBand(square*37.32);
  float lint=.31*foodWave(mill.x)*foodWave(mill.y)+.691*slub;
  albedo*=.804+.453*lint;
  normalView=combNormal(lint,worldPoint,normalView,.0043);
`
export const crust = String.raw`
  vec2 cut=worldPoint.xy+worldPoint.z*vec2(.337,-.628);
  float air=foodBand(cut*8.351);
  float granules=foodBand(cut*63.1);
  float split=foodBand(cut*23.4);
  float oven=foodBand(cut*2.831+.77*air);
  float score=smoothstep(.33,.56,oven+.13*air);
  float flour=smoothstep(.613,.901,granules);
  float surface=.29*air+.53*oven+.187*split+.061*granules;
  albedo*=vec3(.34,.257,.131)+vec3(.861,.734,.581)*surface+.237*score;
  albedo+=vec3(.251,.204,.172)*flour;
  normalView=combNormal(surface,worldPoint,normalView,.041);
  roughnessValue=.631+.182*air;
`
export const berry = String.raw`
  vec2 fid=rawPrimary*vec2(11.,6.976);
  fid.x+=.45*sin(fid.y*3.1);
  vec2 d=fract(fid)-.5;
  float bump=1.-smoothstep(.17,.57,length(d));
  float pip=smoothstep(.863,.964,foodBand(worldPoint.xy*41.+worldPoint.z*9.43));
  albedo*=.531+.563*bump;
  albedo+=vec3(.283,.091,.038)*pip;
  normalView=combNormal(bump*.183+pip*.076,worldPoint,normalView,.042);
  roughnessValue=.291+.06*bump;
`
export const berryGlow = String.raw`
  float edge=pow(1.-abs(clamp(dot(normalView,eyeDirection),-1.,1.)),2.);
  radiance+=vec3(.417,.023,.014)*(.067+edge*.571);
  radiance+=vec3(.39,.273,.237)*pow(max(0.,dot(reflect(-eyeDirection,normalView),normalize(vec3(-.6,.7,.33)))),18.);
`
export const milk = String.raw`
  float ring=abs(fract(rawPrimary.x*3.)-.5);
  vec2 st=vec2(ring*2.73,(rawPrimary.y-.488)*3.76);
  float petals=length(st)+.096*cos(5.*atan(st.y,st.x+.0001));
  float paint=1.-smoothstep(.261,.296,petals);
  float pollen=1.-smoothstep(.087,.091,length(st));
  albedo=mix(albedo,vec3(.723,.059,.069),paint);
  albedo=mix(albedo,vec3(.97,.673,.163),pollen);
  albedo*=.968+.054*foodBand(worldPoint.xy*14.+worldPoint.z);
`
export const ember = String.raw`
  float side=abs(dot(eyeDirection,baseNormal));
  emission=albedo*(1.231+side*2.93)+vec3(.74,.188,.024)*side;
  albedo*=.067;
`
export const silverLining = String.raw`
  vec3 air=worldPoint*.42;
  vec2 root=air.xy+.32*air.z;
  float fold=foodBand(root+air.z*.23);
  float veil=foodBand(air.zy*2.83+.648*fold+air.x*.47);
  float curl=foodBand(air.xy*5.715+veil*.868+air.z*2.73);
  float wool=foodBand(air.yz*13.7+curl*.822+air.x*.664);
  float cotton=.48*fold+.268*veil+.171*curl+.081*wool;
  vec3 fluff=normalize(normalView+vec3(.513*(veil-.5),.793*(cotton-.5),.516*(curl-.5)));
  float silver=pow(1.-abs(clamp(dot(normalView,eyeDirection),-1.,1.)),2.);
  float face=dot(fluff,normalize(vec3(-.69,.591,.36)));
  float beam=clamp(.238+.38*face+.727*(cotton-.5)+.57*vertexTint.r,0.,1.);
  vec3 glow=mix(vec3(.244,.429,.612),vec3(1.59,1.30,1.083),smoothstep(.091,.98,beam));
  radiance=glow+silver*vec3(.347,.321,.254)+vec3(.319,.224,.16)*smoothstep(.571,.83,cotton);
`
