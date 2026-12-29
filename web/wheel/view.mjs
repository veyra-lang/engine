import * as R from '@veyra-lang/engine/render'
import { library, clamp } from './kit.mjs'
import { mouse } from './mouse.mjs'
import { roadway } from './road.mjs'
import { habitat } from './habitat.mjs'
import { filmLens } from './lens.mjs'
import { weather } from './weather.mjs'
import { kitchenSun, weatherSky } from './atmosphere.mjs'
import { scenicLight, scenicSky } from './scenic-light.mjs'

const morning = [[-12, 16, -9], kitchenSun, [-11, 12, -9], [-12, 17, -8]]
const moods = [
  {
    sky: 0x3094d2,
    horizon: 0xe7efec,
    mist: 0xa2c8e3,
    shade: 0xffb283,
    direct: 0xffe6bf,
    h: 0.96,
    power: 5.42,
  },
  {
    sky: 0x87a7be,
    horizon: 0xf1dfcc,
    mist: 0x37536e,
    shade: 0xffa467,
    direct: 0xffdeb1,
    fill: 0x87acda,
    h: 0.702,
    power: 6.28,
  },
  {
    sky: 0x172b6a,
    horizon: 0xf99953,
    mist: 0x132344,
    shade: 0xd67938,
    direct: 0xffc073,
    fill: 0x83a4ff,
    h: 0.772,
    power: 3.95,
  },
  {
    sky: 0x159dc2,
    horizon: 0x9de0ef,
    mist: 0xb5dfef,
    shade: 0xffba8e,
    direct: 0xffe7ca,
    h: 1.22,
    power: 5.44,
  },
]
function sunlit(world) {
  const hemi = new R.Hemisphere(0xd4e7fc, 0xffd1ab, 1.91)
  const sun = new R.Sun(0xffe9cf, 2.7),
    fill = new R.Sun(0xa6c9f8, 0.95)
  const bounce = new R.PointLight(0xffe5c4, 4.76, 5.4, 1.52)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(2048)
  Object.assign(sun.shadow.camera, {
    left: -12,
    right: 12,
    bottom: -12,
    top: 12,
    near: 0.1,
    far: 69,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.00019
  sun.position.set(-12, 17, -4)
  fill.position.set(-0.7, 1, -1.7)
  const mist = new R.Fog(0xffe7c7, 11, 45)
  world.fog = mist
  const u = {
    light: { value: new R.RGB() },
    horizon: { value: new R.RGB() },
    clock: { value: 0 },
    outdoors: { value: 1 },
    worldID: { value: -1 },
    distanceTint: { value: mist.color },
    visit: { value: 0 },
  }
  const sky = new R.Mesh(
    R.sphere(143, 38, 26),
    new R.Program({
      uniforms: u,
      side: 'back',
      depthWrite: false,
      vertexShader: `
    varying vec3 direction;
    void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,
      fragmentShader: `
    uniform vec3 light,horizon;
    uniform float clock,outdoors;
    varying vec3 direction;
    float hash(vec2 p){vec3 n=fract(vec3(p.xyx)*.1031);n+=dot(n,n.yzx+33.33);return fract((n.x+n.y)*n.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
    ${scenicSky}
    ${weatherSky}
    void main(){
       vec3 d=normalize(direction);
       vec3 c=mix(horizon,light,smoothstep(-.093,.218,d.y));
       if(worldID>-.5)c=specialSky(d,c);
       else if(outdoors>.5)c=daylight(d,c);
       gl_FragColor=vec4(c,1.);
       #include <colorspace_fragment>
    }
 `,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = -111
  world.add(sky, hemi, sun, sun.target, fill, bounce)
  let reach = 0
  function mood(theme, level) {
    const c = level <= 4 ? moods[theme] : scenicLight(theme, level)
    reach = c.far ?? 0
    const indoor = theme === 1 || theme === 2
    u.worldID.value = reach ? theme : -1
    u.visit.value = c.phase ?? 0
    u.outdoors.value = indoor ? 0 : 1
    u.light.value.set(indoor ? c.mist : c.sky)
    u.horizon.value.set(indoor ? c.mist : c.horizon)
    sun.color.set(c.direct)
    sun.intensity = c.power
    hemi.groundColor.set(c.shade)
    hemi.intensity = c.h
    mist.color.set(c.mist)
    mist.near = theme === 3 ? 26 : indoor ? 21 : 20
    mist.far = theme === 3 ? 59 : indoor ? 44 : 49
    if (level <= 4) fill.position.set(-0.42, 1.09, 1.54)
    else fill.position.set(-0.7, 1, -1.7)
    fill.color.set(c.fill ?? (theme === 2 ? 0x7d94ff : 0x9dd1fb))
  }
  function update(camera, s, t, q) {
    sky.position.copy(camera.position)
    u.clock.value = t
    if (reach) {
      // A narrow lens first picks up the banks further down the route.
      // Keep that middle distance in focus before the silhouettes fade.
      const narrow = clamp((1.1 - camera.aspect) * 1.53, 0, 1)
      mist.near = (s.theme === 7 ? 12 : 17) + 10 * narrow
      mist.far = reach + 9 * narrow
    }
    // Scale the filter radius in texels to keep the penumbra in world units.
    const resolution = [2048, 1024, 1024, 768, 768, 512][q.pressure]
    sun.shadow.mapSize.setScalar(resolution)
    sun.shadow.radius = 1.79 * (resolution / 2048)
    sun.target.position.set(s.cx, s.cy, -s.cs - 3.74)
    if (s.level <= 4) sun.position.set(...morning[s.theme])
    else
      sun.position.set(s.theme === 1 ? 12 : -14, s.theme === 3 ? 14 : 15, s.theme === 2 ? -7 : 10)
    sun.position.normalize().multiplyScalar(34).add(sun.target.position)
    // Swing the portrait fill around the rider instead of flipping it across
    // the axle twice per revolution. The chase and portrait poles stay fixed.
    const dx = camera.position.x - s.cx,
      dz = camera.position.z + s.cs
    const arc = clamp(0.5 - dz / Math.max(0.001, Math.hypot(dx, dz)), 0, 1)
    const blend = arc * arc * (3 - 2 * arc)
    const across = Math.sin(Math.PI * blend) * Math.sign(dx)
    bounce.position.set(
      s.cx - 0.36 + 2.43 * across,
      s.cy + 1.977,
      -s.cs + 0.1845 + 2.4315 * Math.cos(Math.PI * blend),
    )
    const back = s.theme === 2 ? 3.77 : s.level <= 4 ? 2.67 : 1.75
    bounce.intensity = back + (5.281 - back) * blend
  }
  return {
    mood,
    update,
    shadow: sun.shadow,
    dispose() {
      sun.shadow.dispose()
      sky.geometry.dispose()
      sky.material.dispose()
      world.remove(hemi, sun, sun.target, fill, bounce, sky)
    },
  }
}
function silhouette(world) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 64
  const c = tile.getContext('2d')
  const g = c.createRadialGradient(32, 32, 1, 32, 32, 31)
  g.addColorStop(0, 'rgba(40,18,28,.74)')
  g.addColorStop(0.47, 'rgba(45,28,40,.34)')
  g.addColorStop(1, 'rgba(52,36,37,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
  const map = new R.Bitmap(tile)
  const pad = new R.Mesh(
    R.plane(),
    new R.Flat({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  world.add(pad)
  function update(vm) {
    const { s, e, a } = vm
    const i = s.grounded ? s.support : e.surface(s.cx, s.cs)
    pad.visible = i >= 0 && s.phase !== 1
    if (!pad.visible) return
    const h = e.heightAt(i, s.cx, s.cs),
      drop = Math.max(0, s.cy - h - s.wheelRadius)
    const x = s.grounded ? s.pressureX : s.cx
    const distance = s.grounded ? s.pressureS : s.cs
    const half = Math.max(0.06, e.marginAt(i, x, distance))
    pad.scale.set(Math.min(half * 2, 1.185 + drop * 0.39), 0.938 + drop * 0.52, 1)
    pad.rotation.set(
      -Math.PI * 0.5 + Math.atan(e.grade(i, distance)),
      0,
      Math.atan(a.deck.tilt[i]),
      'ZXY',
    )
    pad.position.set(x, e.heightAt(i, x, distance) + 0.018, -distance)
    pad.material.opacity = clamp(1 - drop * 0.5, 0.16, 1)
  }
  return {
    update,
    dispose() {
      pad.geometry.dispose()
      pad.material.dispose()
      map.dispose()
      pad.removeFromParent()
    },
  }
}
export function moonView(canvas, vm, { mode = 'auto' } = {}) {
  const renderer = new R.Renderer({
    canvas,
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  const quality = new R.DisplayQuality({ gl: renderer.getContext(), mode })
  const lens = filmLens(renderer)
  const world = new R.Scene(),
    camera = new R.Perspective(48, 1, 0.05, 182),
    kit = library({ low: mode === 'fast' })
  const sun = sunlit(world),
    mimo = mouse(world, kit, vm),
    shadow = silhouette(world),
    motes = weather(world, kit, vm)
  let road,
    room,
    builtFor = 0
  function reset() {
    builtFor = vm.s.level
    road?.dispose()
    room?.dispose()
    sun.mood(vm.s.theme, vm.s.level)
    road = roadway(world, kit, vm, mimo.cheese.pools)
    room = habitat(world, kit, vm)
  }
  function draw(time = vm.s.time, custom = null, options) {
    // The map borrows Mimo. Only a ride or shop view needs a full course.
    if (mimo.root.parent !== world) world.add(mimo.root)
    if (builtFor !== vm.s.level) reset()
    if (quality.resize(canvas.clientWidth, canvas.clientHeight, devicePixelRatio))
      renderer.setSize(quality.width, quality.height, false)
    const s = vm.s,
      aspect = canvas.clientWidth / canvas.clientHeight
    camera.aspect = aspect
    camera.fov = s.cameraFov + (aspect < 0.75 ? 11 : 0)
    if (custom) {
      camera.position.set(custom[0], custom[1], -custom[2])
      camera.lookAt(custom[3], custom[4], -custom[5])
      if (custom[6]) camera.fov = custom[6]
    } else {
      camera.position.set(s.cameraX, s.cameraY + (aspect < 0.75 ? 0.57 : 0), -s.cameraS)
      camera.lookAt(s.cameraAimX, s.cameraAimY - (aspect < 0.75 ? 0.21 : 0), -s.cameraAimS)
      camera.rotateZ(s.cameraRoll)
    }
    if (custom?.length === 9) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      camera.setViewOffset(w, h, (0.5 - custom[7]) * w, (0.5 - custom[8]) * h, w, h)
    } else if (camera.view) camera.clearViewOffset()
    else camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sun.update(camera, s, time, quality)
    room.draw(time, camera, quality)
    shadow.update(vm)
    motes.draw(time, quality)
    const distance = Math.hypot(
      s.cx - camera.position.x,
      s.cy + 0.56 - camera.position.y,
      s.cs + camera.position.z,
    )
    mimo.cheese.frame(time, options)
    const portrait = custom && vm.s.lap === 0
    mimo.draw(
      time,
      portrait ? 0 : quality.pressure,
      custom ? Math.min(distance, 4.41) : distance,
      options,
    )
    road.draw(time, options?.reducedMotion)
    lens.shoot(
      world,
      camera,
      quality,
      distance,
      custom || s.phase === 2,
      s.theme,
      sun.shadow,
      s.level,
    )
  }
  function dispose() {
    quality.dispose()
    lens.dispose()
    mimo.dispose()
    motes.dispose()
    shadow.dispose()
    room?.dispose()
    road?.dispose()
    kit.dispose()
    sun.dispose()
    renderer.dispose()
  }
  return { renderer, quality, world, camera, draw, reset, dispose, style: mimo.style, rider: mimo }
}
