import * as R from '@veyra-lang/engine/render'

// Fold each blade along its midrib. Whole sprays share one mesh. A tree can
// cast hundreds of individual leaf shadows in a single instanced draw.
function spray(seed, kind, low) {
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pine = kind === 'fir',
    grass = kind === 'grass',
    vine = kind === 'vine'
  const positions = [],
    indices = [],
    uv = [],
    colors = []
  const n = pine ? 41 : grass ? 19 : vine ? 32 : 106
  const amount = low ? Math.ceil(n * 0.46) : n
  for (let i = 0; i < amount; i++) {
    const u = (i + 0.5) / amount,
      a = i * 2.399963 + rand() * 0.57
    const px = Math.cos(a),
      pz = Math.sin(a)
    const cap = Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2))
    const branch = pine
      ? 0.41 * (1 - u) ** 0.68
      : grass
        ? 0.313 * Math.sqrt(u)
        : vine
          ? 0.13 * rand()
          : 0.39 * cap * (0.563 + 0.426 * rand())
    const root = pine ? u * 0.878 + 0.066 : grass ? 0.0 : vine ? -u * 0.74 : (u - 0.5) * 0.81
    const x = px * branch + (vine ? 0.13 * Math.sin(u * 11) : 0)
    const z = pz * branch
    const leaf = (low ? 1.38 : 1) * (0.73 + 0.42 * rand())
    const reach =
      leaf *
      (pine
        ? 0.148 + 0.199 * (1 - u)
        : grass
          ? 0.114 + 0.229 * rand()
          : vine
            ? 0.182
            : 0.104 + 0.092 * rand())
    const rise =
      leaf *
      (pine
        ? -0.137 + 0.12 * rand() + u * 0.181
        : grass
          ? 0.188 + 0.442 * rand()
          : vine
            ? -0.181 + 0.17 * rand()
            : 0.117 * rand() - 0.052)
    const half =
      leaf *
      (pine
        ? 0.143 + 0.083 * (1 - u)
        : grass
          ? 0.032 + 0.042 * rand()
          : vine
            ? 0.104
            : 0.057 + 0.051 * rand())
    const twist = (rand() - 0.5) * 1.6
    const hue = 0.27 + 0.43 * rand() + 0.41 * (vine ? 1 - u : u)
    const id = positions.length / 3
    for (const [t, b] of [
      [0, 0],
      [0.347, -0.88],
      [0.347, 0],
      [0.347, 0.88],
      [0.718, -0.81],
      [0.718, 0],
      [0.718, 0.81],
      [1, 0],
    ]) {
      const offset = b * half * Math.cos(twist)
      const curve = Math.sin(t * Math.PI) * (pine ? 0.062 : grass ? 0.094 : 0.042)
      const spread = reach * t
      const curl = half * (Math.sin(twist) * b + 0.28 * Math.abs(b))
      positions.push(
        x + px * spread + pz * offset,
        root + t * rise + curve + curl,
        z + pz * spread - px * offset,
      )
      uv.push(0.5 + 0.5 * b, t)
      const c = hue * (0.547 + 0.58 * t + 0.065 * Math.abs(b))
      colors.push(c * (0.927 + 0.29 * u), c, c * 0.72)
    }
    for (const j of [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 5, 2, 5, 3, 3, 5, 6, 4, 7, 5, 5, 7, 6])
      indices.push(id + j)
  }
  return new R.Geometry({ positions, indices, uv, colors }).computeVertexNormals()
}

