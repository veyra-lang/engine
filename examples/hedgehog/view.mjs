// Draws the rules' state and never changes it. All motion follows
// frame.time, so shot and record repeat every picture.
import {
  Bitmap,
  Flat,
  Fog,
  Group,
  Hemisphere,
  Instances,
  Mat4,
  Perspective,
  PointLight,
  Quat,
  RGB,
  Renderer,
  Scene,
  Sprite,
  SpritePaint,
  Sun,
  Vec3,
  icosahedron,
  octahedron,
} from '@veyra-lang/engine/render'
import { bed, burrow, forest, hedges, lantern, lawn, scatter } from './garden.mjs'
import { beetle, crate, flower, gate, hedgehog, log } from './actors.mjs'

// Night, the last dark hour, dawn.
const hours = [
  {
    at: 0,
    fog: 0x14233f,
    sky: 0x8fb0f0,
    ground: 0x31405e,
    fill: 1.25,
    sun: 0xa9c4ff,
    power: 1.7,
    x: -9,
    y: 16,
    z: 7,
  },
  {
    at: 0.65,
    fog: 0x3b3a63,
    sky: 0xb0a4e6,
    ground: 0x4c4560,
    fill: 1.35,
    sun: 0xd9b4f0,
    power: 1.6,
    x: -2,
    y: 14,
    z: 3,
  },
  {
    at: 1,
    fog: 0xe2a183,
    sky: 0xffdcc4,
    ground: 0x6f6a5c,
    fill: 1.5,
    sun: 0xffc07a,
    power: 3.4,
    x: 13,
    y: 9,
    z: -5,
  },
].map(h => ({
  ...h,
  fog: new RGB(h.fog),
  sky: new RGB(h.sky),
  ground: new RGB(h.ground),
  sun: new RGB(h.sun),
}))

