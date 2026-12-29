// The same paving code runs on the playable lane and its recessed verge.
// Smooth cell boundaries and integrated edge bevels avoid flicker at speed.
export const noise2 = String.raw`
float foodHash(vec2 q){
 vec3 p=fract(vec3(q.xyx)*.14441);p+=dot(p,p.zyx+27.114);return fract((p.x+p.z)*p.y);
}
float foodNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(foodHash(i),foodHash(i+vec2(1.,0.)),f.x),mix(foodHash(i+vec2(0.,1.)),foodHash(i+vec2(1.)),f.x),f.y);
}
// Fade frequencies past Nyquist to their mean instead of sparkling in motion.
float foodBand(vec2 p){
 vec2 f=fwidth(p);
 return .5+(foodNoise(p)-.5)*(1.-smoothstep(.36,1.32,max(f.x,f.y)));
}
float foodWave(float x){
 return sin(x)*(1.-smoothstep(.97,3.8,fwidth(x)));
}
float foodPore(vec2 p){
 vec2 id=floor(p);
 float r=foodHash(id);
 vec2 d=fract(p)-.33-vec2(r,foodHash(id+vec2(3.21,7.77)))*.34;
 float c=.057+.271*foodHash(id-vec2(2.07,8.52));
 float edge=length(d*vec2(1.,.79+.64*r))-c;
 float aa=.017+.31*min(1.7,fwidth(p.x)+fwidth(p.y));
 return (1.-smoothstep(-aa,aa,edge))*(1.-smoothstep(.6,1.27,aa*2.));
}
vec3 combNormal(float h,vec3 world,vec3 n,float amplitude){
 vec3 px=dFdx(world),py=dFdy(world);
 vec3 a=cross(py,n),b=cross(n,px);
 float det=dot(px,a);
 vec3 slope=amplitude*sign(det)*(dFdx(h)*a+dFdy(h)*b)/max(.0000001,abs(det));
 return normalize(n-slope*inversesqrt(1.+.38*dot(slope,slope)));
}
`
export const stone = String.raw`
    vec2 pavers=worldPoint.xz*vec2(.913,1.19);
    vec2 texels=fwidth(pavers);
    float path=foodBand(pavers*.687);
    float grit=foodBand(pavers*12.77);
    float flakes=foodBand(pavers*39.73);
    float dust=foodBand(pavers*94.4);
    vec2 drift=vec2(foodBand(pavers*1.582),foodBand(pavers.yx*2.03+3.183));
    pavers+=.129*(drift-.5)+.047*(grit-.5)+.013*(flakes-.5);
    float row=floor(pavers.y);
    pavers.x+=.427*row+.292*foodHash(vec2(row,3.1));
    float stoneId=foodHash(floor(pavers));
    vec2 q=abs(fract(pavers)-.5);
    float corner=.092+.096*stoneId;
    vec2 cell=q-vec2(.478,.468)+corner;
    float edge=corner-min(max(cell.x,cell.y),0.)-length(max(cell,0.));
    float aa=.004+min(.119,.396*max(texels.x,texels.y));
    float seam=1.-smoothstep(-.008-aa,.006+aa,edge);
    float slope=smoothstep(-.033,.087,edge);
    float bevel=smoothstep(.011,.063,edge)*(1.-smoothstep(.071,.182,edge));
    float stain=.57*grit+.29*flakes+.14*dust;
    float wear=foodBand(worldPoint.xz*3.71);
    float fleck=smoothstep(.65,.94,dust);
    float moss=smoothstep(.324,.79,path+.62*(grit-.5));
    vec3 stoneTint=mix(vec3(.374,.24,.188),vec3(.817,.637,.464),stoneId);
    stoneTint=mix(stoneTint,vec3(.417,.416,.403),.64*smoothstep(.716,.814,stoneId));
    stoneTint*=.568+.489*stain+.196*wear+.053*bevel+.174*fleck;
    vec3 dirt=mix(vec3(.092,.044,.026),vec3(.138,.205,.037),moss);
    dirt*=.37+.79*flakes+.57*grit;
    float cushion=smoothstep(-.018,.029,edge+.028*(grit-.5));
    albedo=mix(dirt,stoneTint,cushion*(1.-.12*seam));
    float dusting=foodBand(pavers*8.01);
    albedo*=.891+.189*dusting+.047*bevel;
    albedo*=.77+.22*slope+.09*path;
    float height=.83*slope-.287*seam+.097*wear+.119*grit+.038*flakes+.013*dust;
    normalView=combNormal(height,worldPoint,normalView,.056);
    roughnessValue=.561+.136*grit+.183*seam;
`
export const cloth = String.raw`
    vec2 linen=vec2(worldPoint.x,d);
    vec2 warp=linen*vec2(173.,157.);
    float slub=foodBand(linen*31.);
    float crossing=foodWave(warp.x)*foodWave(warp.y);
    float over=foodWave(warp.x*2.)+.81*foodWave(2.*warp.y);
    float fiber=.17*(slub-.5)+.123*crossing+.069*over;
    float seam=.5-abs(x-.5);
    float edge=seam+.0021*(slub-.5);
    float fuzz=min(.009,.001+fwidth(edge)*.5);
    float hem=(1.-smoothstep(.011-fuzz,.011+fuzz,abs(edge-.119)))+
      .92*(1.-smoothstep(.003-fuzz,.003+fuzz,abs(edge-.146)));
    vec2 plaid=linen*vec2(.614,.721);
    vec2 broad=smoothstep(-.011,.011,sin(plaid*6.28318));
    float dye=.072*(broad.x+broad.y)+.076*broad.x*broad.y;
    vec3 napkin=mix(vec3(.883,.776,.589),vec3(.507,.029,.017),max(dye,hem));
    napkin*=1.+fiber*.71;
    float board=1.-smoothstep(.078,.081,edge);
    albedo=mix(napkin,vec3(.354,.139,.058)*maple(vec2(d*1.54,p.x)),board);
    albedo*=1.-.642*(1.-smoothstep(.0,.007,abs(edge-.078)));
    float hand=foodWave(69.71*d)*smoothstep(.003,.009,edge)*(1.-smoothstep(.003,.006,abs(edge-.153)));
    albedo*=.981+.081*foodBand(linen*12.23)+hand*.084;
    normalView=combNormal(fiber+.24*hem+.072*foodNoise(linen*4.77)+.089*hand,worldPoint,normalView,.0076);
    roughnessValue=.91-.24*board;
`
export const crumb = String.raw`
    vec2 bread=worldPoint.xz;
    float bubbles=foodBand(bread*4.93);
    float toasted=foodBand(bread*2.03+.74*bubbles);
    float dough=foodBand(bread*27.3+.78*bubbles);
    float granules=foodBand(bread*99.);
    vec2 twist=mat2(.798,-.603,.603,.798)*bread;
    vec2 bend=vec2(bubbles,toasted);
    float blister=foodPore(twist*5.783+.857*bend+.17*dough);
    float fleck=foodPore(bread*17.581+.791*bend);
    float pit=max(blister*(.183+.636*toasted),fleck*.56);
    float corner=abs(x-.5)+.052*toasted+.012*(dough-.5);
    float crust=smoothstep(.409,.492,corner);
    float end=1.-smoothstep(.035,.391,min(d,bookLength-d));
    crust=max(crust,end);
    float sugar=smoothstep(.614,.848,granules);
    vec3 meat=mix(vec3(.571,.211,.041),vec3(1.,.774,.427),.56*bubbles+.44*toasted);
    vec3 edge=mix(vec3(.218,.049,.008),vec3(.799,.357,.076),toasted);
    albedo=mix(meat,edge,crust);
    albedo*=1.+(granules-.5)*.371+(dough-.5)*.256-.612*pit;
    albedo+=vec3(.289,.247,.199)*sugar*(1.-pit);
    float oat=foodBand(twist*39.13+bend*3.86);
    float flour=smoothstep(.363,.789,dough*.7+.3*granules);
    albedo=mix(albedo,vec3(.991,.846,.672),flour*.384);
    albedo*=.871+.219*oat+.079*flour;
    float air=.231*dough+.079*granules+.103*oat+.627*toasted-pit*.219-.434*crust;
    normalView=combNormal(air,worldPoint,normalView,.028);
    roughnessValue=.842-.152*sugar;
`
export const conserve = String.raw`
    vec2 smear=vec2((x-.5)*4.69,(d-.48*bookLength)*.651);
    float fruit=foodBand(smear*4.9);
    float pulp=foodBand(smear*11.87+.82*fruit);
    float jamEdge=length(smear)+.23*bubbles+.081*toasted+.23*fruit+.037*pulp;
    float jam=1.-smoothstep(1.244,1.293,jamEdge);
    float cherry=fruit*.41+.59*pulp;
    float pips=foodPore(smear*vec2(14.,21.));
    vec3 spread=mix(vec3(.071,.0009,.006),vec3(.731,.014,.025),cherry);
    spread+=vec3(.367,.237,.107)*smoothstep(.7,.944,granules)*pips;
    albedo=mix(albedo,spread,jam);
    roughnessValue=mix(.79,.193+.11*pulp,jam);
    normalView=mix(normalView,combNormal(.794*fruit+.382*pulp+.052*pips+jam,worldPoint,baseNormal,.037),jam);
`
export const spoon = String.raw`
    vec2 polar=vec2(x*2.7,d*.639);
    float warp=foodBand(polar*vec2(4.3,.741));
    float cut=foodBand(polar*vec2(11.13,1.317)+.41*warp);
    float hand=foodBand(polar*vec2(43.,2.73));
    float grain=foodWave(67.37*polar.x+4.467*warp+1.822*cut);
    float heart=foodWave(143.37*polar.x+5.416*warp+.977*hand);
    float join=smoothstep(.367,.493,abs(x-.5));
    float stripe=.081*grain+.043*heart+.271*cut+.206*warp+.123*hand;
    albedo=mix(vec3(.237,.081,.023),vec3(.817,.446,.173),.41+stripe);
    albedo*=1.-.311*join;
    normalView=combNormal(stripe-.33*join,worldPoint,normalView,.018);
    normalView=normalize(normalView+vec3((.5-x)*.12,.0,.0));
    roughnessValue=.497+.123*warp;
`
export const hammered = String.raw`
    vec2 coord=worldPoint.xz+worldPoint.y*vec2(-.463,.915);
    float castMark=foodBand(10.47*coord);
    float tarnish=foodBand(coord*2.83);
    float flecks=foodBand(54.*coord);
    float pits=foodPore(coord*10.47);
    albedo*=.51+.531*tarnish+.193*castMark+.08*flecks-.038*pits;
    float etching=foodNoise(coord*6.36);
    normalView=combNormal(.429*etching+.193*castMark+.021*flecks-.036*pits,worldPoint,normalView,.013);
    roughnessValue=.246+.184*tarnish+.037*flecks+.083*metalnessValue;
`
export const enamel = String.raw`
    vec3 ray=reflect(-eyeDirection,normalView);
    float pitch=atan(ray.x,ray.z);
    float gap=abs(fract(pitch*.839)-.5);
    float transom=smoothstep(-.11,.02,ray.y)*(1.-smoothstep(.61,.74,ray.y));
    float window=(1.-smoothstep(.064,.239,gap))*transom;
    float mullion=1.-smoothstep(.008,.053,abs(fract(pitch*3.356)-.5));
    float rail=1.-smoothstep(.007,.039,abs(ray.y-.298));
    float hearth=pow(max(0.,dot(ray,normalize(vec3(.636,-.084,-.741)))),14.);
    float rim=1.-clamp(dot(eyeDirection,normalView),0.,1.);
    vec3 light=mix(vec3(.123,.057,.044),vec3(.268,.294,.311),smoothstep(-.129,.494,ray.y));
    light+=vec3(1.21,.911,.603)*window*(1.-.591*mullion)*(1.-.573*rail);
    light+=vec3(.643,.281,.071)*hearth;
    float skyStrip=pow(clamp(dot(ray,normalize(vec3(-.801,.49,.18))),0.,1.),13.);
    float rimStrip=pow(clamp(dot(ray,normalize(vec3(.41,.216,.86))),0.,1.),8.);
    light+=vec3(1.63,1.187,.912)*(skyStrip+.371*rimStrip);
    radiance+=light*((.123+.477*metalnessValue)*albedo+vec3(.023)+.359*rim*rim);
`