// A wicker lip and the twine around a jam jar are built from real crossing
// strands. Silhouette detail remains at grazing angles without alpha cutouts.
function coil(low) {
  const positions = [],
    indices = [],
    uv = [],
    colors = []
  const n = low ? 48 : 96,
    k = low ? 3 : 4
  for (let s = 0; s < 2; s++) {
    const base = positions.length / 3
    for (let i = 0; i < n; i++) {
      const angle = (i * 2 * Math.PI) / n,
        curl = angle * 20 + Math.PI * s
      for (let j = 0; j < k; j++) {
        const turn = (j * 2 * Math.PI) / k
        const r = 0.461 + 0.024 * Math.cos(curl) + 0.018 * Math.cos(turn)
        const y = 0.023 * Math.sin(curl) + 0.018 * Math.sin(turn)
        positions.push(Math.sin(angle) * r, y, Math.cos(angle) * r)
        colors.push(0.95 + 0.18 * Math.cos(curl), 0.792 + 0.147 * Math.sin(angle * 5), 0.67)
        uv.push(i / n, j / k)
        const a = base + i * k,
          b = base + ((i + 1) % n) * k,
          q = (j + 1) % k
        indices.push(a + j, a + q, b + j, b + j, a + q, b + q)
      }
    }
  }
  return new R.Geometry({ positions, indices, uv, colors }).computeVertexNormals()
}

// An irregular bank of cumulus lobes. Compact smooth normals bridge the
// joins, while each crest still catches light and occludes its neighbours.
function billow(low) {
  const positions = [],
    indices = [],
    normals = [],
    uv = [],
    colors = []
  function lobe(x, y, z, size, n, m) {
    const start = positions.length / 3
    for (let j = 0; j <= m; j++) {
      const lat = Math.PI * (j / m - 0.5),
        ch = Math.cos(lat),
        ny = Math.sin(lat)
      for (let i = 0; i < n; i++) {
        const angle = (i * 2 * Math.PI) / n,
          nx = ch * Math.sin(angle),
          nz = ch * Math.cos(angle)
        const fac = size * (1 + 0.063 * Math.sin(angle * 3.1 + lat * 1.3) * ch)
        const X = x + fac * nx,
          Y = y + fac * ny,
          Z = z + fac * nz
        positions.push(X, Y, Z)
        uv.push(i / n, j / m)
        const blend = 0.97 / Math.max(0.147, Math.hypot(X, Y, Z))
        const xx = 0.74 * nx + 0.327 * X * blend,
          yy = 0.74 * ny + 0.327 * Y * blend,
          zz = 0.74 * nz + 0.327 * Z * blend
        const norm = 1 / Math.hypot(xx, yy, zz)
        normals.push(xx * norm, yy * norm, zz * norm)
        const scatter = 0.49 + 0.386 * Y + 0.131 * ny
        colors.push(scatter, scatter, scatter)
        if (j === m) continue
        const a = start + j * n + i,
          b = start + j * n + ((i + 1) % n)
        if (j > 0) indices.push(a, b, a + n)
        if (j + 1 < m) indices.push(b, b + n, a + n)
      }
    }
  }
  lobe(0.0, -0.077, 0.0, 0.354, low ? 8 : 12, low ? 5 : 7)
  const n = low ? 5 : 8
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n,
      s = 0.217 + 0.034 * Math.cos(i * 13.9)
    lobe(
      0.235 * Math.sin(a),
      0.079 * Math.sin(a * 3.27) - 0.017,
      0.206 * Math.cos(a),
      s,
      low ? 6 : 8,
      low ? 4 : 5,
    )
  }
  lobe(0.036, 0.235, 0.012, 0.248, low ? 7 : 9, low ? 4 : 5)
  return new R.Geometry({ positions, indices, normals, uv, colors })
}

export const handwork = low => ({
  billow: billow(low),
  canopy: spray(18319, 'tree', low),
  spray: spray(9477, 'fir', low),
  herb: spray(14637, 'grass', low),
  vine: spray(3471, 'vine', low),
  cord: coil(low),
})

