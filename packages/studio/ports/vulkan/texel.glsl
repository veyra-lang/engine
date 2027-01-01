layout(set=0,binding=2,std430) readonly buffer Artwork { uint words[]; };
float wrapped(float x,uint mode) {
    if (mode==10497u) return fract(x);
    if (mode==33648u) return 1.0-abs(fract(x*0.5)*2.0-1.0);
    return sat(x);
}
vec4 sourceColor(uvec4 tex,vec2 uv) {
    if (tex.y==0u) return vec4(1);
    vec2 xy=vec2(wrapped(uv.x,tex.w&65535u),wrapped(uv.y,tex.w>>16u));
    uvec2 pixel=min(uvec2(xy*vec2(tex.yz)),tex.yz-uvec2(1));
    return unpackUnorm4x8(words[tex.x+pixel.y*tex.y+pixel.x]);
}
