import * as R from '@veyra-lang/engine/render'
import { library, clamp } from './kit.mjs'
import { mouse } from './mouse.mjs'
import { roadway } from './road.mjs'
import { habitat } from './habitat.mjs'
import { filmLens } from './lens.mjs'
import { weather } from './weather.mjs'
import { scenicLight, scenicSky } from './scenic-light.mjs'

const moods = [
  {
    sky: 0x328dcc,
    horizon: 0xffefcf,
    mist: 0xb8cedc,
    shade: 0xffb78e,
    direct: 0xffe7ba,
    h: 1.03,
    power: 4.29,
  },
  {
    sky: 0x90bdcf,
    horizon: 0xffdaae,
    mist: 0x9ca7aa,
    shade: 0xef9f83,
    direct: 0xffdfae,
    h: 0.84,
    power: 4.23,
  },
  {
    sky: 0x243363,
    horizon: 0xd98972,
    mist: 0x28365f,
    shade: 0xde8f78,
    direct: 0xffc483,
    h: 0.75,
    power: 2.93,
  },
  {
    sky: 0x298fc6,
    horizon: 0xc2e8f4,
    mist: 0xcce3e9,
    shade: 0xedd1bf,
    direct: 0xffe6be,
    h: 1.46,
    power: 3.72,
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
  sun.shadow.radius = 1.79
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
    void main(){
       vec3 d=normalize(direction);
       vec3 c=mix(horizon,light,smoothstep(-.093,.218,d.y));
       vec2 p=d.xz/max(.015,d.y)*1.37+clock*.013;
       if(worldID>-.5)c=specialSky(d,c);
       else if(outdoors>.5){
         float clouds=.69*noise(p)+.31*noise(p*2.7);
         c=mix(c,vec3(1.,.959,.848),smoothstep(.565,.744,clouds)*.77*smoothstep(.02,.24,d.y));
         float sun=clamp(dot(normalize(vec3(-.33,.215,-1.)),d),0.,1.);
         c+=vec3(.959,.684,.351)*(.24*pow(sun,38.)+.81*smoothstep(.9976,.998,sun));
       }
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
    mist.near = theme === 3 ? 17 : 13
    mist.far = theme === 3 ? 59 : indoor ? 42 : 49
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
    sun.shadow.mapSize.setScalar(q.shadows === 'full' ? 2048 : 1024)
    sun.target.position.set(s.cx, s.cy, -s.cs - 3.74)
    sun.position
      .set(s.theme === 1 ? 12 : -14, s.theme === 3 ? 14 : 15, s.theme === 2 ? -7 : 10)
      .normalize()
      .multiplyScalar(34)
      .add(sun.target.position)
    const looking = camera.position.z < -s.cs
    bounce.position.set(s.cx - 0.36, s.cy + 1.977, -s.cs + (looking ? -2.247 : 2.616))
    bounce.intensity = looking ? 5.281 : s.theme === 2 ? 3.77 : 1.75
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
  const quality = new R.DisplayQuality({ gl: renderer.getContext(), mode })
  const lens = filmLens(renderer)
  const world = new R.Scene(),
    camera = new R.Perspective(48, 1, 0.05, 182),
    kit = library({ low: mode === 'fast' })
  const sun = sunlit(world),
    mimo = mouse(world, kit, vm),
    shadow = silhouette(world),
    motes = weather(world, kit, vm)
  let road, room
  function reset() {
    road?.dispose()
    room?.dispose()
    sun.mood(vm.s.theme, vm.s.level)
    road = roadway(world, kit, vm, mimo.cheese.pools)
    room = habitat(world, kit, vm)
  }
  function draw(time = vm.s.time, custom = null, options) {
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
    renderer.shadowMap.enabled = quality.shadows !== 'off'
    room.draw(time, camera, quality)
    shadow.update(vm)
    motes.draw(time, quality)
    const distance = Math.hypot(
      s.cx - camera.position.x,
      s.cy + 0.56 - camera.position.y,
      s.cs + camera.position.z,
    )
    mimo.cheese.frame(time, options)
    mimo.draw(time, quality.pressure, custom ? Math.min(distance, 4.41) : distance)
    road.draw(time)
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
  reset()
  return { renderer, quality, world, camera, draw, reset, dispose, style: mimo.style }
}