export const timber = String.raw`
  vec3 face=abs(baseNormal);
  vec2 cut=face.y>.56?worldPoint.xz:face.x>.59?worldPoint.yz:worldPoint.yx;
  float m=foodBand(cut*vec2(4.53,.61));
  float warp=foodBand(cut*vec2(17.,1.43));
  float knot=foodBand(cut*vec2(1.37,.74));
  float arc=cut.x*9.3+.67*m+.243*warp+1.663*knot;
  float fiber=foodWave(arc*6.283)+.63*foodWave(arc*17.24+.519*warp);
  float dust=foodBand(cut*vec2(91.,11.1));
  float pores=.24*warp+.34*m+.096*fiber+.173*dust;
  albedo*=.41+.863*pores+.27*knot;
  normalView=combNormal(pores,worldPoint,normalView,.018);
  roughnessValue=.53+.218*warp;
`
export const leafFace = String.raw`
  vec2 st=rawPrimary;
  float blade=abs(st.x-.5);
  float vein=1.-smoothstep(.007,.017+fwidth(blade),blade);
  float cut=foodWave(57.21*(st.y-.417*blade));
  float patina=foodBand(worldPoint.xz*4.137+worldPoint.y);
  albedo*=.791+.307*patina+.195*vein+.067*cut;
  normalView=normalize(normalView+.054*vec3(cut,vein,patina-.5));
`
export const leafLight = String.raw`
  float stream=max(0.,dot(-normalView,sunDirection[0]));
  float edge=pow(1.-abs(clamp(dot(normalView,eyeDirection),-1.,1.)),2.);
  radiance+=albedo*vec3(.887,.751,.169)*(.46*stream+.28*edge);
  radiance+=vec3(.059,.051,.003)*(edge*.72+.13);
`
export const clothFibre = String.raw`
  vec3 face=abs(baseNormal);
  vec2 square=face.y>.624?worldPoint.xz:face.x>.636?worldPoint.zy:worldPoint.xy;
  vec2 mill=square*vec2(183.3,207.8);
  float slub=foodBand(square*37.32);
  float lint=.31*foodWave(mill.x)*foodWave(mill.y)+.691*slub;
  albedo*=.804+.453*lint;
  normalView=combNormal(lint,worldPoint,normalView,.0043);
`
export const crust = String.raw`
  vec2 cut=worldPoint.xy+worldPoint.z*vec2(.337,-.628);
  float air=foodBand(cut*8.351);
  float granules=foodBand(cut*63.1);
  float split=foodBand(cut*23.4);
  float oven=foodBand(cut*2.831+.77*air);
  float score=smoothstep(.33,.56,oven+.13*air);
  float flour=smoothstep(.613,.901,granules);
  float surface=.29*air+.53*oven+.187*split+.061*granules;
  albedo*=vec3(.34,.257,.131)+vec3(.861,.734,.581)*surface+.237*score;
  albedo+=vec3(.251,.204,.172)*flour;
  normalView=combNormal(surface,worldPoint,normalView,.041);
  roughnessValue=.631+.182*air;
`
export const berry = String.raw`
  vec2 fid=rawPrimary*vec2(11.,6.976);
  fid.x+=.45*sin(fid.y*3.1);
  vec2 d=fract(fid)-.5;
  float bump=1.-smoothstep(.17,.57,length(d));
  float pip=smoothstep(.863,.964,foodBand(worldPoint.xy*41.+worldPoint.z*9.43));
  albedo*=.531+.563*bump;
  albedo+=vec3(.283,.091,.038)*pip;
  normalView=combNormal(bump*.183+pip*.076,worldPoint,normalView,.042);
  roughnessValue=.291+.06*bump;
`
export const berryGlow = String.raw`
  float edge=pow(1.-abs(clamp(dot(normalView,eyeDirection),-1.,1.)),2.);
  radiance+=vec3(.417,.023,.014)*(.067+edge*.571);
  radiance+=vec3(.39,.273,.237)*pow(max(0.,dot(reflect(-eyeDirection,normalView),normalize(vec3(-.6,.7,.33)))),18.);
`
export const milk = String.raw`
  float ring=abs(fract(rawPrimary.x*3.)-.5);
  vec2 st=vec2(ring*2.73,(rawPrimary.y-.488)*3.76);
  float petals=length(st)+.096*cos(5.*atan(st.y,st.x+.0001));
  float paint=1.-smoothstep(.261,.296,petals);
  float pollen=1.-smoothstep(.087,.091,length(st));
  albedo=mix(albedo,vec3(.723,.059,.069),paint);
  albedo=mix(albedo,vec3(.97,.673,.163),pollen);
  albedo*=.968+.054*foodBand(worldPoint.xy*14.+worldPoint.z);
`
export const ember = String.raw`
  float side=abs(dot(eyeDirection,baseNormal));
  emission=albedo*(1.231+side*2.93)+vec3(.74,.188,.024)*side;
  albedo*=.067;
`
export const silverLining = String.raw`
  vec3 air=worldPoint*.42;
  vec2 root=air.xy+.32*air.z;
  float fold=foodBand(root+air.z*.23);
  float veil=foodBand(air.zy*2.83+.648*fold+air.x*.47);
  float curl=foodBand(air.xy*5.715+veil*.868+air.z*2.73);
  float wool=foodBand(air.yz*13.7+curl*.822+air.x*.664);
  float cotton=.48*fold+.268*veil+.171*curl+.081*wool;
  vec3 fluff=normalize(normalView+vec3(.513*(veil-.5),.793*(cotton-.5),.516*(curl-.5)));
  float silver=pow(1.-abs(clamp(dot(normalView,eyeDirection),-1.,1.)),2.);
  float face=dot(fluff,normalize(vec3(-.69,.591,.36)));
  float beam=clamp(.238+.38*face+.727*(cotton-.5)+.57*vertexTint.r,0.,1.);
  vec3 glow=mix(vec3(.244,.429,.612),vec3(1.59,1.30,1.083),smoothstep(.091,.98,beam));
  radiance=glow+silver*vec3(.347,.321,.254)+vec3(.319,.224,.16)*smoothstep(.571,.83,cotton);
`

