import * as R from '@veyra-lang/engine/render'
import { machine } from './runtime.mjs'
import { mouse } from './mouse.mjs'
import { player, survey } from './tape.mjs'

// One more motor runs beside the player. It reads a tape and never learns
// about the live wheel. The rider is the ordinary model in moonlight.
const veil = depth => {
  const paint = new R.Standard({
    transparent: true,
    opacity: 0.5,
    depthWrite: depth,
    roughness: 0.4,
    color: 0x9fd4ff,
    fog: false,
  })
  paint.patch = shader => {
    const end = shader.fragment.lastIndexOf('}')
    shader.fragment =
      shader.fragment.slice(0, end) +
      `
      vec3 toEye=normalize(cameraPosition-worldPoint);
      float rim=pow(1.-abs(dot(toEye,normalize(surfaceNormal))),1.7);
      float band=.86+.14*sin(worldPoint.y*46.);
      fragmentColour=vec4(mix(vec3(.1,.42,1.),vec3(.8,.96,1.),rim)*band*(.8+1.1*rim),veilStrength*(.24+.86*rim));
      }`
    shader.fragment = shader.fragment.replace(
      'void main(){',
      'uniform float veilStrength;\nvoid main(){',
    )
    if (!shader.fragment.includes('uniform vec3 cameraPosition'))
      shader.fragment = shader.fragment.replace(
        'uniform float veilStrength;',
        'uniform vec3 cameraPosition;\nuniform float veilStrength;',
      )
    return shader
  }
  paint.uniforms.veilStrength = { value: 1 }
  return paint
}

export function rivalFor(bytes, world, kit) {
  const vm = machine(bytes)
  let ride = null,
    reel = null,
    model = null,
    road = null,
    clock = 0,
    gone = true
  const paint = veil(false)
  function model3() {
    if (model) return model
    model = mouse(world, kit, vm)
    model.root.name = 'Rival'
    model.root.traverse(node => {
      if (!node.material) return
      node.material = paint
      node.castShadow = node.receiveShadow = false
      node.renderOrder = 6
    })
    return model
  }
  function hide() {
    gone = true
    if (model) model.root.visible = false
  }
  return {
    load(next) {
      ride = null
      road = null
      reel = null
      hide()
      if (!next) return false
      const check = survey(vm, next)
      // The built-in line carries no time. Its own run supplies it.
      if (!check.valid && !(next.result === 0 && check.done)) return false
      ride = { ...next, result: check.result }
      road = check.road
      this.rewind()
      return true
    },
    rewind() {
      clock = 0
      if (!ride) return
      reel = player(vm, ride)
      gone = false
    },
    step() {
      if (!reel) return
      clock++
      if (vm.s.phase !== 2 || vm.s.duration < 420) reel.step()
    },
    // Seconds ahead of the rival at the same point on the road. Negative
    // numbers mean the player got there first.
    gap(cs, ticks) {
      if (!road) return 0
      let lo = 0,
        hi = road.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (road[mid] < cs) lo = mid + 1
        else hi = mid
      }
      return (ticks - lo) / 120
    },
    draw(near, time, pressure) {
      if (!ride || gone) return
      const { root } = model3()
      const apart = Math.hypot(vm.s.cx - near.cx, vm.s.cs - near.cs, vm.s.cy - near.cy)
      root.visible = apart < 46 && vm.s.phase !== 1
      if (!root.visible) return
      // Fade while two riders share the same space.
      paint.uniforms.veilStrength.value = Math.min(1, Math.max(0.1, (apart - 0.35) / 1.5))
      model.draw(time, Math.max(2, pressure), 8)
      root.traverse(node => {
        if (node.material && node.material !== paint) node.material = paint
      })
    },
    hide,
    dispose() {
      model?.dispose()
      paint.dispose()
    },
    get active() {
      return !!ride
    },
    get ride() {
      return ride
    },
    get s() {
      return vm.s
    },
    get clock() {
      return clock
    },
  }
}
