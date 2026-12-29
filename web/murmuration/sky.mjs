// The sky and its distant banks are drawn once at display resolution.
// Reuse that colour target for the water and animate the ripples separately.
export const screen = `
out vec2 at;
void main(){
  at=position.xy*.5+.5;
  gl_Position=vec4(position.xy,.99,1.);
}`

const common = `
in vec2 at;
out vec4 colour;
uniform float aspect;
uniform float light;
float hash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.1099,.0973));
  v+=dot(v,v.zxy+31.71);
  return fract((v.x+v.z)*v.y);
}
float field(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
vec3 season(vec3 early,vec3 amber,vec3 late){
  return mix(mix(early,amber,min(1.,light)),late,max(0.,light-1.));
}
vec2 sun(){return vec2(mix(.625,.69,clamp(aspect-1.,0.,1.)),.491+.046*cos(light*2.7));}
const float line=.213;
`
export const landscape =
  common +
  `
float cloud(vec2 p){
  return .49*field(p)+.27*field(p*2.13-17.4)+.14*field(p*4.29+12.)+
    .07*field(p*9.38)+.03*field(p*19.59);
}
float soften(float d){return smoothstep(-.0009,.0009,d);}
float pine(float x,float y,float peak,float frequency,float size){
  float id=floor(x*frequency);
  float r=hash(vec2(id,3.8));
  float a=abs(fract(x*frequency)-.5);
  float h=(y-peak)/size;
  h+=.24*a+.18*a*step(.5,fract(9.*h+r));
  return 1.-smoothstep(-.03,.03,h-r*.58-.22);
}
void main(){
  vec2 p=at;
  vec2 s=sun();
  float ar=max(.76,aspect);
  float k=p.y;
  vec2 q=vec2((p.x-.5)*ar,p.y);
  vec2 ray=(p-s)*vec2(aspect,1.);
  float d=length(ray);
  vec3 horizon=season(vec3(1.,.817,.664),vec3(1.,.607,.308),vec3(.635,.51,.69));
  vec3 haze=season(vec3(.981,.732,.645),vec3(.962,.459,.278),vec3(.253,.34,.57));
  vec3 upper=season(vec3(.221,.426,.622),vec3(.177,.196,.378),vec3(.041,.085,.198));
  vec3 sky=mix(horizon,haze,smoothstep(.22,.55,k));
  sky=mix(sky,upper,smoothstep(.42,1.1,k));
  sky+=season(vec3(.1,.16,.17),vec3(.14,.201,.081),vec3(.18,.16,.2))*exp(-d*4.3);
  float cirrus=cloud(q*vec2(3.21,17.)+vec2(sin(k*17.)*.35,0.));
  float strands=cloud(q*vec2(7.5,53.)+vec2(12.,9.)+cirrus*.29);
  float edge=smoothstep(.6,.81, .58*cirrus + .42*strands);
  float grey=smoothstep(.56,.81,cirrus*.67+.33*strands);
  vec3 tint=season(vec3(1.,.874,.755),vec3(1.,.624,.401),vec3(.513,.536,.72));
  sky=mix(sky,tint,edge*.71);
  sky=mix(sky,mix(haze,upper,.62),grey*.34*smoothstep(.50,1.,k));
  float fog=p.y+0.026*field(q*19.);
  sky+=.065*smoothstep(.12,.42,.42-abs(fog-.29));
  float radius=light>1.5?.046:.071;
  vec3 disc=season(vec3(1.,.98,.843),vec3(1.,.932,.658),vec3(.938,.961,1.));
  sky+=disc*(.27*exp(-abs(d-radius)*17.)+.13*exp(-d*6.));
  sky=mix(sky,disc,1.-smoothstep(radius-.00065,radius+.00065,d));
  sky=mix(sky,tint, .36*smoothstep(.5,.8,strands)*smoothstep(.64,.76,cirrus)*(1.-smoothstep(.52,.75,p.y)));
  if(light>1.5){
    vec2 g=q*145.;
    vec2 a=floor(g);
    float r=hash(a);
    float m=length(fract(g)-vec2(hash(a+2.),hash(a+11.)));
    sky+=.77*smoothstep(.994,1.,r)*(1.-smoothstep(.016,.14,m))*smoothstep(.38,.82,k);
  }

  // Successive ridges have less atmospheric scatter as they approach.
  vec3 nearest=season(vec3(.084,.177,.201),vec3(.105,.092,.183),vec3(.037,.068,.134));
  for(int i=0;i<5;i++){
    float band=float(i);
    float x=(p.x-.5)*ar;
    float u=x*(3.25+band*.96)+11.62*band+light*25.6;
    float shape=.6*field(vec2(u,16.3))+.29*field(vec2(u*2.71,1.3))+.11*field(vec2(8.81*u,1.));
    float crest=line+.131-.036*band+(.214-.029*band)*(shape-.22);
    crest+=.048*sin(5.1*x+1.6*band+light)*cos(3.*x-.51*band);
    crest-=.1*exp(-abs(x-.08)*5.);
    crest+=.004*(field(vec2(77.*x,band*3.48))-.6)+.0018*hash(floor(vec2(x*772.,band)));
    if(i==4)crest=line+.015+.012*field(vec2(18.*x,43.))+.096*pow(min(1.,abs((p.x-.48)*1.95)),2.);
    float cover=soften(crest-k);
    if(i>1){
      float a=pine(x, k, crest-.002,273.-band*32.,.005+.004*band);
      cover=max(cover,a);
    }
    vec3 hill=mix(horizon,nearest,.27+.182*band);
    hill+=.13*disc*exp(-d*5.)*(1.-.2*band);
    hill+=.045*disc*(1.-smoothstep(.0,.11,k-line));
    sky=mix(sky,hill,cover);
  }

  // Root the foreground trees in the same shoreline used for the soil.
  float bankX=p.x*max(.76,aspect);
  float tip=clamp(1.-bankX/.43,0.,1.);
  float bank=line+tip*(.083+.024*field(vec2(bankX*19.,1.))+.012*field(vec2(bankX*83.,5.)));
  vec3 shore=nearest*.84;
  float ground=soften(bank-k)*smoothstep(.0,.08,tip);
  sky=mix(sky,shore,ground);
  for(int j=0;j<6;j++){
    float n=float(j);
    float cx=(.054+n*.052+.018*hash(vec2(7.,n)));
    float h=.068+.169*hash(vec2(32.,n))*(1.-n*.093);
    float base=line+.067*(1.-cx/.43);
    vec2 v=vec2((bankX-cx)*aspect/max(.76,aspect),k-base)/h;
    float lean=v.x+.045*v.y*(hash(vec2(n,43.))-.5);
    float b=abs(lean);
    float t=clamp(v.y,.0,1.);
    float branch=t*28.+n+1.8*b;
    float tier=fract(branch);
    float size=(1.-t)*(.071+.061*tier+.054*hash(vec2(floor(branch),n)));
    size+=.023*(field(v*105.)-.5)+.011*(field(v*301.)-.5);
    float pineShape=max(.009*(1.-t),size*smoothstep(.11,.18,t));
    if(v.y>.0&&v.y<1.)sky=mix(sky,shore,1.-smoothstep(pineShape-.003,pineShape+.003,b));
  }
  colour=vec4(sky,1.);
}`

