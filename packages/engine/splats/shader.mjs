// A 3D Gaussian projects to a 2D conic through the local derivative of
// clip.xy/clip.w. Keep the depth at the centre of each translucent quad.
export const vertex = `
in vec3 center3;
in vec3 upper;
in vec3 lower;
in vec4 tint;
uniform vec2 viewport;
out vec2 delta;
out vec4 shade;
void main(){
    vec4 view=modelViewMatrix*vec4(center3,1.);
    vec4 clip=projectionMatrix*view;
    if (clip.w<1.e-6 || abs(clip.z)>clip.w) {
      gl_Position=vec4(2.,2.,2.,1.);
      delta=vec2(0.);
      shade=vec4(0.);
      return;
    }
    mat4 t=transpose(projectionMatrix);
    vec3 dx=(t[0].xyz-clip.x/clip.w*t[3].xyz)*(.5*viewport.x/clip.w);
    vec3 dy=(t[1].xyz-clip.y/clip.w*t[3].xyz)*(.5*viewport.y/clip.w);
    dx=dx*mat3(modelViewMatrix);
    dy=dy*mat3(modelViewMatrix);
    mat3 covariance=mat3(upper,vec3(upper.y,lower.xy),vec3(upper.z,lower.yz));
    vec3 u=covariance*dx;
    vec3 v=covariance*dy;
    float a=max(0.,dot(dx,u));
    float b=dot(dx,v);
    float d=max(0.,dot(dy,v));
    float mid=.5*(a+d);
    float span=length(vec2(.5*(a-d),b));
    float major=mid+span, minor=max(0.,mid-span);
    vec2 axis=span<1.e-7?vec2(1.,0.):normalize(a>=d?vec2(major-d,b):vec2(b,major-a));
    vec2 other=vec2(-axis.y,axis.x);
    vec2 sigma=sqrt(min(vec2(major,minor)+.25,vec2(1.e9)));
    delta=position.xy*3.;
    vec2 offset=axis*(delta.x*sigma.x)+other*(delta.y*sigma.y);
    gl_Position=clip+vec4(2.*clip.w*offset/viewport,0.,0.);
    shade=tint;
    shade.a*=sqrt((major/(major+.25))*(minor/(minor+.25)));
}`
export const fragment = `
in vec2 delta;
in vec4 shade;
void main(){
  float r2=dot(delta,delta);
  float alpha=shade.a*exp(-.5*r2);
  if(r2>9. || alpha<.001)discard;
  gl_FragColor=vec4(shade.rgb,alpha);
  #include <colorspace_fragment>
}`
