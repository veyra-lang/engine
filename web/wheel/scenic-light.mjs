// Later visits to the original four locations and all visits to the new ones.
// Each palette separates the light on the rider from the colours in the sky.
// The first four courses retain their original camera, fog and light settings.
const light = [
  [
    0xffbb8b,
    0xffe6c1,
    0x9bcdfd,
    1.31,
    4.1,
    67,
    [0x328dcc, 0xffefcf, 0xb8cedc],
    [0x389bbb, 0xffefbd, 0xa2c8ce],
    [0x696e9c, 0xffd0a6, 0xc98e84],
    [0x508ac9, 0xffecb9, 0x97bbce],
    [0x7aa4c6, 0xffc48a, 0xe9b38e],
  ],
  [
    0xffb594,
    0xffdb9c,
    0x8bc2ef,
    1.21,
    4.04,
    71,
    [0x8ebdcf, 0xffdaae, 0x9ca7aa],
    [0x356674, 0xeea66c, 0x775752],
    [0x325866, 0xf3b480, 0x615263],
    [0x2a545d, 0xdb8554, 0x704748],
    [0x74a7b3, 0xffdb94, 0xa97b64],
  ],
  [
    0xf8a068,
    0xffce88,
    0x969fff,
    1.22,
    3.42,
    69,
    [0x243363, 0xd98972, 0x28365f],
    [0x21143e, 0xbf6345, 0x351e41],
    [0x1b254a, 0xe18054, 0x1c244b],
    [0x251c43, 0xe07a62, 0x341e49],
    [0x604f85, 0xfebf7e, 0x85546a],
  ],
  [
    0xebbcab,
    0xffeacc,
    0xa2d7fb,
    1.36,
    3.84,
    76,
    [0x298fc6, 0xc2e8f4, 0xcce3e9],
    [0x1888b4, 0xfffacf, 0xaccfe8],
    [0x667bc5, 0xffd8bb, 0xbbc5e1],
    [0x277cb4, 0x9adff0, 0xa7cddd],
    [0x529dd3, 0xffcc98, 0xe5b7a3],
  ],
  [
    0xffb48a,
    0xffe6aa,
    0xa2d3ff,
    1.42,
    3.98,
    68,
    [0x39afcd, 0xffefb8, 0x90bfb1],
    [0xf09b87, 0xffedac, 0xd99f7b],
    [0x6086cf, 0xffd5a4, 0x97b5c5],
    [0x38aac0, 0xfff3c7, 0x8bbca6],
    [0x6daecf, 0xffd998, 0xdfb297],
  ],
  [
    0xfb8e74,
    0xffc892,
    0x88b4ee,
    1.22,
    4.14,
    74,
    [0xa25779, 0xffb170, 0xdb8d69],
    [0x5577b9, 0xffda9b, 0xd3988a],
    [0x373778, 0xfb8c80, 0xa6616b],
    [0xbb505b, 0xffd397, 0xd47e61],
    [0x498ab5, 0xffdfa1, 0xe79e79],
  ],
  [
    0xb4e3fa,
    0xffecc8,
    0x99d0ff,
    1.51,
    3.44,
    71,
    [0x348baf, 0xe4faf4, 0xa8ccd9],
    [0x5b77bf, 0xffd6c6, 0xb6c1da],
    [0x3e6089, 0x9fe5f1, 0x96bdd8],
    [0x25a3c5, 0xffebc3, 0xabc7db],
    [0x85bad5, 0xffd2a7, 0xcca7aa],
  ],
  [
    0x5bddf3,
    0xbefff6,
    0x97e8ff,
    1.46,
    3.44,
    56,
    [0x28cfc5, 0x1362a2, 0x086693],
    [0x53eee0, 0x197197, 0x116c81],
    [0x4abde8, 0x343b8a, 0x164a88],
    [0x9ee5d1, 0x0f7994, 0x0b677f],
    [0x94efd0, 0x449fa6, 0x318e99],
  ],
  [
    0xf77963,
    0xffc391,
    0x97adff,
    1.17,
    3.47,
    66,
    [0x292453, 0xe99d9a, 0x914f79],
    [0x303567, 0xef924e, 0x885361],
    [0x22234e, 0xb76892, 0x53335f],
    [0x492c76, 0xff977c, 0x99546d],
    [0x7f6fad, 0xffbd83, 0xbf7a75],
  ],
  [
    0xc183ae,
    0xffdbac,
    0x7d99eb,
    1.29,
    3.11,
    72,
    [0x080f34, 0x342c67, 0x20234d],
    [0x071e42, 0x2d678e, 0x144366],
    [0x170e45, 0x7e396f, 0x2d245e],
    [0x121a4a, 0x755496, 0x383367],
    [0x395195, 0xffad74, 0xd7807c],
  ],
]
export function scenicLight(theme, level) {
  const phase = Math.floor((level - 1) / 10)
  const [shade, direct, fill, h, power, far, ...visits] = light[theme]
  const [sky, horizon, mist] = visits[phase]
  return { sky, horizon, mist, shade, direct, fill, h, power, far, phase }
}