export const water =
  common +
  `
uniform sampler2D dawn;
uniform float elapsed;
void main(){
  vec2 p=at;
  vec3 c=texture(dawn,p).rgb;
  vec2 s=sun();
  if(p.y<line) {
    float depth=(line-p.y)/line;
    vec2 lane=vec2(p.x*aspect*24./(1.+depth*2.),p.y*430./(1.+depth));
    float rip=field(lane+vec2(elapsed*.41,elapsed*.72));
    float rough=.55*rip+.45*field(lane*vec2(2.4,1.22)-elapsed*vec2(.36,.91));
    float distortion=(rough-.5)*(.021+.124*depth);
    vec2 sampleAt=vec2(p.x+.31*distortion,max(line+.002,line+(line-p.y)*1.7+distortion));
    c=texture(dawn,sampleAt).rgb*vec3(.87,.86,.95);
    c=mix(c,season(vec3(.041,.188,.243),vec3(.147,.115,.209),vec3(.042,.083,.162)),.17+depth*.55);
    float a=abs(p.x-s.x+distortion*.76)*aspect;
    float sparkle=exp(-a*(29.-depth*15.))*smoothstep(.49,.69,rough);
    c+=season(vec3(.92,.93,.8),vec3(1.,.72,.23),vec3(.75,.85,1.))*sparkle*(.53+.9*depth);
    c+=vec3(.08,.083,.1)*(rip-.5);
    c+=.053*(1.-smoothstep(.0,.002,abs(p.y-line)));
  }
  c*=1.-.19*smoothstep(.3,.74,distance(p,vec2(.51,.52)));
  c+=(hash(floor(gl_FragCoord.xy))-.5)*.021;
  colour=vec4(c,1.);
}`

