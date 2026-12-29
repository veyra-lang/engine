import * as R from '@veyra-lang/engine/render'

const tau = Math.PI * 2

// Decorative surfaces in a unit frame. Layout, palette, timing and chapter
// variations all come from scenery.vey. Vertices are shared by every instance.
function grid(nx, ny, position, closed = false) {
  const positions = [],
    indices = [],
    colors = [],
    uv = []
  const stride = nx + 1
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const row = j * stride + i,
        u = i / nx,
        v = j / ny
      const [x, y, z, tint = 1] = position(u, v)
      positions.push(x, y, z)
      uv.push(u, v)
      colors.push(tint, tint, tint)
      if (i < nx && j < ny)
        indices.push(row, row + 1, row + stride, row + stride, row + 1, row + stride + 1)
    }
  const geo = new R.Geometry({ positions, indices, colors, uv })
  geo.computeVertexNormals()
  if (closed) {
    const normal = geo.attributes.normal.array
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i < 3; i++) {
        const a = j * stride * 3 + i,
          b = a + nx * 3
        normal[a] = normal[b] = 0.5 * (normal[a] + normal[b])
      }
  }
  return geo
}

function star() {
  const outline = Array.from({ length: 10 }, (_, i) => {
    const theta = (i / 10 + 0.25) * tau
    const radius = i % 2 ? 0.241 : 0.5
    return [radius * Math.cos(theta), radius * Math.sin(theta)]
  })
  return R.extrude(outline, { depth: 1 }).translate(0, 0, -0.5)
}

function shapes(quick) {
  return {
    beam: grid(
      12,
      4,
      (u, v) => {
        const w = 0.071 + 0.429 * v
        return [w * Math.sin(u * tau), w * Math.cos(u * tau), v]
      },
      true,
    ),
    manta: grid(22, 9, (u, v) => {
      const x = 2 * u - 1,
        d = Math.abs(x)
      const length = 0.701 * (1 - d * d) + 0.016
      const arch = Math.sin(Math.PI * v)
      const leading = 0.238 * d - 0.243 * d * d - 0.394 * d * d * d
      return [
        0.5 * x,
        -0.091 * d + 0.057 * Math.cos(d * Math.PI) + 0.061 * arch,
        leading + length * (0.5 - v),
        0.863 + 0.117 * arch + 0.09 * d,
      ]
    }),
    wing: grid(7, 5, (u, v) => {
      const h = 2 * v - 1
      return [u - 0.5, 0.442 * h * (1 - u), 0.073 * Math.cos(h * 2.7) + 0.043 * Math.sin(5.1 * u)]
    }),
    puffPetal: grid(8, 7, (u, v) => {
      const r = Math.sin(v * Math.PI) ** 0.37
      const x = u - 0.5
      return [
        x * r * (0.61 + 0.56 * v),
        0.07 - 0.09 * Math.sin(v * Math.PI) + 0.18 * x * x + 0.097 * v * v,
        -v,
        0.73 + 0.36 * v,
      ]
    }),
    bloomBerry: grid(
      quick ? 15 : 30,
      quick ? 12 : 20,
      (u, v) => {
        const a = tau * u,
          t = Math.PI * (v - 0.5)
        const r = Math.pow(Math.max(0.0001, Math.cos(t)), 0.78) * (0.442 + 0.137 * Math.sin(t))
        const w = r * (1 + 0.023 * Math.sin(a * 5 + t) + 0.019 * Math.sin(a * 3))
        return [w * Math.sin(a), 0.5 * Math.sin(t), w * Math.cos(a), 0.64 + 0.453 * v]
      },
      true,
    ),
    sail: grid(7, 9, (u, v) => {
      const full = (0.6 + 0.4 * Math.cos(v * 1.86)) * Math.sin(Math.PI * u)
      return [
        u * (1 - 0.891 * v) - 0.399 - 0.077 * Math.sin(Math.PI * v),
        v - 0.5 + 0.031 * full,
        0.79 * full,
        0.83 + 0.19 * full,
      ]
    }),
    hull: grid(
      quick ? 16 : 28,
      8,
      (u, v) => {
        const a = tau * u,
          r = 0.5 * Math.pow(v, 0.48),
          w = Math.cos(a)
        return [
          r * Math.sin(a),
          v - 0.59 + 0.14 * Math.pow(Math.sin(a), 4),
          r * Math.sign(w) * Math.pow(Math.abs(w), 1.33),
          0.64 + 0.39 * v,
        ]
      },
      true,
    ),
    fold: grid(2, 1, (u, v) => [(u - 0.5) * v, v - 0.5, (1 - Math.abs(2 * u - 1)) * v * 0.39]),
    fin: grid(4, 6, (u, v) => {
      const side = 2 * v - 1
      return [
        u - 0.5 + 0.289 * (1 - u) * (1 - side * side),
        side * 0.5 * (1 - 0.9 * u),
        0.39 * Math.sin(3 * v),
      ]
    }),
    scallop: grid(quick ? 33 : 55, 9, (u, v) => {
      const a = (u - 0.5) * 2.93,
        fluting = Math.cos(11 * tau * u)
      const r = (0.982 + 0.016 * fluting) * v
      return [
        0.5 * Math.sin(a) * r,
        (0.303 + 0.691 * Math.cos(a)) * r,
        0.474 * v * v + 0.081 * fluting * v,
        0.747 + 0.197 * v + 0.115 * fluting,
      ]
    }),
    spire: R.lathe(
      [
        [0, 0],
        [0.5, 0],
        [0.411, 0.118],
        [0.286, 0.219],
        [0.251, 0.554],
        [0.097, 0.774],
        [0.013, 1],
        [0, 1],
      ],
      quick ? 8 : 13,
    ),
    star: star(),
    reed: grid(4, 12, (u, v) => {
      const a = Math.sin(v * 5.389)
      const w = 0.517 * Math.pow(Math.max(0, Math.sin(v * 3.141)), 0.58)
      return [
        w * (u * 2 - 1) + a * 0.413,
        v,
        0.19 * Math.cos(6.7 * v) + Math.abs(u - 0.5) * 0.421,
        0.63 + 0.409 * v,
      ]
    }),
    scRoof: grid(
      24,
      4,
      (u, v) => {
        const a = (u + 0.125) * tau
        const p = Math.sin(a),
          q = Math.cos(a),
          r = (0.5 * (1 - 0.613 * v)) / Math.max(Math.abs(p), Math.abs(q))
        const lifted = Math.pow(Math.sin(a * 2), 8) * (1 - v)
        return [p * r, 0.132 * v + 0.869 * v * v + 0.243 * lifted, q * r, 0.887 + 0.111 * v]
      },
      true,
    ),
    ribbon: grid(13, 8, (u, v) => {
      const x = u - 0.5
      return [x, 0.357 * Math.sin(tau * v) + 0.849 * Math.pow(2 * x, 8), 0.5 * Math.cos(tau * v)]
    }),
    frost: grid(
      quick ? 12 : 21,
      5,
      (u, v) => {
        const a = tau * u,
          tip = Math.cos(7 * a),
          r = 0.5 * (1 - v) * (1 + 0.045 * tip + 0.046 * Math.sin(3 * a))
        return [
          r * Math.sin(a),
          v - 0.5 + 0.066 * tip * (1 - v),
          r * Math.cos(a),
          0.89 + 0.08 * tip + 0.12 * v,
        ]
      },
      true,
    ),
  }
}

