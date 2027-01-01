#version 450
#include "frame.glsl"
#include "parts.glsl"
#include "texel.glsl"
layout(location=0) in vec4 shade;
layout(location=1) in vec2 uv;
layout(location=3) flat in uint id;
void main() {
    Part p=part[id];
    float a=shade.a*sourceColor(p.image,uv).a;
    if (a< p.glow.w || a<=0.49) discard;
}
