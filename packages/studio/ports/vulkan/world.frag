#version 450
#include "frame.glsl"
#include "parts.glsl"
#include "texel.glsl"
layout(set=0,binding=3) uniform sampler2D lightMap;
layout(location=0) in vec4 shade;
layout(location=1) in vec2 uv;
layout(location=2) in vec4 shadowAndEye;
layout(location=3) flat in uint id;
layout(location=0) out vec4 pixel;

float shadow(vec3 p) {
    if (any(lessThan(p.xy,vec2(1)))||any(greaterThanEqual(p.xy,vec2(479)))) return 1.0;
    ivec2 origin=ivec2(p.xy);
    float z=depth(p.z+0.154);
    float amount=0.0;
    for (int y=0;y<2;y++) for (int x=0;x<2;x++) {
        if (texelFetch(lightMap,origin+ivec2(x,y),0).x>z) amount+=1.0;
    }
    return 1.0-amount*0.095;
}
void main() {
    Part p=part[id];
    vec4 tex=sourceColor(p.image,uv);
    float a=shade.a*tex.a;
    if (a<p.glow.w || a<=0.0) discard;
    float visibility=p.z.w>0.0?1.0:shadow(shadowAndEye.xyz);
    vec3 lit=floor(clamp(shade.rgb*tex.rgb*visibility+0.5,vec3(0),vec3(255)));
    vec3 rgb=packedMix(lit,f.horizon.rgb,sat((-shadowAndEye.w-9.0)*0.026)*0.8);
    pixel=vec4(rgb*(1.0/255.0),a);
}