// Boards run with the course. Use lane coordinates for the cut and world
// detail for the flour, which stays put on the wooden kitchen counters.
export const deckPlank = String.raw`
    vec2 board=vec2(4.87*x,d);
    float gap=.5-abs(fract(board.x+.5)-.5);
    float joint=1.-smoothstep(.007,.012+fwidth(gap),gap);
    float edgeWeight=1.-smoothstep(.013,.072,gap);
    float plank=foodHash(vec2(floor(board.x+.5),9.37));
    float whorl=foodBand(board*vec2(3.14,.391));
    float curl=foodBand(board*vec2(11.86,1.581)+whorl);
    float strand=board.x*18.13+1.231*whorl+.387*curl;
    float fibre=.044*foodWave(6.283*strand)+.071*foodWave(strand*2.7+.23*curl);
    float ring=foodBand(board*vec2(71.3,9.17));
    float patina=foodBand(board*vec2(1.37,.78));
    float splinter=foodBand(board*vec2(151.3,21.1));
    float bevel=.12*edgeWeight+.287*joint;
    float depth=.183*whorl+.293*curl+.471*fibre+.071*ring-bevel;
    normalView=combNormal(depth,worldPoint,normalView,.018);
    albedo*=vec3(.78,.642,.511)*(.541+.268*plank+.233*patina+.21*ring+fibre-.481*joint);
    albedo+=vec3(.077,.046,.023)*smoothstep(.792,.934,splinter);
    roughnessValue=.53+.196*curl+.211*edgeWeight;
`

export const storyCloth = String.raw`
    vec2 card=vec2(4.83*x,d);
    float embossed=foodBand(card*vec2(68.,84.));
    float grain=foodBand(card*vec2(7.23,9.61));
    float edgewear=(1.-smoothstep(.031,.153,strip))*(.36+.64*grain);
    float imprint=1.-smoothstep(.006,.013,abs(strip-.067));
    float stitch=imprint*smoothstep(-.05,.05,foodWave(76.*(card.x+card.y)));
    albedo*=.662+.218*embossed+.219*grain;
    albedo=mix(albedo,vec3(.943,.507,.169),stitch*.643+.088*edgewear);
    normalView=combNormal(.18*embossed-.61*imprint,worldPoint,normalView,.008);
    roughnessValue=.671+.188*grain-.261*stitch;
`
