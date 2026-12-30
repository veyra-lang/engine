# Stack crates and swing a gate

`@veyra-lang/engine/physics3` moves rigid bodies in three dimensions. Spheres, capsules, boxes and planes collide, slide, roll and come to rest. Joints connect them. The solver is a Veyra program, so the same calls give the same bits in every browser and in Node.

Units are metres, kilograms, seconds and radians. Y points up.

## Knock over a stack

`createWorld3` is ready to use and needs no compiler. Save this as `stack.mjs` in a game folder and run it with `node stack.mjs`.

```js
import { createWorld3 } from '@veyra-lang/engine/physics3'

const world = createWorld3()
world.plane({})
const crates = [0, 1, 2].map(i => world.box({ position: [0, 0.5 + i, 0], mass: 4 }))
const ball = world.sphere({ position: [-6, 1.5, 0], radius: 0.4, mass: 12 })

world.step(60)
console.log('top crate at', world.position(crates[2])[1].toFixed(2), 'm')

world.setVelocity(ball, [14, 3, 0])
while (!world.touching(ball, crates[1])) world.step()
console.log('hit after', world.stats.tick - 60, 'steps')

world.step(300)
console.log('top crate at', world.position(crates[2])[1].toFixed(2), 'm')
console.log('awake:', world.stats.awake, 'state:', world.hash)
```

It prints this on every machine.

```text
top crate at 2.50 m
hit after 22 steps
top crate at 0.50 m
awake: 1 state: 2f76e3ec
```

A step is always 1/60 of a second, whatever the display does. `configure({ hz: 120, substeps: 4, gravity: [0, -9.81, 0] })` changes that. More substeps make tall stacks and long chains stiffer.

## Choose a body

| Call | Shape |
| --- | --- |
| `sphere({ radius })` | A ball |
| `capsule({ radius, height })` | A rod with round ends along its local Y axis. The height includes both ends |
| `box({ size: [w, h, d] })` | A box with its full width, height and depth |
| `plane({ position, normal })` | Solid ground without an edge |

Every call takes `position`, `rotation` as a quaternion, `friction` and `restitution`. All bodies except planes also take `mass`, `velocity`, `spin`, `linearDamping`, `angularDamping` and `gravityScale`.

- `mass: 0` makes a static body. It never moves.
- `kinematic: true` makes a lift or a door that you move with `drive(id, position)`. It pushes and carries others.
- `sensor: true` reports touches and pushes nothing.
- `upright: true` keeps a character from tipping over.
- `layer` and `accepts` are bit masks. Two bodies meet if each accepts the layer of the other.

`force` and `torque` act for one step. `kick(id, impulse, point)` changes the speed at once. `events()` lists the touches that began in the last step, with the place and the speed of the hit.

A body that has rested for half a second falls asleep and costs almost nothing. A hit wakes everything that it leans on. If you write to `world.lanes` yourself, call `wake(id)`.

## Hang a gate

Joints take world positions at the moment you create them. Body 0 is the world.

```js
import { createWorld3 } from '@veyra-lang/engine/physics3'

const world = createWorld3()
const gate = world.box({ position: [1, 1, 0], size: [2, 2, 0.1], mass: 20 })
const hinge = world.hinge(0, gate, {
  anchor: [0, 1, 0],
  axis: [0, 1, 0],
  limits: [-1.6, 1.6],
  motor: { speed: 1, torque: 60 },
})
world.step(120)
console.log('open by', world.joint(hinge).angle.toFixed(2), 'rad')

const lamp = world.sphere({ position: [5, 2, 0], radius: 0.2 })
world.distance(0, lamp, { start: [5, 4, 0], max: 2.5 })
world.step(180)
console.log('lamp hangs at', world.position(lamp)[1].toFixed(2), 'm')
```

```text
open by 1.60 rad
lamp hangs at 1.50 m
```

| Joint | Use |
| --- | --- |
| `ball(a, b, { anchor })` | Chains, ragdolls, pendulums |
| `hinge(a, b, { anchor, axis, limits, motor })` | Doors, wheels, levers. A motor with speed 0 is a brake |
| `distance(a, b, { length })` | A rod |
| `distance(a, b, { max })` | A rope |
| `distance(a, b, { length, hertz, damping })` | A spring |

Add `strength` in newtons to let a joint break. Joined bodies do not collide with each other.

## Find what is in the way

`ray(origin, direction, { reach, layers, skip })` returns the first body with `point`, `normal` and `distance`, or `null`. It ignores sensors, and the shape that it starts in.

## Use it from Veyra rules

Name the library in `game.json`. Its functions start with `p3`. The 3D template of `veyra-engine new` is built this way.

```json
"libraries": { "physics3": { "bodies": 160 } }
```

```veyra
state ball = 0

fn start() {
    p3Reset()
    p3Plane(0.0, 0.0, 0.0, 0.0, 1.0, 0.0)
    ball = p3Sphere(0.0, 4.0, 0.0, 0.5, 2.0)
}
fn advance(command: int) {
    if playHeld(command, ACT_right) { p3Force(ball, 20.0, 0.0, 0.0) }
    p3Step()
}
```

A body is an index into `p3Body`. Rules and views read the lanes directly, such as `p3Body[ball].x` or `vm.arrays['p3Body.x']`. Boxes take half sizes here: `p3Box(x, y, z, hx, hy, hz, mass)`. `p3Event[0..p3Events]` holds the new touches.

Without the command line, compile `physics3Source(rules, { bodies: 160 })` and pass the instance to `bindPhysics3`.

The game in [examples/hedgehog](../examples/hedgehog/README.md) uses these functions for a rolling hero, a gate, crates and logs.

## Rewind and compare

`snapshot()` copies the complete state and `restore(snapshot)` returns to it. The steps after a restore repeat bit for bit. `hash` is a fingerprint of the state. Compare it in a test or between two players.

## Try it with an agent

> Add a rope bridge of ten planks between the first two stones. Use ball joints with a strength, so that it breaks if two crates and the marble stand on it. Add a rule test for both cases and show me a picture of the bridge under load.

## Know the limits

The table shows milliseconds for one step of 1/60 s, in the middle of 120 steps. Spheres, capsules and boxes lie in a pit and are kept awake. That is the expensive case.

| Bodies | Touching pairs | Awake | Slowest 5 % | Asleep |
| --- | --- | --- | --- | --- |
| 200 | 509 | 0.8 | 1.0 | 0.02 |
| 1000 | 2568 | 4.3 | 5.2 | 0.07 |
| 4000 | 10748 | 22 | 25 | still moving after 50 s |

Measured on one shared core of a 2.1 GHz Xeon server with Node 22. Repeat it with `node tools/physics3-bench.mjs`. At 60 steps per second, 1000 busy bodies fit well and 4000 do not.

- `createWorld3` holds 2048 bodies. `physics3Source` goes up to 16,384. A full world refuses new bodies and sets `stats.overflow`.
- There are no triangle meshes, height fields or compound shapes. Build a level from boxes and planes.
- Fast spheres stop at thin walls. A box or capsule can pass a wall if it moves further in one step than its own size.
- A light body gives way below a very heavy one. A 2 m box of 100 kg sinks by 4 cm on a crate of 1 kg, and by 14 cm if it weighs 400 kg.
- The simulation runs on one thread.
