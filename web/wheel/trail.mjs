import * as R from '@veyra-lang/engine/render'

// The colour of the thread is the multiplier. A new rider sees plain chalk,
// then honey, coral and mint. At the top it takes every colour of the moon.
export const threadColors = [
  0xfff4d8, 0xfff4d8, 0xffd75e, 0xffb03c, 0xff7f4f, 0xff5f8f, 0xb77bff, 0x56c8ff, 0x7dffd9,
]

export function threadLight(world, vm) {
  const { s, a, e } = vm
  // drawThread and drawSparks write these columns. The meshes read them.
  const length = a.threadAt.length / 6
  const uv = [],
    indices = []
  for (let i = 0; i < length; i++) {
    uv.push(0, i / (length - 1), 1, i / (length - 1))
    if (i < length - 1) {
      const k = i * 2
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geometry = new R.Geometry({
    positions: a.threadAt,
    colors: a.threadTone,
    normals: new Float32Array(length * 6),
    uv,
    indices,
  })
  const fade = { value: 0 }
  const material = new R.Program({
    transparent: true,
    depthWrite: false,
    side: 'both',
    blending: 'add',
    uniforms: { fade },
    vertexShader: `
    varying vec2 at;varying vec3 tint;
    void main(){at=uv;tint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
    uniform float fade;
    varying vec2 at;varying vec3 tint;
    void main(){
      float across=1.-abs(at.x*2.-1.);
      float core=smoothstep(.0,.9,across);
      float tail=pow(max(0.,1.-at.y),1.55);
      gl_FragColor=vec4(tint*(.5+1.5*pow(core,3.)),core*tail*fade);
      #include <colorspace_fragment>
    }`,
  })
  const ribbon = new R.Mesh(geometry, material)
  ribbon.frustumCulled = false
  ribbon.name = 'Thread'
  ribbon.renderOrder = 4

  const limit = a.sparkAt.length / 12
  const suv = [],
    si = []
  for (let i = 0; i < limit; i++) {
    const k = 4 * i
    si.push(k, k + 1, k + 2, k, k + 2, k + 3)
    suv.push(-1, -1, 1, -1, 1, 1, -1, 1)
  }
  const cloud = new R.Geometry({
    positions: a.sparkAt,
    colors: a.sparkTone,
    normals: a.sparkSize,
    uv: suv,
    indices: si,
  })
  const glow = new R.Program({
    transparent: true,
    depthWrite: false,
    blending: 'add',
    vertexShader: `
    varying vec2 offset;varying vec3 tint;
    void main(){
      vec4 eye=modelViewMatrix*vec4(position,1.);
      float c=cos(normal.y),n=sin(normal.y);
      eye.xy+=mat2(c,n,-n,c)*uv*normal.x;
      offset=uv;tint=color;
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    varying vec2 offset;varying vec3 tint;
    void main(){
      vec2 p=abs(offset);
      float star=pow(max(0.,1.-pow(p.x,.52)-pow(p.y,.52)+.42),1.4)*1.4;
      float halo=exp(-5.*dot(offset,offset))*.42;
      float light=star+halo;
      if(light<.012)discard;
      gl_FragColor=vec4(tint*(.7+star),min(1.,light));
      #include <colorspace_fragment>
    }`,
  })
  const dust = new R.Mesh(cloud, glow)
  dust.frustumCulled = false
  dust.name = 'Sparks'
  dust.renderOrder = 5
  world.add(ribbon, dust)
  for (const g of [geometry, cloud])
    for (const id of ['position', 'normal', 'color']) g.attributes[id].setUsage(R.DynamicDrawUsage)
  const paint = new R.RGB()
  threadColors.forEach((c, i) => {
    paint.set(c)
    a.threadPaint.set([paint.r, paint.g, paint.b], 3 * i)
  })
  function reset() {
    e.cutThread()
    fade.value = 0
    ribbon.visible = dust.visible = false
  }
  let before = 0
  function draw(time, reduced) {
    const dt = Math.min(0.05, Math.max(0, time - before))
    before = time
    e.drawThread(time)
    fade.value = s.threadFade
    ribbon.visible = s.threadFade > 0.01
    if (ribbon.visible)
      geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true
    if (!reduced && s.sparksAlive > 0) e.driftSparks(dt)
    dust.visible = s.sparksAlive > 0
    if (!dust.visible) return
    e.drawSparks(time)
    for (const id of ['position', 'normal', 'color']) cloud.attributes[id].needsUpdate = true
  }
  return {
    draw,
    reset,
    burst(count, tone, power = 1) {
      e.throwSparks(count, s.cx, s.cy - s.wheelRadius + 0.12, -s.cs, s.pace, 1.5 * power, tone)
    },
    dispose() {
      ribbon.removeFromParent()
      dust.removeFromParent()
      for (const item of [geometry, material, cloud, glow]) item.dispose()
    },
  }
}
