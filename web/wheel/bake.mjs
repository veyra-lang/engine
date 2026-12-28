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
vec3 combNormal(float h,vec3 world,vec3 n,float amplitude){
 vec3 px=dFdx(world),py=dFdy(world);
 vec3 gradient=dFdx(h)*cross(py,n)+dFdy(h)*cross(n,px);
 return normalize(n-amplitude*gradient/max(.0000001,length(cross(px,py))));
}
`
export const stone = String.raw`
    vec2 pavers=worldPoint.xz*vec2(.939,1.547);
    float path=foodNoise(pavers*2.7);
    float dust=foodNoise(pavers*52.7);
    float flakes=foodNoise(pavers*16.88);
    pavers+=.027*vec2(path,flakes)+.076*vec2(foodNoise(pavers*1.7),path);
    pavers.x+=.429*floor(pavers.y)+.202*foodHash(vec2(floor(pavers.y),3.1));
    float stoneId=foodHash(floor(pavers));
    vec2 q=abs(fract(pavers)-.5);
    float m=.081+.086*stoneId;
    vec2 cell=q-vec2(.468,.453)+m;
    float boundary=min(max(cell.x,cell.y),0.)+length(max(cell,0.))-m;
    float seam=smoothstep(-.017,.029,boundary);
    float slope=1.-smoothstep(-.149,.013,boundary);
    float weather=foodNoise(pavers*7.31);
    float rough=(.68+.124*dust+.169*weather+.127*flakes);
    vec3 tile=mix(vec3(.503,.336,.233),vec3(.864,.684,.546),stoneId);
    tile*=rough*(.816+.231*path)+.126*slope;
    vec3 dirt=mix(vec3(.222,.119,.047),vec3(.143,.202,.019),smoothstep(.336,.734,path+.239*weather));
    dirt*=.71+.631*flakes;
    albedo=mix(tile,dirt,seam);
    float height=.62*slope-.311*seam+.178*weather+.074*dust+.084*flakes;
    normalView=combNormal(height,worldPoint,normalView,.037);
    roughnessValue=.724+.189*seam;
`
export const cloth = String.raw`
    vec2 linen=vec2(worldPoint.x*1.46,worldPoint.z*.861);
    vec2 threads=vec2(sin(linen.x*111.),sin(linen.y*188.));
    float warp=foodNoise(linen*31.);
    float fiber=warp*.116+.092*threads.x+.083*threads.y;
    float seam=.5-abs(x-.5);
    float hem=(1.-smoothstep(.014,.019,abs(seam-.116)))+.811*(1.-smoothstep(.003,.007,abs(seam-.147)));
    float broad=.24*step(.5,fract(linen.x*.341))+.27*step(.5,fract(linen.y*.439));
    vec3 napkin=mix(vec3(.836,.724,.572),vec3(.471,.084,.063),max(broad,hem));
    napkin*=1.+fiber*.467;
    float board=1.-smoothstep(.077,.086,seam);
    albedo=mix(napkin,vec3(.471,.191,.076)*maple(vec2(d*1.54,p.x)),board);
    albedo*=1.-.429*(1.-smoothstep(.0,.009,abs(seam-.08)));
    normalView=combNormal(fiber,worldPoint,normalView,.013);
`
export const crumb = String.raw`
    vec2 bread=worldPoint.xz;
    float bubbles=foodNoise(bread*4.77);
    float dough=foodNoise(bread*27.+.78*bubbles);
    float granules=foodNoise(bread*101.);
    float toasted=foodNoise(bread*7.9);
    float pit=1.-smoothstep(.057,.279,dough);
    float crust=smoothstep(.351,.461,abs(x-.5)+.034*toasted);
    float end=1.-smoothstep(.061,.477,min(d,bookLength-d));
    crust=max(crust,end);
    vec3 meat=mix(vec3(.657,.304,.083),vec3(.994,.793,.444),bubbles);
    vec3 edge=mix(vec3(.218,.063,.021),vec3(.765,.328,.052),toasted);
    albedo=mix(meat,edge,crust);
    albedo*=1.+(granules-.5)*.216+(dough-.5)*.181-pit*.481;
    albedo+=vec3(.168,.163,.149)*smoothstep(.692,.897,granules);
    normalView=combNormal(.492*dough+.133*granules+.59*toasted-pit*.218,worldPoint,normalView,.015);
`
export const conserve = String.raw`
    vec2 smear=vec2((x-.5)*4.69,(d-.48*bookLength)*.651);
    float jamEdge=length(smear)+.23*bubbles+.081*toasted;
    float jam=1.-smoothstep(1.13,1.18,jamEdge);
    float fruit=foodNoise(smear*4.9);
    float pulp=foodNoise(smear*11.87+.82*fruit);
    float cherry=fruit*.41+.59*pulp;
    vec3 spread=mix(vec3(.099,.002,.006),vec3(.587,.015,.029),cherry);
    spread+=vec3(.362,.258,.151)*smoothstep(.888,.963,granules);
    albedo=mix(albedo,spread,jam);
    roughnessValue=mix(.79,.227,jam);
    normalView=mix(normalView,combNormal(.792*fruit+.183*pulp+jam,worldPoint,baseNormal,.031),jam);
`
export const spoon = String.raw`
    albedo=vec3(.617,.277,.092)*maple(vec2(1.439*x+.364,d));
    albedo+=vec3(.104,.063,.009)*(1.-smoothstep(.006,.016,abs(abs(x-.5)-.43)));
    normalView=normalize(normalView+vec3((.5-x)*.12,.0,.0));
`
export const hammered = String.raw`
    vec2 coord=worldPoint.xz+worldPoint.y*vec2(-.463,.915);
    float castMark=foodNoise(14.5*coord);
    float tarnish=foodNoise(coord*3.13);
    float flecks=foodNoise(64.*coord);
    albedo*=.774+.287*tarnish+.145*castMark+.076*flecks;
    normalView=combNormal(.458*castMark+.042*flecks,worldPoint,normalView,.018);
    roughnessValue=.198+.156*tarnish;
`
export const enamel = String.raw`
    vec3 ray=reflect(-eyeDirection,normalView);
    float pitch=atan(ray.x,ray.z);
    float gap=abs(fract(pitch*1.113)-.5);
    float window=(1.-smoothstep(.132,.169,gap))*smoothstep(-.125,.066,ray.y)*(1.-smoothstep(.45,.55,ray.y));
    float mullion=1.-smoothstep(.006,.014,abs(fract(pitch*4.452)-.5));
    float top=1.-smoothstep(.016,.049,abs(ray.y-.104));
    float rim=1.-clamp(dot(eyeDirection,normalView),0.,1.);
    vec3 light=mix(vec3(.231,.114,.068),vec3(.586,.748,.901),smoothstep(-.1,.55,ray.y));
    light+=vec3(1.,.817,.529)*window*(1.-.51*mullion)*(1.-.51*top);
    radiance+=light*(.237*albedo+vec3(.036)+.333*rim*rim);
`
