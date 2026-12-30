import * as R from '@veyra-lang/engine/render'

// The colour of the thread is the multiplier. A new rider sees plain chalk,
// then honey, coral and mint. At the top it takes every colour of the moon.
export const threadColors = [
  0xfff4d8, 0xfff4d8, 0xffd75e, 0xffb03c, 0xff7f4f, 0xff5f8f, 0xb77bff, 0x56c8ff, 0x7dffd9,
]
const length = 46

export function threadLight(world, vm) {
  const { s, a, e } = vm
  const count = length * 2
  const positions = new Float32Array(count * 3),
    colors = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    uv = [],
    indices = []
  for (let i = 0; i < length; i++) {
    uv.push(0, i / (length - 1), 1, i / (length - 1))
    if (i < length - 1) {
      const k = i * 2
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geometry = new R.Geometry({ positions, colors, normals, uv, indices })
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
  const points = Array.from({ length }, () => ({ x: 0, y: 0, z: 0, ax: 1, az: 0, tone: 1 }))
  let last = null,
    before = 0

  const limit = 160
  const sp = new Float32Array(limit * 12),
    sc = new Float32Array(limit * 12),
    sn = new Float32Array(limit * 12)
  const suv = [],
    si = []
  for (let i = 0; i < limit; i++) {
    const k = 4 * i
    si.push(k, k + 1, k + 2, k, k + 2, k + 3)
    suv.push(-1, -1, 1, -1, 1, 1, -1, 1)
  }
  const cloud = new R.Geometry({ positions: sp, colors: sc, normals: sn, uv: suv, indices: si })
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
  const moonbow = t => {
    const wave = k => 0.62 + 0.38 * Math.sin(t * 5 + k)
    return [wave(0), wave(2.1), wave(4.2)]
  }
  const palette = threadColors.map(c => {
    paint.set(c)
    return [paint.r, paint.g, paint.b]
  })
  function pick(tone, t) {
    return tone >= 8 ? moonbow(t) : palette[Math.max(0, Math.min(8, tone))]
  }
  function reset() {
    last = null
    fade.value = 0
    e.clearSparks()
    ribbon.visible = dust.visible = false
  }
  // Contact height follows the rim, so the thread also draws the jump.
  function draw(time, reduced) {
    const dt = Math.min(0.05, Math.max(0, time - before))
    before = time
    const rolling = s.phase === 0 && !s.side && s.lap > 4
    const strength = rolling ? Math.min(1, Math.max(0, (s.pace - 1.4) / 4)) : 0
    const aim = strength * (s.flow > 1 ? 0.36 + 0.09 * s.flow : 0.11)
    fade.value += (aim - fade.value) * Math.min(1, dt * 7)
    const h = s.cy - s.wheelRadius + 0.045,
      z = -s.cs
    if (!last || Math.hypot(s.cx - last.x, z - last.z) > 2.4) {
      for (const p of points) Object.assign(p, { x: s.cx, y: h, z, ax: 1, az: 0, tone: s.flow })
      last = { x: s.cx, z }
    }
    const dx = s.cx - last.x,
      dz = z - last.z,
      run = Math.hypot(dx, dz)
    if (run > 0.085) {
      const old = points.pop()
      Object.assign(old, { x: s.cx, y: h, z, ax: -dz / run, az: dx / run, tone: s.flow })
      points.unshift(old)
      last = { x: s.cx, z }
    }
    ribbon.visible = fade.value > 0.01
    if (ribbon.visible) {
      const wide = 0.085 + 0.016 * s.flow
      for (let i = 0; i < length; i++) {
        const p = points[i],
          taper = (1 - i / length) * wide + 0.012,
          rgb = pick(p.tone, time - i * 0.03)
        const x = i ? p.x : s.cx,
          y = i ? p.y : h,
          zz = i ? p.z : z
        for (let j = 0; j < 2; j++) {
          const k = (i * 2 + j) * 3,
            side = j ? taper : -taper
          positions[k] = x + p.ax * side
          positions[k + 1] = y
          positions[k + 2] = zz + p.az * side
          colors[k] = rgb[0]
          colors[k + 1] = rgb[1]
          colors[k + 2] = rgb[2]
        }
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true
    }
    if (!reduced && s.sparksAlive > 0) e.driftSparks(dt)
    dust.visible = s.sparksAlive > 0
    if (!dust.visible) return
    const { spark } = a
    let used = 0
    for (let i = 0; i < spark.x.length && used < limit; i++) {
      const left = 1 - spark.age[i] / Math.max(0.001, spark.life[i])
      if (left <= 0) continue
      const rgb = pick(spark.tone[i], time + i),
        size = spark.size[i] * (0.35 + 0.65 * left) * 2.1,
        power = Math.min(1, left * 2.4)
      for (let j = 0; j < 4; j++) {
        const k = 12 * used + 3 * j
        sp[k] = spark.x[i]
        sp[k + 1] = spark.y[i]
        sp[k + 2] = spark.z[i]
        sc[k] = rgb[0] * power
        sc[k + 1] = rgb[1] * power
        sc[k + 2] = rgb[2] * power
        sn[k] = size
        sn[k + 1] = i + spark.age[i] * 3
      }
      used++
    }
    sn.fill(0, used * 12)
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
