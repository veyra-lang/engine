import * as R from '@veyra-lang/engine/render'
import { createMimo } from './mimo.mjs'
import { keepsake } from './keepsake.mjs'
import { bakers } from './skins.mjs'
import { coatPattern } from './millinery.mjs'
import { moonwheel } from './cheese.mjs'
import { loft, pawGeometry } from './loft.mjs'
function limbs(root, vm, kit, paint) {
  const { e, a } = vm
  e.shapeLimbs()
  const limbs = loft(root, vm, paint ?? kit.materials.fur)
  const tail = loft(root, vm, kit.materials.shell, true)
  const rear = pawGeometry(vm, false),
    front = pawGeometry(vm, true)
  const rearProxy = pawGeometry(vm, false, true),
    frontProxy = pawGeometry(vm, true, true)
  const paws = [rear, rear, front, front].map((geometry, i) => {
    const mesh = new R.Mesh(geometry, kit.materials.shell)
    mesh.name = 'Mimo · ' + (i < 2 ? 'foot ' : 'hand ') + (i % 2 ? 'left' : 'right')
    const scale = i < 2 ? 0.728 : 0.685
    mesh.scale.set((i % 2 ? 1 : -1) * scale, scale, scale)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  })
  function draw(pressure, distance) {
    limbs.update()
    tail.update()
    const coarse = pressure > 1 || distance > 5.21
    paws[0].geometry = paws[1].geometry = coarse ? rearProxy : rear
    paws[2].geometry = paws[3].geometry = coarse ? frontProxy : front
    const p = a.limb
    for (let j = 0; j < 2; j++) {
      paws[j].position.set(p.pawX[j], p.pawY[j], p.pawZ[j])
      paws[j].rotation.set(p.ankle[j], 0, 0, 'YXZ')
      paws[2 + j].position.set(p.handX[j], p.handY[j], p.handZ[j])
      paws[2 + j].rotation.set(
        0.09 - 0.173 * vm.s.waveHello,
        j === 0 ? 0.518 * vm.s.waveHello : 0.197,
        p.wrist[j],
        'YXZ',
      )
    }
  }
  function dispose() {
    rear.dispose()
    front.dispose()
    frontProxy.dispose()
    rearProxy.dispose()
    limbs.dispose()
    tail.dispose()
    root.remove(...paws)
  }
  return { draw, dispose }
}
export function mouse(world, kit, vm) {
  const root = new R.Group(),
    wheel = new R.Group(),
    actor = new R.Group()
  root.name = 'Mimo and the Moonwheel'
  actor.name = 'Mimo'
  wheel.name = 'Moonwheel'
  root.add(wheel, actor)
  world.add(root)
  const body = createMimo(R, vm)
  actor.add(body.torso)
  body.torso.add(body.head)
  const legs = limbs(actor, vm, kit, body.fur)
  const cheese = moonwheel(wheel, vm)
  const { s } = vm
  actor.scale.setScalar(s.actorScale)
  let active = 0,
    flavor = 0,
    token = null
  function style(baker, round) {
    if (!Number.isInteger(baker) || !bakers[baker]) throw RangeError('Unknown baker')
    cheese.style(round)
    flavor = round
    const pattern = coatPattern(baker)
    if (s.coatStyle !== pattern) vm.e.dress(pattern)
    if (active !== baker) {
      body.skin?.(baker)
      token?.dispose()
      token = keepsake(actor, baker, vm)
      active = baker
    }
  }
  function draw(t, pressure, distance, options) {
    const still = !!options?.reducedMotion
    const clock = still ? 0.72 : t
    vm.e.poseBaker(active, flavor, clock, still)
    root.position.set(s.cx, s.cy, -s.cs)
    root.rotation.set(0, Math.PI - s.yaw, s.lean, 'YXZ')
    wheel.rotation.x = s.rolling
    const fall = s.phase === 1 ? s.duration / 97 : 0
    actor.position.y = s.pawHeight + Math.sin(fall * Math.PI) * 0.63
    actor.position.x = s.pawShift + fall * 0.85 * (s.lean > 0 ? -1 : 1)
    actor.rotation.z = s.pawTurn + fall * 4.85
    body.torso.position.set(s.pelvisX, s.pelvisY, s.pelvisZ)
    body.torso.rotation.set(s.actedPitch, s.actedTurn, s.actedLean, 'YXZ')
    body.head.position.set(0, 0.354, 0.039)
    body.head.rotation.set(s.actedTilt, s.actedHead, s.actedRoll, 'YXZ')
    body.quality?.(pressure, distance)
    body.update({
      time: clock,
      smile: s.actedSmile,
      effort: s.stomping,
      blink: still ? 0 : s.blink,
      earFlutter: s.actedFlutter,
      earKick: s.actedKick,
    })
    legs.draw(pressure, distance)
    token?.update()
    cheese.update(actor, pressure, distance)
  }
  function dispose() {
    token?.dispose()
    body.dispose()
    legs.dispose()
    cheese.dispose()
    root.removeFromParent()
  }
  return { draw, dispose, root, actor, wheel, style, cheese }
}
