layout(set=0,binding=0,std140) uniform VeyraFrame {
    vec4 center;       // w = time
    vec4 right;        // w = pixels per metre
    vec4 up;           // w = sun pixels per metre
    vec4 eye;          // w = reciprocal depth interval
    vec4 east, north, light;
    vec4 windowSize;   // xy dimensions, z wet, w backdrop
    vec4 sky, horizon, sun, surface, accent;
    vec4 banks[18];    // xy centre, zw radii. Count in light.w
} f;
float sat(float x) { return clamp(x,0.0,1.0); }
vec3 packedMix(vec3 a, vec3 b, float t) {
    float k = floor(sat(t)*256.0);
    return floor((a*(256.0-k) + b*k)*(1.0/256.0));
}
float depth(float z) { return sat(0.5+f.eye.w*z); }
