#version 450
#include "frame.glsl"
#include "parts.glsl"
layout(location=0) in vec3 localPosition;
layout(location=1) in vec3 localNormal;
layout(location=2) in vec2 texCoord;
layout(location=3) in vec4 color;
layout(location=4) in uint index;
layout(push_constant) uniform Pass { uint pass; };
layout(location=0) out vec4 shade;
layout(location=1) out vec2 uv;
layout(location=2) out vec4 shadowAndEye;
layout(location=3) flat out uint id;

void main() {
    Part p = part[index];
    if (p.origin.w==0.0 || (pass==1u && p.y.w>0.0) || (pass==2u && p.y.w==0.0)) {
        gl_Position = vec4(2.0,2.0,2.0,1.0);
        return;
    }
    id=index;
    uv=texCoord;
    mat3 basis=mat3(p.x.xyz,p.y.xyz,p.z.xyz);
    vec3 q=p.origin.xyz+basis*localPosition-f.center.xyz;
    vec3 sunView=vec3(dot(f.east.xyz,q)*f.up.w,-dot(f.north.xyz,q)*f.up.w,dot(f.light.xyz,q));
    if (pass==0u) {
        shade=color;
        shadowAndEye=vec4(0);
        gl_Position=vec4(sunView.xy*(1.0/240.0),depth(sunView.z),1.0);
        return;
    }
    vec3 n=basis*localNormal;
    if (p.x.w>0.0) {
        n=mat3(cross(basis[1],basis[2]),cross(basis[2],basis[0]),cross(basis[0],basis[1]))*localNormal;
        n*=inversesqrt(max(1.0e-20,dot(n,n)));
    }
    float intensity=p.z.w>0.0 ? 1.0 : 0.67+0.44*max(0.0,dot(n,f.light.xyz))+0.12*n.y;
    shade=vec4(color.rgb*(255.0*intensity)+144.0*p.glow.rgb,color.a);
    vec2 offset=vec2(dot(f.right.xyz,q),-dot(f.up.xyz,q))*f.right.w;
    float z=dot(f.eye.xyz,q);
    shadowAndEye=vec4(sunView.xy+vec2(240.0),sunView.z,z);
    gl_Position=vec4(2.0*offset/f.windowSize.xy,depth(z),1.0);
}