export function createView({ canvas, project, capture }) {
  const renderer = new Renderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  const scene = new Scene()
  const background = (scene.background = new RGB(0))
  const fog = (scene.fog = new Fog(0, 21, 46))
  const camera = new Perspective(38, 1, 0.1, 200)
  const fill = new Hemisphere(0xffffff, 0xffffff, 1)
  const sun = new Sun(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 60 })
  sun.shadow.normalBias = 0.03
  scene.add(fill, sun, sun.target)

  const index = new Map(project.objects.map((o, i) => [o, i]))
  const of = tag => project.objects.filter(o => o.tag === tag)
  scene.add(
    ...lawn(project),
    ...of(1).map(bed),
    ...hedges(of(2)),
    ...of(5).flatMap(burrow),
    ...forest(),
  )
  const halo = glow()
  const lamps = of(9).map(o => {
    const l = lantern(o)
    l.light = new PointLight(0xffb060, 4, 6.5, 2)
    l.light.position.set(o.x, 1.75, o.y)
    l.halo = shine(0xffa860, 1.5, o.x, 1.56, o.y)
    scene.add(l.group, l.light, l.halo)
    return l
  })
  const count = project.parameters.find(p => p.id === 'petalCount').value
  const moon = flower(count)
  const moonlight = new PointLight(0xcf9cff, 14, 11, 1.7)
  moonlight.position.set(0, 2.4, 1.6)
  const aura = shine(0xc58cff, 5.2, 0, 1.45, 0.2)
  scene.add(moon.group, moonlight, aura)

  // Everything with a body. The picture lies between two poses.
  const make = { 3: crate, 4: log, 6: gate }
  const movers = project.objects
    .filter(o => make[o.tag])
    .map(o => ({ node: make[o.tag](o), id: vm => vm.arrays['thing.body'][index.get(o)] }))
  const hog = hedgehog()
  movers.push({ node: hog.ball, id: vm => vm.exports.hog.value })
  const bugs = Array.from({ length: 24 }, (_, i) => ({
    ...beetle(),
    id: vm => (vm.arrays['bug.mode'][i] ? vm.arrays['bug.body'][i] : 0),
  }))
  for (const b of bugs) b.node = b.root
  movers.push(...bugs)
  for (const m of movers) {
    scene.add(m.node)
    m.from = { p: new Vec3(), q: new Quat() }
    m.to = { p: new Vec3(), q: new Quat() }
  }
  scene.add(hog.walker)
  const flies = new Instances(icosahedron(0.035, 0), new Flat({ color: 0xf6ffa8, fog: false }), 46)
  const sparks = new Instances(octahedron(0.07), new Flat({ color: 0xffe28a, fog: false }), 24 * 7)
  flies.frustumCulled = sparks.frustumCulled = false
  scene.add(flies, sparks)

  const read = (vm, side) => {
    const lane = name => vm.arrays['p3Body.' + name]
    for (const m of movers) {
      const id = m.id(vm)
      m.node.visible = id > 0
      m[side].p.set(lane('x')[id], lane('y')[id], lane('z')[id])
      m[side].q.set(lane('qx')[id], lane('qy')[id], lane('qz')[id], lane('qw')[id])
    }
  }
  const m4 = new Mat4(),
    still = new Quat(),
    spot = new Vec3(),
    size = new Vec3()
  return {
    resize(width, height, ratio) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      // A tall phone screen needs a wider view to show both sides.
      camera.fov = width < height ? 62 : 38
      camera.updateProjectionMatrix()
    },
    before: sim => read(sim.vm, 'from'),
    draw({ vm, alpha, time, tick }) {
      const state = name => vm.exports[name].value
      read(vm, 'to')
      for (const { node, from, to } of movers) {
        const jump = tick === 0 || from.p.distanceTo(to.p) > 1
        node.position.copy(jump ? to.p : from.p).lerp(to.p, alpha)
        node.quaternion.copy(jump ? to.q : from.q).slerp(to.q, alpha)
      }
      daylight(state('dawn'), state('eyeX'))
      hero(state)
      swarm(vm, time)
      bloom(state, tick + alpha, time)
      const night = 1 - state('dawn')
      for (const [i, l] of lamps.entries()) {
        const flicker = 1 + Math.sin(time * 9 + i * 4) * 0.04 + Math.sin(time * 23 + i) * 0.03
        l.light.intensity = (1.2 + night * 4.5) * flicker
        l.glass.emissiveIntensity = 0.6 + night * 1.5
        l.halo.material.opacity = (0.12 + night * 0.4) * flicker
      }
      for (let i = 0; i < flies.count; i++) {
        const a = time * (0.25 + scatter(i) * 0.3) + i * 2.4,
          blink = Math.max(0, Math.sin(time * (1 + scatter(i + 3)) + i * 1.7))
        spot.set(
          (scatter(i + 60) - 0.5) * 27 + Math.sin(a) * 1.3,
          0.7 + scatter(i + 80) * 1.7 + Math.sin(a * 1.7) * 0.3,
          (scatter(i + 40) - 0.55) * 21 + Math.cos(a * 0.8) * 1.2,
        )
        flies.setMatrixAt(i, m4.compose(spot, still, size.setScalar(blink * night * 1.25)))
      }
      flies.instanceMatrix.needsUpdate = true
      const tall = camera.aspect < 1
      const x = state('eyeX') * (tall ? 0.85 : 0.25),
        z = state('eyeZ') * (tall ? 0.6 : 0.35)
      camera.position.set(x, tall ? 15 : 13, z + (tall ? 13 : 16))
      camera.lookAt(x, 0, z - 0.6)
      renderer.render(scene, camera)
    },
    dispose: () => renderer.dispose(),
  }

  function daylight(t, eye) {
    const k = hours.findIndex(h => h.at >= t && h.at > 0),
      a = hours[k - 1],
      b = hours[k],
      u = (t - a.at) / (b.at - a.at),
      mix = key => a[key] + (b[key] - a[key]) * u
    background.copy(a.fog).lerp(b.fog, u)
    fog.color.copy(background)
    fill.color.copy(a.sky).lerp(b.sky, u)
    fill.groundColor.copy(a.ground).lerp(b.ground, u)
    fill.intensity = mix('fill')
    sun.color.copy(a.sun).lerp(b.sun, u)
    sun.intensity = mix('power')
    sun.target.position.set(eye * 0.3, 0, 0)
    sun.position.set(eye * 0.3 + mix('x'), mix('y'), mix('z'))
  }
  // Rolled up at speed, on four feet otherwise.
  function hero(state) {
    const curl = state('curl'),
      ball = Math.max(0.001, Math.min(1, (curl - 0.35) * 3.4)),
      walk = Math.max(0.001, Math.min(1, (0.72 - curl) * 3.4))
    hog.ball.scale.setScalar(ball)
    hog.walker.scale.setScalar(walk)
    hog.walker.position.set(hog.ball.position.x, 0, hog.ball.position.z)
    hog.walker.rotation.y = state('face')
    const step = state('stride') * 7
    for (const [i, foot] of hog.feet.entries()) {
      const phase = step + (i === 1 || i === 2 ? Math.PI : 0)
      foot.position.z = (i < 2 ? 0.25 : -0.25) + Math.sin(phase) * 0.1
      foot.position.y = 0.07 + Math.max(0, Math.cos(phase)) * 0.07
    }
  }
  function swarm(vm, time) {
    const lane = name => vm.arrays['bug.' + name]
    for (const [i, b] of bugs.entries()) {
      const mode = lane('mode')[i],
        age = lane('age')[i]
      for (let k = 0; k < 7; k++) {
        const t = age / 34,
          a = (k / 7) * 6.283 + i,
          show = mode === 2 && t < 1 ? 1 - t : 0
        spot.set(
          lane('x')[i] + Math.cos(a) * t * 1.3,
          0.5 + t * 1.1 - t * t * 0.9,
          lane('z')[i] + Math.sin(a) * t * 1.3,
        )
        sparks.setMatrixAt(i * 7 + k, m4.compose(spot, still, size.setScalar(show * 1.2)))
      }
      if (!mode) continue
      b.dye(lane('tint')[i])
      b.move(lane('stride')[i] + (mode === 2 ? time * 2.5 : 0), mode === 2)
      if (mode === 1) {
        b.root.position.y = 0
        b.root.rotation.set(0, lane('face')[i], 0)
        b.body.position.y = 0.02 + Math.abs(Math.sin(lane('stride')[i] * 15)) * 0.025
      } else b.body.position.y = -0.2
      b.root.scale.setScalar(mode === 1 ? Math.min(1, age / 18) : Math.min(1, (100 - age) / 22))
    }
    sparks.instanceMatrix.needsUpdate = true
  }
  function bloom(state, now, time) {
    const left = state('petals'),
      since = now - state('bitten')
    for (const [i, p] of moon.petals.entries()) {
      // The last one drops for a second.
      const falling = i === left && since < 60 ? since / 60 : 0
      p.pivot.visible = i < left || falling > 0
      p.petal.position.y = 0.09 - falling * falling * 1.2
      p.petal.position.z = 0.62 + falling * 0.5
      p.petal.rotation.x = -0.08 + Math.sin(time * 1.4 + i) * 0.05 + falling * 1.5
      p.skin.emissiveIntensity = (0.16 + 0.24 * (1 - state('dawn'))) * (1 - falling * 0.8)
    }
    const share = left / count,
      pain = since < 40 ? 0.35 + 0.65 * Math.abs(Math.cos(since * 0.35)) : 1,
      pulse = 1 + Math.sin(time * 2) * 0.05
    moon.head.rotation.z = Math.sin(time * 0.9) * 0.06 + (since < 30 ? Math.sin(since) * 0.12 : 0)
    moon.core.emissiveIntensity = (0.35 + 0.5 * share) * pain
    moonlight.intensity = (4 + 13 * share) * pain * pulse * (1.15 - state('dawn') * 0.8)
    aura.material.opacity = (0.08 + 0.2 * share) * pain * pulse * (1 - state('dawn') * 0.7)
  }
  function glow() {
    const paint = document.createElement('canvas')
    paint.width = paint.height = 128
    const g = paint.getContext('2d'),
      fade = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [at, a] of [
      [0, 0.9],
      [0.2, 0.42],
      [0.5, 0.12],
      [1, 0],
    ])
      fade.addColorStop(at, `rgba(255,255,255,${a})`)
    g.fillStyle = fade
    g.fillRect(0, 0, 128, 128)
    return new Bitmap(paint)
  }
  function shine(color, scale, x, y, z) {
    const s = new Sprite(
      new SpritePaint({ map: halo, color, blending: 'add', depthWrite: false, fog: false }),
    )
    s.scale.setScalar(scale)
    s.position.set(x, y, z)
    return s
  }
}