export const scenicSky = `
  uniform float worldID,visit;
  uniform vec3 distanceTint;
  float hill(float y,float height){
    return 1.-smoothstep(height-.002,height+.002,y);
  }
  vec3 specialSky(vec3 d,vec3 c){
    // Leave the physical side walls and ceiling to enclose the interiors.
    if(worldID>.5 && worldID<2.5) return distanceTint;
    float height=smoothstep(-.16,.33,d.y);
    vec3 ray=normalize(vec3(-.25+.137*visit,.186+.017*visit,-1.));
    if(visit>3.5) ray=normalize(vec3(-.26,.083,-1.));
    float focal=clamp(dot(d,ray),0.,1.);
    float terrace=d.x*4.+d.z*5.+visit;
    if(worldID>8.5){
      vec2 dome=d.xy/(1.11+abs(d.z));
      float ribbon=.09*noise(dome*14.+clock*.008)+.031*sin(d.x*14.+clock*.054);
      float band=exp(-196.*pow(abs(d.y-.21+d.x*.183-ribbon),2.));
      c=mix(horizon,light,height)+vec3(.118,.036,.189)*band*(.26+noise(dome*41.));
      vec2 atlas=dome*145.;
      vec2 key=floor(atlas);
      float brush=hash(key);
      vec2 center=vec2(brush,hash(key+32.))*.61+.21;
      float starDistance=length(fract(atlas)-center);
      float twinkle=.74+.25*sin(2.1*clock+513.*brush);
      float star=1.-smoothstep(.017,.096,starDistance);
      c+=vec3(.67,.756,1.)*twinkle*(step(.889,brush)*star);
      c+=vec3(.48,.169,.049)*pow(focal,167.);
      float planet=smoothstep(.9964,.99677,focal);
      vec3 crater=mix(vec3(.91,.354,.17),vec3(1.,.838,.398),noise(d.xy*132.));
      c=mix(c,crater,planet);
    }else if(worldID>7.5){
      float layer=noise(d.xz*4.4+clock*.01+11.*d.y);
      c=mix(horizon,light,height+.06*layer);
      c+=vec3(.187,.088,.019)*pow(focal,62.);
      c=mix(c,vec3(1.,.788,.577),smoothstep(.9957,.99603,focal));
    }else if(worldID>6.5){
      float shaft=noise(vec2(8.7*d.x+2.6*d.y+d.z,.043*clock));
      float stripes=pow(shaft,2.1)*(.46+.54*noise(d.xy*vec2(37.,.93)+clock*.018));
      c=mix(horizon,light,smoothstep(-.36,.71,d.y)) + vec3(.16,.39,.33)*stripes;
      // Surface shimmering at the top and the cobalt shelves beyond the last shelf.
      c+=vec3(.12,.29,.327)*smoothstep(.33,.91,d.y)*noise(d.xz*18.1+.14*clock);
    }else{
      float w=noise(vec2(d.x*4.+.029*clock,d.y*12.+d.z));
      float edge=noise(vec2(9.1*d.x+.039*clock,21.*d.y))*.31+w*.694;
      float cloud=smoothstep(.551,.794,edge)*smoothstep(.027,.237,d.y);
      vec3 tint=worldID>4.5&&worldID<5.5?vec3(1.,.569,.371):vec3(1.,.938,.893);
      c=mix(c,tint,cloud*.74);
      c+=vec3(.53,.288,.106)*pow(focal,31.);
      c+=vec3(.891,.693,.437)*smoothstep(.9963,.9967,focal);
    }
    // A low ridge behind the real mesh silhouettes prevents a flat cut
    // where the fogged floor and the sky meet on a narrow portrait screen.
    float hillA=noise(vec2(terrace*1.72,1.))*.081+noise(vec2(terrace*5.32,2.))*.031;
    float hillB=noise(vec2(terrace*2.88,3.))*.061+.014*noise(vec2(terrace*6.33,4.));
    if(worldID<8.5) {
      c=mix(c,mix(c,distanceTint,.71),hill(d.y,hillA+.018));
      c=mix(c,distanceTint*vec3(.791,.869,.976),hill(d.y,hillB+.009));
    }
    return mix(distanceTint,c,smoothstep(-.007,.064,d.y));
  }
`
