#version 450
#include "frame.glsl"
layout(location=0) out vec4 pixel;
uint randomBits(uint n) {
    n^=n>>16u;
    n*=0x7feb352du;
    n^=n>>15u;
    n*=0x846ca68bu;
    return n^(n>>16u);
}
void main(){
    vec2 xy=floor(gl_FragCoord.xy);
    vec2 uv=xy/f.windowSize.xy;
    float t=f.center.w;
    if (f.windowSize.z==0.0) {
        vec3 row=packedMix(f.sky.rgb,f.horizon.rgb,uv.y*1.6);
        vec2 delta=uv-vec2(0.76,0.21);
        float glow=sat(1.0-5.0*dot(delta,delta));
        vec3 rgb=packedMix(row,f.sun.rgb,glow*glow*0.23);
        if (f.windowSize.w==0.0 && uv.y>0.78)
            rgb=packedMix(f.surface.rgb,f.accent.rgb,(1.0-uv.y)*1.6);
        gl_FragDepth=0.0;
        pixel=vec4(rgb*(1.0/255.0),1);
        return;
    }
    vec3 row=f.center.xyz+f.up.xyz*((f.windowSize.y*0.5-xy.y)/f.right.w);
    float z=(-1.98-row.y)/f.eye.y;
    vec2 world=row.xz+z*f.eye.xz+f.right.xz*((xy.x-0.5*f.windowSize.x)/f.right.w);
    float best=100.0;
    for (int i=0;i<int(f.light.w);i++) {
        vec4 b=f.banks[i];
        vec2 delta=max(vec2(0),abs(world-b.xy)-b.zw);
        best=min(best,dot(delta,delta));
    }
    float shore=sqrt(best);
    float strength=0.13+0.27*sat(1.0-shore*0.7)+0.21*(1.0-uv.y);
    float wave=abs(shore-0.16-0.048*sin(world.x*5.0+world.y*9.0+t*2.6));
    float foam=sat(1.0-wave*14.0);
    vec2 cell=vec2(world.x*1.5+0.14*t,world.y*4.0+0.1*sin(world.x*2.0+t));
    vec2 delta=fract(cell)-0.5;
    ivec2 grid=ivec2(floor(cell-trunc(cell/65536.0)*65536.0));
    uint seed=randomBits(uint(grid.x)+131u*uint(grid.y));
    if ((seed&7u)==0u && delta.x*delta.x+16.0*delta.y*delta.y<0.14)
        strength+=0.24+0.16*sin(t*2.0+float(seed&255u));
    vec3 rgb=packedMix(f.surface.rgb,f.accent.rgb,strength);
    rgb=packedMix(rgb,vec3(236,255,245),0.76*foam);
    rgb=packedMix(rgb,f.horizon.rgb,sat((-z-6.0)*0.035)*0.8);
    gl_FragDepth=depth(z);
    pixel=vec4(rgb*(1.0/255.0),1);
}