export const flight = `
in vec4 route;
in vec4 motion;
out vec3 plumage;
uniform float aspect;
uniform float light;
uniform float scale;
uniform float mirror;
void main(){
  float depth=route.z;
  vec2 v=vec2(motion.x*aspect,-motion.y);
  float wave=sin(motion.z);
  float bank=motion.w*.76;
  float wing=abs(position.y);
  float shoulder=sin(motion.z-.55*wing);
  float lift=.44+.87*shoulder;
  float side=sign(position.y);
  float radius=wing;
  float rear=max(.0,wing-.51);
  float sweep=rear*(.26+.2*wave);
  float wide=radius*(.94-.32*wave*wave);
  float up=wing*sin(lift)+rear*.22*cos(motion.z);
  // Roll around the flight direction, then project the actual wingspan.
  float outboard=side*wide*cos(bank)-up*sin(bank);
  float height=position.z+side*wide*sin(bank)+up*cos(bank);
  // A turn through zero horizontal speed should foreshorten the bird,
  // not flip its entire silhouette from one frame to the next.
  float turn=v.x*inversesqrt(dot(v,v)+.0001);
  float pitch=clamp(v.y*inversesqrt(dot(v,v)+.003),-.78,.78);
  vec2 forward=vec2(turn,pitch*.68);
  vec2 sideAxis=vec2(-.46,turn*.42)+vec2(-pitch*.19,.1);
  vec2 upAxis=vec2(-turn*pitch*.33,.91-.12*abs(pitch));
  vec2 q=forward*(position.x-sweep)+sideAxis*outboard+upAxis*height;
  float nearWeight=pow(depth,6.);
  float size=(.0028+.0037*depth+.0108*nearWeight)*route.w*scale;
  vec2 p=vec2(route.x,1.-route.y)+q*vec2(size/aspect,size);
  if(mirror>.5) {
    p.y=.213-(p.y-.213)*.588;
    p.x+=.004*sin(route.x*27.+motion.z*.65);
    if(route.y<.385)p.x=-2.;
  }
  gl_Position=vec4(p*2.-1.,.6-.42*depth,1.);
  float gloss=.025*(.6+.4*wave)*smoothstep(.2,1.,wing);
  vec3 farColour=mix(vec3(.355,.32,.366),vec3(.205,.264,.428),light*.5);
  plumage=mix(farColour,vec3(.036,.038,.071),.36+.64*depth)+gloss;
}`
export const plumage = `
in vec3 plumage;
out vec4 colour;
uniform float mirror;
void main(){
  if(mirror>.5){
    float row=fract(gl_FragCoord.y*.315);
    if(row<.33) discard;
    colour=vec4(plumage,.26);
  }else colour=vec4(plumage,1.);
}`
