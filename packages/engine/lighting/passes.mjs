// All lighting passes operate in linear light. The composite converts once
// to display RGB. The final pass can reuse both sides without running the scene.
export const vertex = `
  varying vec2 uv0;
  void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }
`
const common = `
  varying vec2 uv0;
  uniform sampler2D vyDepth;
  uniform vec2 texel;
  uniform mat4 inverseProjection;
  vec3 at(vec2 screen,float z){
    vec4 p=inverseProjection*vec4(screen*2.-1.,z*2.-1.,1.);
    return p.xyz/p.w;
  }
  vec3 viewPoint(vec2 screen){
    return at(screen,texture2D(vyDepth,screen).x);
  }
  float noise(vec2 p){
    return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));
  }
`
export const field =
  common +
  `
  uniform highp sampler2DShadow shadowMapTexture;
  uniform mat4 shadowFromView;
  uniform float occlusion, shafts;
  uniform int neighbours,steps;

  vec3 edge(vec3 p,vec2 offset){
    vec3 a=viewPoint(uv0+offset)-p,b=p-viewPoint(uv0-offset);
    return abs(a.z)<abs(b.z)?a:b;
  }
  float nearShade(vec3 p,float jitter){
    vec3 dx=edge(p,vec2(texel.x,0.));
    vec3 dy=edge(p,vec2(0.,texel.y));
    vec3 N=cross(dx,dy);
    N=N/max(length(N),.0000001);
    float radius=.33;
    vec2 spread=vec2(radius*.5)/vec2(inverseProjection[0][0],inverseProjection[1][1])/max(-p.z,.08);
    float amount=0.;
    for(int i=0;i<18;i++){
      if(i>=neighbours)break;
      float n=float(i);
      float a=n*2.39996323+jitter*6.2831853;
      float f=(n+.55)/float(neighbours);
      vec2 uv=uv0+vec2(cos(a),sin(a))*spread*(f*f*.91+.09);
      vec3 delta=viewPoint(uv)-p;
      float d=max(.0004,length(delta));
      float cone=max(0.,dot(N,delta)/d-.075);
      amount+=cone*(1.-smoothstep(.0,radius,d));
    }
    return clamp(amount*4.8/float(neighbours),0.,.9);
  }
  float litAir(vec3 p,float jitter){
    float distance=min(length(p),15.);
    vec3 finish=normalize(p)*distance;
    vec3 start=(shadowFromView*vec4(0.,0.,0.,1.)).xyz;
    vec3 delta=(shadowFromView*vec4(finish,0.)).xyz;
    float sum=0.;
    for(int i=0;i<32;i++){
      if(i>=steps)break;
      float f=(float(i)+jitter)/float(steps);
      vec3 s=start+delta*f;
      if(all(greaterThan(s,vec3(0.))) && all(lessThan(s,vec3(1.)))){
        float lit=texture(shadowMapTexture,s);
        float scatter=exp(-.10*f*distance);
        sum+=lit*scatter;
      }
    }
    return sum*distance/(float(steps)*7.);
  }
  void main(){
    vec3 p=viewPoint(uv0);
    float jitter=noise(gl_FragCoord.xy),ao=0.,rays=0.;
    if(occlusion>0. && -p.z<26.)ao=nearShade(p,jitter);
    if(shafts>0.)rays=litAir(p,jitter);
    gl_FragColor=vec4(ao,rays,min(1.,-p.z/24.),1.);
  }
`
export const bloom = `
  varying vec2 uv0;
  uniform sampler2D photo;
  uniform vec2 texel;
  uniform float threshold;
  vec3 bright(vec2 at){
    vec3 p=texture2D(photo,at).rgb;
    float k=max(p.r,max(p.g,p.b));
    return p*smoothstep(threshold*.55,max(.001,threshold*1.6),k);
  }
  void main(){
    vec3 color=bright(uv0)*.24;
    color+=(bright(uv0+texel*1.42)+bright(uv0-texel*1.42))*.235;
    color+=(bright(uv0+texel*3.23)+bright(uv0-texel*3.23))*.115;
    color+=(bright(uv0+texel*5.31)+bright(uv0-texel*5.31))*.03;
    gl_FragColor=vec4(color,1.);
  }
`
export const movementVertex = `
  uniform mat4 previous;
  #ifdef HISTORY_INSTANCES
    in mat4 instanceMatrix;
    in vec4 oldColumn0,oldColumn1,oldColumn2,oldColumn3;
    uniform float oldCount;
  #endif
  #ifdef HISTORY_VERTICES
    in vec3 oldPosition;
  #endif
  varying vec4 currentClip, oldClip;
  void main(){
    vec4 p=vec4(position,1.);
    vec4 prior=p;
    #ifdef HISTORY_VERTICES
      prior=vec4(oldPosition,1.);
    #endif
    #ifdef HISTORY_INSTANCES
      p=instanceMatrix*p;
      prior=mat4(oldColumn0,oldColumn1,oldColumn2,oldColumn3)*prior;
    #endif
    currentClip=projectionMatrix*modelViewMatrix*p;
    oldClip=previous*prior;
    #ifdef HISTORY_INSTANCES
      if(float(gl_InstanceID)>=oldCount)oldClip=currentClip;
    #endif
    gl_Position=currentClip;
  }
`
export const movementFragment = `
  uniform sampler2D vyDepth;
  uniform float strength;
  varying vec4 currentClip,oldClip;
  void main(){
    vec2 uv=currentClip.xy/currentClip.w*.5+.5;
    float nearest=texture2D(vyDepth,uv).r;
    if(abs(gl_FragCoord.z-nearest)>.000002) discard;
    vec2 flow=oldClip.w>1e-5?uv-(oldClip.xy/oldClip.w*.5+.5):vec2(0.);
    // Encode final displacement in eighths of a pixel. Quantising UV instead
    // would erase several pixels of motion on high resolution displays.
    vec2 px=flow*strength*vec2(textureSize(vyDepth,0));
    px*=min(1.,15.5/max(length(px),.0001));
    gl_FragColor=vec4((128.+8.*px)/255.,0.,1.);
  }
`
// Reduce 16x16 velocity blocks once. This bounds the search to nine
// neighbouring tiles per untracked pixel, even at high resolutions.
export const velocityMax = `
  uniform sampler2D velocity;
  void main(){
    ivec2 origin=ivec2(gl_FragCoord.xy)*16;
    ivec2 size=textureSize(velocity,0);
    float peak=0.;
    vec4 best=vec4(0.);
    for(int y=0;y<16;y++)for(int x=0;x<16;x++){
      ivec2 at=origin+ivec2(x,y);
      if(at.x>=size.x||at.y>=size.y)continue;
      vec4 v=texelFetch(velocity,at,0);
      vec2 move=v.rg-128./255.;
      float q=dot(move,move);
      if(v.a>.5&&q>peak){
        peak=q;
        best=v;
      }
    }
    gl_FragColor=best;
  }
`
export const composite =
  common +
  `
  uniform sampler2D photo,fields,velocity,velocityTiles,bloomImage;
  uniform float hasMotion;
  uniform vec2 fieldStep;
  uniform vec3 haze;
  uniform float exposure,style,focus,focusDistance,grade,vignette,grain,time,blur,occlusion,shafts,bloomAmount;
  uniform int samples;
  uniform mat4 priorView;
  vec2 smoothField(float z){
    vec2 sum=vec2(0.);
    float weight=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 offset=vec2(float(x),float(y));
      vec3 value=texture2D(fields,uv0+offset*fieldStep).rgb;
      float w=(1./(1.+dot(offset,offset)))*exp(-abs(value.z-z)*160.)+.0001;
      sum+=w*value.xy;weight+=w;
    }
    return sum/weight;
  }
  float radiusAt(float z){
    return focus*min(1.,max(0.,abs(z-focusDistance)-.81)/max(z,.001)*2.);
  }
  // A mip may contain part of a nearer, sharp surface. Detect this
  // discontinuity before using the prefiltered footprint at the edge.
  bool nearBoundary(float z,float disk){
    vec2 r=vec2(texel.x/texel.y,1.)*(disk*.031+texel.y*2.);
    for(int i=0;i<8;i++){
      vec2 v=vec2(float(i%3-1),float(i/3-1));
      if(i==4)v=vec2(1.);
      float other=-viewPoint(uv0+v*r).z;
      if(other<z*.99&&radiusAt(other)<disk)return true;
    }
    return false;
  }
  vec2 speedOf(vec2 code){
    return (code*255.-128.)*.125*texel;
  }
  vec2 fastest(){
    ivec2 tile=ivec2(gl_FragCoord.xy)/16;
    ivec2 size=textureSize(velocityTiles,0);
    vec2 best=vec2(0.);
    float peak=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      ivec2 place=clamp(tile+ivec2(x,y),ivec2(0),size-1);
      vec4 v=texelFetch(velocityTiles,place,0);
      vec2 pixels=v.rg-128./255.;
      float score=dot(pixels,pixels);
      if(v.a>.5&&score>peak){
        best=v.rg;
        peak=score;
      }
    }
    return peak>0.?speedOf(best):vec2(0.);
  }
  vec3 lens(vec3 p){
    float z=-p.z;
    vec2 movement=vec2(0.);
    bool borrowed=false;
    float disk=focus>0.?radiusAt(z):0.;
    if(blur>0.){
      vec4 speed=hasMotion>.5?texelFetch(velocity,ivec2(gl_FragCoord.xy),0):vec4(0.);
      vec4 old=priorView*vec4(p,1.);
      vec2 cameraFlow=old.w>1e-5?uv0-(old.xy/old.w*.5+.5):vec2(0.);
      movement=speed.a>.5?speedOf(speed.rg):cameraFlow*blur;
      vec2 flow=movement/texel;
      if(hasMotion>.5&&speed.a<.5&&dot(flow,flow)<1.){
        movement=fastest();
        borrowed=true;
      }
    }
    vec2 flow=movement/texel;
    bool moving=dot(flow,flow)>=1.;
    if(!moving&&disk<.015)return textureLod(photo,uv0,0.).rgb;
    bool edge=disk>.015&&nearBoundary(z,disk);
    float level=edge?0.:clamp(log2(1.+disk*.010/texel.y),0.,3.4);
    vec3 base=textureLod(photo,uv0,level).rgb;
    vec3 result=base;
    float count=1.;
    for(int i=0;i<18;i++){
      if(i>=samples)break;
      float f=(float(i)+.5)/float(samples);
      float theta=float(i)*2.3999632+noise(gl_FragCoord.xy)*.05;
      vec2 offset=vec2(cos(theta),sin(theta))*sqrt(f)*disk*.031*vec2(texel.x/texel.y,1.);
      vec2 point=uv0+offset+f*movement;
      if(edge)point=(floor(point/texel)+.5)*texel;
      float other=-viewPoint(point).z;
      bool closer=other<z-max(.002,.01*z);
      if(borrowed&&moving){
        // A neighbouring object's trail may cover this background pixel.
        // Charge it only when the local velocity actually reaches us.
        vec4 source=texelFetch(velocity,clamp(ivec2(point/texel),ivec2(0),textureSize(velocity,0)-1),0);
        vec2 candidate=speedOf(source.rg)/texel;
        vec2 travel=flow*f;
        float along=dot(candidate,travel)/max(.001,dot(candidate,candidate));
        if(!closer||source.a<.5||along<0.||along>1.05||length(candidate*along-travel)>1.5){
          point=uv0+offset;
          if(edge)point=(floor(point/texel)+.5)*texel;
          other=-viewPoint(point).z;
          closer=other<z-max(.002,.01*z);
        }else{
          result+=min(textureLod(photo,point,0.).rgb,vec3(3.5));
          count+=1.;
          continue;
        }
      }
      // Focused foreground cannot bleed into defocused background.
      if(closer&&radiusAt(other)<=sqrt(f)*disk)continue;
      result+=min(textureLod(photo,point,level).rgb,vec3(3.5));
      count+=1.;
    }
    return result/count;
  }

  vec3 display(vec3 x){
    x=max(vec3(0.),x);
    return mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(vec3(.0031308),x));
  }
  // Rational filmic shoulder, followed by a split-tone finishing curve.
  vec3 tone(vec3 x){
    return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
  }
  void main(){
    vec3 p=viewPoint(uv0);
    vec3 c=lens(p);
    if(occlusion>0. || shafts>0.){
      vec2 field=smoothField(clamp(-p.z/24.,0.,1.));
      c*=1.-field.x*occlusion;
      float light=field.y*shafts;
      c=c*exp(-light*.27)+haze*light*(.225+.28*light);
    }
    if(bloomAmount>0.)c+=texture2D(bloomImage,uv0).rgb*bloomAmount*.56;
    c=tone(c*exposure);
    if(grade>0.){
      float lum=dot(c,vec3(.2126,.7152,.0722));
      vec3 shadow=mix(vec3(.73,.82,1.19),vec3(.64,.99,1.14),style*.5+.5);
      vec3 light=mix(vec3(.98,.96,1.14),vec3(1.11,1.02,.92),style*.5+.5);
      vec3 curve=mix(shadow,light,smoothstep(.03,.76,lum));
      vec3 graded=mix(vec3(lum),c*curve,1.085);
      graded=graded*(1.07-.06*graded)-.006;
      c=mix(c,graded,grade);
    }
    float d=distance(uv0,vec2(.5));
    c*=1.-vignette*.75*smoothstep(.16,.76,d);
    c=display(c);
    c+=(noise(gl_FragCoord.xy+fract(time)*145.)-.5)*grain*.217;
    gl_FragColor=vec4(clamp(c,0.,1.),1.);
  }
`
export const show = `
  varying vec2 uv0;
  uniform sampler2D first,second;
  uniform float divider, gain;
  uniform vec2 texel;
  vec3 image(vec2 offset){
    return uv0.x<divider ? texture2D(first,uv0+offset).rgb : texture2D(second,uv0+offset).rgb;
  }
  void main(){
    if(gain>0.){
      vec3 delta=abs(texture2D(first,uv0).rgb-texture2D(second,uv0).rgb);
      gl_FragColor=vec4(clamp(delta*gain,0.,1.),1.);
      return;
    }
    vec3 center=image(vec2(0.));
    vec3 a=image(vec2(0.,-.56)*texel),b=image(vec2(0.,.56)*texel);
    vec3 c=image(vec2(-.56,0.)*texel),d=image(vec2(.56,0.)*texel);
    vec3 l=vec3(.299,.587,.114);
    float span=abs(dot(a-b,l))+abs(dot(c-d,l));
    vec3 smoothColour=(a+b+c+d)*.25;
    gl_FragColor=vec4(mix(center,smoothColour,.53*smoothstep(.15,.55,span)),1.);
  }
`