// The shader clock belongs to the kit so an editor reset never captures a
// stale instance. Only the active theme's materials are submitted for drawing.
const times = new WeakMap()

export function scenicArt(kit) {
  if (times.has(kit)) return times.get(kit)
  const time = { value: 0 }
  times.set(kit, time)
  Object.assign(kit.models, shapes(kit.low))
  function glaze(name, surface, light = '', options = {}) {
    const material = new R.Standard({
      roughness: 0.57,
      vertexColors: true,
      side: 'both',
      ...options,
    })
    material.name = name
    material.patch = program => {
      program.uniforms.duskTime = time
      program.fragment = program.fragment
        .replace('void main(){', 'uniform float duskTime;\nvoid main(){')
        .replace('// surface', surface)
        .replace('// lighting', light)
      return program
    }
    return material
  }
  const foam = new R.Flat({
    vertexColors: true,
    transparent: true,
    side: 'both',
    depthWrite: false,
    opacity: 0.235,
  })
  foam.patch = source => {
    source.fragment = source.fragment.replace(
      '// surface',
      'rgba.a *= pow(max(0.,1. - 2.*length(rawPrimary-.5)),2.4);',
    )
    return source
  }
  const beam = new R.Flat({
    vertexColors: true,
    transparent: true,
    side: 'both',
    depthWrite: false,
    opacity: 0.088,
  })
  beam.patch = source => {
    source.fragment = source.fragment.replace(
      '// surface',
      'rgba.a *= (1.-smoothstep(.0,.948,rawPrimary.y))*(.54+.46*sin(rawPrimary.x*31.416));',
    )
    return source
  }
  Object.assign(kit.materials, {
    beam,
    foam,
    parchment: glaze(
      'Scored wax paper',
      `
      float v=rawPrimary.y;
      float gilded=max(1.-smoothstep(.007,.018,abs(v-.932)),1.-smoothstep(.003,.009,abs(v-.741)));
      float moon=length((rawPrimary-vec2(.5,.819))*vec2(.73,1.8));
      float bloom=1.-smoothstep(.063,.078,moon);
      albedo*=.61+.47*step(.5,rawPrimary.x);
      albedo=mix(albedo,vec3(.817,.289,.067),step(.974,v));
      albedo=mix(albedo,vec3(.927,.571,.135),max(gilded,bloom));
      albedo*=.837+.119*step(.39,v);
    `,
      `radiance+=.093*albedo;`,
    ),
    raySkin: glaze(
      'Spotted manta',
      `
      vec2 p=rawPrimary-.5;
      float spot=length(fract(rawPrimary*vec2(23.,7.))-.5);
      float stop=step(.16,abs(p.x));
      float line=step(.41,mod(floor(7.*rawPrimary.y),2.));
      float fleck=(1.-smoothstep(.138,.214,spot))*stop*line;
      albedo=mix(albedo,vec3(.423,.858,.829),fleck);
      emission+=vec3(.038,.097,.171)*(.42+fleck);
    `,
      `
      float rim=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),1.91);
      radiance+=vec3(.049,.287,.316)*rim;
    `,
    ),
    starChart: glaze(
      'Constellations in enamel',
      `
      vec2 p=rawPrimary;
      float az=abs(fract(p.x*24.)-.5);
      float alt=abs(fract(p.y*6.)-.5);
      float trim=(1.-smoothstep(.004,.033,min(az,alt)));
      float point=1.-smoothstep(.07,.116,length(vec2(az,alt*1.41)));
      albedo=mix(albedo,vec3(.89,.571,.151),max(.509*trim,point));
      emission+=point*vec3(.579,.312,.093);
    `,
      `
      float fres=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),3.);
      radiance+=vec3(.093,.123,.23)*(.39+.91*fres);
    `,
      { roughness: 0.36, metalness: 0.18 },
    ),
    marketFloor: glaze(
      'Picnic cloth and maple boards',
      `
      vec2 p=worldPoint.xz;
      float cloth=abs(p.x-.441);
      float row=fract(.719*p.x);
      float seam=1.-smoothstep(.007,.021,min(row,1.-row));
      float grain=sin(41.*p.x+sin(11.*p.x+p.y*.63)*2.831+.711*sin(p.y*.937+p.x));
      albedo*=1.-.39*seam+.088*grain;
      if(cloth<5.031){
        vec2 weave=step(.51,fract(p*.621));
        vec3 check=mix(vec3(.563,.048,.045),vec3(.895,.634,.472),.5*(weave.x+weave.y));
        float hem=abs(cloth-4.612);
        albedo=mix(check,vec3(.991,.763,.416),1.-smoothstep(.025,.069,hem));
        albedo*=.76+.05*sin(69.*p.y);
      }
    `,
    ),
    copperFloor: glaze(
      'Inlaid floor',
      `
      vec2 q=worldPoint.xz*.494;
      vec2 p=abs(fract(q)-.5);
      float k=mod(floor(q.x)+floor(q.y),2.);
      float join=1.-smoothstep(.471,.491,max(p.x,p.y));
      float star=1.-smoothstep(.109,.13,p.x+p.y);
      float gold=smoothstep(.807,.851,p.x+p.y);
      albedo*=.63+.358*k;
      albedo=mix(vec3(.318,.252,.198),albedo,join);
      albedo=mix(albedo,vec3(.587,.267,.059),max(gold,.27*star));
    `,
      '',
      { roughness: 0.43 },
    ),
    planetFloor: glaze(
      'Map of the heavens',
      `
      vec2 p=worldPoint.xz;
      vec2 q=p*.579;
      vec2 cell=floor(q);
      vec2 uv=fract(q)-.5;
      float seed=fract(sin(dot(cell,vec2(12.81,31.12)))*1437.113);
      vec2 offset=vec2(seed-.5,fract(seed*11.782)-.5)*.711;
      vec2 star=abs(uv-offset);
      float shine=(1.-smoothstep(.007,.039,length(star)))*smoothstep(.271,.721,seed);
      float dust=sin(.71*p.x+1.414*sin(p.y*.314))*.311+.114*sin(p.y*1.17);
      albedo=vec3(.021,.017,.103)+dust*vec3(.025,.016,.088);
      emission+=vec3(.84,.71,.495)*shine*(.417+.211*sin(duskTime+seed*21.));
    `,
      `
      radiance+=vec3(.017,.017,.048);
    `,
    ),
    paperFloor: glaze(
      'Black lacquer and lantern light',
      `
      vec2 p=worldPoint.xz;
      float u=sin(p.x*3.23-1.715*cos(.79*p.y)+duskTime*.73);
      float v=sin(p.y*6.831+u-.341*duskTime);
      float ripples=.063*sin(12.93*p.y+u*3.471+duskTime*.69);
      normalView=normalize(normalView+vec3(.071*u,0.,.132*v+ripples));
      float light=sin(.89759*p.y+.331*u+.29*v);
      float falloff=smoothstep(3.,10.,abs(p.x)+v*1.12);
      float bar=pow(max(0.,light),3.)*falloff;
      albedo*=.71+.121*u+.091*v+ripples;
      emission+=vec3(.721,.164,.053)*bar;
    `,
      `
      float fres=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),3.);
      radiance=mix(radiance,vec3(.291,.079,.119),fres*.5);
    `,
      { roughness: 0.351 },
    ),
    blown: glaze(
      'Raised glass',
      `
      float rim=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
      rgba.a=.089+.483*rim;
      emission+=rim*vec3(.24,.23,.17);
    `,
      '',
      { transparent: true, depthWrite: false, roughness: 0.246 },
    ),
    fern: glaze(
      'Leaf and vein',
      `
      vec2 p=rawPrimary;
      float rib=abs(p.x-.5);
      float vein=smoothstep(.62,.97,cos(p.y*61.-rib*11.));
      float spine=1.-smoothstep(.009,.027,rib);
      albedo*=.83+.133*vein+.23*spine+.25*p.y;
    `,
      `
      radiance+=vec3(.091,.136,.021)*pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
    `,
    ),
    candyFloss: glaze(
      'Spun sugar',
      `
      vec3 p=worldPoint;
      float n=.5+.5*sin(p.z*31.+4.7*cos(p.y*8.)+p.x*19.);
      albedo*=.939+.091*n;
    `,
      `
      float edge=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
      radiance+=edge*vec3(.214,.142,.137);
    `,
    ),
    nightMetal: glaze(
      'Dark enamel and fine inlay',
      `
      float ring=abs(fract(rawPrimary.y*4.)-.5);
      float gold=1.-smoothstep(.012,.036,ring);
      albedo=mix(albedo,vec3(.739,.308,.071),gold);
    `,
      `
      float rim=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
      radiance+=vec3(.091,.129,.19)*rim;
    `,
      { roughness: 0.351, metalness: 0.21 },
    ),
    berryPips: glaze(
      'Strawberry skin',
      `
      vec2 uv=rawPrimary*vec2(13.,10.);
      uv.x+=.5*mod(floor(uv.y),2.);
      vec2 q=(fract(uv)-.5)*vec2(1.,.89);
      float d=length(q);
      float mask=smoothstep(.03,.23,rawPrimary.y)*(1.-smoothstep(.76,.94,rawPrimary.y));
      albedo*=1.-.52*mask*(1.-smoothstep(.09,.24,d));
      albedo=mix(albedo,vec3(1.,.626,.166),mask*(1.-smoothstep(.085,.136,d)));
      albedo+=vec3(.11,.022,.01)*smoothstep(.15,.83,rawPrimary.y);
    `,
      `
      radiance+=vec3(.22,.038,.019)*pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
    `,
      { roughness: 0.282 },
    ),
    stained: glaze(
      'Blown glass',
      `
      vec2 p=rawPrimary*vec2(6.,4.);
      float edge=min(abs(fract(p.x)-.5),abs(fract(p.y)-.5));
      albedo*=.77+.38*step(.5,fract((floor(p.x+.5)+floor(p.y+.5))*.5));
      rgba.a=.12+.22*pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
      if(edge<.013){albedo*=.33;rgba.a=.41;}
    `,
      ` radiance+=.28*albedo; `,
      { transparent: true, depthWrite: false, roughness: 0.274 },
    ),
    harbor: glaze(
      'Moving water',
      `
      vec2 p=worldPoint.xz;
      float gust=cos(p.y*.869-.628*duskTime)+sin(p.x*1.937+p.y*.663);
      float w=sin(p.x*3.13+p.y*.27+duskTime*.85+.69*gust);
      float v=sin(p.y*4.631+sin(1.09*p.x+duskTime)+.437*gust-.69*duskTime);
      float ripple=sin(14.23*p.y+.519*p.x+2.301*w+1.141*v+duskTime);
      normalView=normalize(normalView+vec3(.081*w,0.,.132*v+.033*ripple));
      albedo*=.823+.164*w+.136*v+.07*ripple;
      float glints=smoothstep(.167,.962,cos(p.y*.984+w*.67+v*.34))*smoothstep(4.,12.,abs(p.x)+v*1.33);
      emission+=vec3(.667,.197,.056)*glints*(.583+.359*ripple);
    `,
      `
      float fres=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),3.);
      vec3 sky=mix(vec3(.386,.265,.391),vec3(.938,.571,.378),smoothstep(.15,.93,albedo.g*3.));
      float ribbon=pow(max(0.,dot(reflect(-eyeDirection,normalView),normalize(vec3(-.26,.29,-.94)))),114.);
      radiance=mix(radiance,sky,.51*fres)+vec3(1.26,.74,.336)*ribbon;
    `,
      { roughness: 0.315 },
    ),
    signal: glaze(
      'Luminous porcelain',
      '',
      `
      radiance+=1.29*albedo+vec3(.118,.054,.009);
    `,
    ),
    candy: glaze(
      'Peppermint stripe',
      `
      float band=fract(5.*rawPrimary.y+.081*rawPrimary.x);
      albedo=mix(albedo,vec3(1.,.873,.746),smoothstep(.439,.476,band)*(1.-smoothstep(.955,.983,band)));
    `,
      '',
      { roughness: 0.412 },
    ),
    sugarWheel: glaze(
      'Pulled sugar',
      `
      vec3 n=normalView;
      float s=sin(9.*atan(n.y,n.x)+7.*sqrt(max(.001,1.-n.z*n.z)));
      albedo=mix(albedo,vec3(.999,.911,.771),smoothstep(-.095,.095,s));
    `,
      '',
      { roughness: 0.278 },
    ),
    reef: glaze(
      'Water reflections',
      `
      vec2 q=worldPoint.xz*.78+worldPoint.y*vec2(.342,.317);
      float v=sin(q.x*4.+.91*duskTime+sin(2.71*q.y));
      float w=sin(q.y*4.3-.57*duskTime+.94*sin(3.12*q.x));
      float web=1.-smoothstep(.0,.31,abs(v+.76*w));
      albedo*=vec3(.878,.979,1.)*(.92+.113*v+.158*web);
      emission+=vec3(.024,.121,.133)*web;
    `,
      `
      radiance+=vec3(.013,.079,.123)*pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
    `,
    ),
    aurora: glaze(
      'Mother of pearl',
      '',
      `
      float edge=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),1.51);
      vec3 reflected=reflect(-eyeDirection,normalView);
      vec3 shell=.5+.5*cos(vec3(1.53,4.7,2.)+reflected.y*5.39+reflected.x*2.39);
      radiance+=.214*albedo+shell*(.069+.28*edge)+edge*vec3(.18,.214,.24);
    `,
      { roughness: 0.251 },
    ),
    festival: glaze(
      'Rice paper',
      `
      vec2 q=rawPrimary*vec2(9.,6.);
      float frame=step(.437,max(abs(fract(q.x)-.5),abs(fract(q.y)-.5)));
      albedo*=1.-.641*frame;
      emission+=albedo*.986;
    `,
    ),
    skylight: glaze(
      'Planet bands',
      `
      float marble=sin(rawPrimary.y*81.+sin(13.*rawPrimary.x)*.5)*.167;
      marble+=.421*sin(rawPrimary.y*31.+.271*sin(21.*rawPrimary.x));
      albedo*=.93+marble;
    `,
      `
      float rim=pow(max(0.,1.-abs(dot(normalView,eyeDirection))),2.);
      radiance+=.173*albedo+rim*vec3(.249,.149,.491);
    `,
    ),
    lantern: glaze(
      'Pleated silk',
      `
      float seam=sin(rawPrimary.y*71.);
      albedo*=.826+.159*seam;
    `,
      `
      radiance+=albedo*(.937+.88*abs(dot(normalView,eyeDirection)))+vec3(.147,.039,.004);
    `,
    ),
    clockwork: glaze(
      'Celestial enamel',
      '',
      `
      vec3 r=reflect(-eyeDirection,normalView);
      float stripe=pow(abs(sin(r.y*6.+r.x*1.127)),13.);
      radiance+=albedo*(.13+.293*stripe)+(.13+.29*stripe)*vec3(.13,.21,.342);
    `,
      { roughness: 0.27, metalness: 0.22 },
    ),
    scIce: glaze(
      'Snowdrift',
      `
      albedo*=mix(vec3(.561,.749,1.),vec3(1.,.979,.961),smoothstep(-.3,.81,normalView.y));
    `,
      `
      radiance+=.109*albedo;
    `,
    ),
  })
  return time
}
