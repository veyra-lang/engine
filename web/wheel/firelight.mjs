// Window inserts, small flame volumes and brass. These stay in the same HDR
// colour space as the main lighting pass. The flame follows a modelled wick.
export const furnace = String.raw`
  float ember=clamp(rawPrimary.y,0.,1.);
  float heat=1.-abs(dot(baseNormal,eyeDirection));
  float wave=.93+.057*sin(7.43*craftTime+worldPoint.z);
  emission=mix(vec3(5.1,2.12,.311),vec3(2.53,.177,.015),min(1.,heat*.84+ember*.47))*wave;
  albedo*=.06;
`
export const corona = String.raw`
  float falloff=max(0.,dot(baseNormal,eyeDirection));
  rgba.a*=pow(falloff,7.)*smoothstep(1.3,3.8,cameraDepth)*(1.-smoothstep(22.,43.,cameraDepth));
  radiance=albedo;
`
export const dial = String.raw`
  vec2 p=rawPrimary*2.-1.;
  float r=length(p);
  float tick=atan(p.y,p.x+.00001)*1.9098593;
  float minute=smoothstep(.87,.982,cos(tick*31.416));
  float rim=1.-smoothstep(.0,.018,abs(r-.917));
  float trace=1.-smoothstep(.0,.026,abs(r-.63-.031*sin(tick*6.283)));
  float dust=foodBand(p*12.);
  float ornament=(1.-smoothstep(.018,.047,abs(fract(tick)-.5)))*smoothstep(.15,.43,r);
  float border=clamp(.24*trace+.426*rim+.32*minute*smoothstep(.84,.9,r)+.323*ornament,0.,.85);
  emission=mix(vec3(2.56,1.228,.352),vec3(1.077,.339,.062),clamp(r*.91+.336*(dust-.5),0.,1.))*(1.-border);
  albedo*=.06;
`
export const starWindow = String.raw`
  vec2 sky=rawPrimary;
  vec2 chart=sky*vec2(23.,31.);
  vec2 cell=floor(chart);
  vec2 dotXY=fract(chart)-.1-.8*vec2(foodHash(cell),foodHash(cell+7.13));
  float star=1.-smoothstep(.019,.076,length(dotXY));
  float air=foodBand(chart*.19+2.42*foodBand(chart*.031));
  float clouds=foodBand(chart*.73+air*2.);
  float moon=1.-smoothstep(.119,.132,length((sky-vec2(.616,.733))*vec2(.88,1.)));
  float shade=1.-smoothstep(.087,.115,length((sky-vec2(.674,.778))*vec2(.88,1.)));
  vec3 cobalt=mix(vec3(.006,.026,.097),vec3(.039,.198,.492),air*.73+clouds*.3);
  emission=cobalt+vec3(1.814,1.319,.561)*moon*(1.-shade)+star*vec3(.914,1.061,1.527);
  albedo*=.023;
`
export const glazeSky = String.raw`
  vec2 p=rawPrimary;
  float field=foodBand(p*vec2(13.,6.71));
  float bank=foodBand(3.21*p+field*.21);
  float shrub=foodBand(52.73*p+bank);
  float canopy=1.-smoothstep(.36,.424,p.y+.156*(field-.5)+.471*(bank-.5)+.122*shrub);
  vec3 sky=mix(vec3(2.07,1.823,1.333),vec3(.298,.747,1.251),p.y);
  vec3 fields=mix(vec3(.059,.194,.054),vec3(.578,.741,.191),shrub*.71+bank*.29);
  emission=mix(sky,fields,canopy);
  albedo*=.017;
`
export function addFirelight(R, materials, shapes, surface, clock) {
  shapes.tongue = R.lathe(
    [
      [0, 0],
      [0.28, 0.012],
      [0.483, 0.155],
      [0.5, 0.293],
      [0.375, 0.471],
      [0.244, 0.621],
      [0.121, 0.741],
      [0.061, 0.879],
      [0, 1],
    ],
    12,
  )
  materials.corona = surface(
    'Local haze',
    { transparent: true, opacity: 0.262, depthWrite: false, blending: 'add', fog: false },
    '',
    corona,
  )
  materials.blaze = surface('Burning wick', { roughness: 1 }, furnace)
  materials.stardust = surface('Midnight glass', { roughness: 0.262 }, starWindow)
  materials.dial = surface('Gilded hours', { roughness: 0.471 }, dial)
  materials.daylight = surface('Breakfast window', { roughness: 0.673 }, glazeSky)
  const flame = materials.blaze.patch
  materials.blaze.patch = shader => {
    flame(shader)
    shader.uniforms.craftTime = clock
    for (const stage of ['fragment', 'vertex'])
      shader[stage] = shader[stage].replace(
        'void main(){',
        'uniform float craftTime;\nvoid main(){',
      )
    shader.vertex = shader.vertex.replace(
      '// local-position',
      `
       float height=position.y;
       float phase=0.;
       #ifdef INSTANCES
       phase=instanceMatrix[3].x*7.9+instanceMatrix[3].z*2.7;
       #endif
       localPosition.x+=height*height*(.123+.171*sin(craftTime*8.15+phase));
       localPosition.y*=.943+.034*cos(craftTime*7.2+phase)+.043*sin(craftTime*11.3+phase);
     `,
    )
    return shader
  }
}
