struct Part {
    vec4 x;       // w = inherited basis
    vec4 y;       // w = translucent
    vec4 z;       // w = unlit
    vec4 origin;  // w = enabled
    vec4 glow;    // w = alpha cutoff
    uvec4 image;  // offset in words, width, height and two wrap modes
};
layout(set=0,binding=1,std430) readonly buffer Parts { Part part[]; };