// A dressed plank has six planar cuts, twelve rolled edges and eight
// clipped corners. Sharing the tangent directions keeps highlights round
// without subdividing a flat face into a grid of narrow triangles.
export function joinery() {
  const positions = [],
    indices = [],
    normals = [],
    uv = [],
    points = []
  for (let corner = 0; corner < 8; corner++) {
    for (let axis = 0; axis < 3; axis++) {
      const p = [],
        n = []
      for (let d = 0; d < 3; d++) {
        const sign = corner & (1 << d) ? 1 : -1
        p.push(sign * (axis === d ? 0.5 : 0.454))
        n.push(axis === d ? sign : 0)
      }
      points.push(new R.Vec3(...p))
      positions.push(...p)
      normals.push(...n)
      uv.push(p[(axis + 1) % 3] + 0.5, p[(axis + 2) % 3] + 0.5)
    }
  }
  function face(...ids) {
    const [a, b, c] = ids.map(i => points[i])
    if (b.clone().sub(a).cross(c.clone().sub(a)).dot(a) < 0) ids.reverse()
    for (let j = 2; j < ids.length; j++) indices.push(ids[0], ids[j - 1], ids[j])
  }
  for (let i = 0; i < 8; i++) {
    const v = i * 3
    face(v, v + 1, v + 2)
    for (let axis = 0; axis < 3; axis++) {
      const a = (axis + 1) % 3,
        b = (axis + 2) % 3
      if (!(i & (1 << axis))) {
        const opposite = (i ^ (1 << axis)) * 3
        face(v + a, v + b, opposite + b, opposite + a)
      }
    }
  }
  for (let axis = 0; axis < 3; axis++) {
    const a = 1 << ((axis + 1) % 3),
      b = 1 << ((axis + 2) % 3)
    for (const i of [0, 1 << axis]) face(...[i, i ^ a, i ^ a ^ b, i ^ b].map(k => k * 3 + axis))
  }
  return new R.Geometry({ positions, indices, normals, uv })
}
