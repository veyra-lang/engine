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

### Cast many rays against the same poses

For an occasional ray use `world.ray`. For repeated visibility, probes or a scanner, capture a separate index after the final edit for the frame. Both calls return the same public hit. Direction length is arbitrary within the normal ray limits. An intersection exactly at `reach` is excluded. Ties go to the first shape slot in the original world, including when a plane and a box coincide.

```js
import { createWorld3 } from '@veyra-lang/engine/physics3'
import { createRayIndex } from '@veyra-lang/engine/rays'

const world = createWorld3()
const target = world.sphere({ position: [0, 0, 0], radius: 1 })
const index = createRayIndex(world)
const packet = new Float32Array([0, 0, 3, 0, 0, -1, 3, 0, 3, 0, 0, -1])
const out = new Float32Array(18)
index.scan(packet, { out })
console.log(out[0] === target, out[2], out[9]) // true, 2, -1
world.place(target, [3, 0, 0])
index.refresh()
index.scan(packet, { out })
console.log(out[0], out[9] === target) // -1, true
```

Each input record contains origin XYZ and direction XYZ. Each output contains body ID, part ID, distance, position XYZ and outward normal XYZ. Ordinary shapes have part −1. A miss has both IDs −1 and seven zeroes. One packet uses one set of `reach`, `layers` and `skip`. A caller-supplied output must have nine floats per ray and may not overlap the input. The entire packet is checked before the first output write. Long packets pass through bounded staging buffers in chunks of 256.

The index holds a snapshot until `refresh()`. Refresh after changing the world, restoring a save or reusing a body ID, even if the tick number did not change. It also updates compound parts whose parent just moved. Queries leave the simulation, including the last live ray and its replay hash, untouched. A refresh copies the poses and refits the bounds. A changed set of finite shape slots or a doubling of total box surface area triggers a new Morton order. Planes are always tested separately. `index.stats` reports the captured tick, counts, rebuilds and allocated WebAssembly bytes. This excludes the source world, temporary sort arrays and caller packets. Release references to the index when the world is no longer needed.

Inputs, stored transforms and public results use Float32. Ray intervals and projections now use double precision. For distant round objects the kernel first finds the closest point on the ray, then solves for the nearer surface. The result point is computed before rounding the distance. Very distant positions already quantized in the world can still lose detail. Keep a recording with the engine revision that produced it. Corrections to ray geometry, suspension and high-speed contacts can change state hashes.

Run `node --test tests/physics3-rays.test.mjs` for analytic and random cases, including slot reuse. `node tools/rays-browser.mjs` compares the answers and replay state in Node, Chromium and WebKit. `node tools/ray-study.mjs` measures creation, single queries, packets, and refreshing the whole scene between packets.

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
- The rigid-body world uses primitive colliders. For a sphere on static triangles, use the separate surface query below. For several shapes sharing one body, use the optional compound world below.
- Fast spheres, boxes and capsules can stop at thin walls. The final section describes linear sweep limits and pure rotation.
- A light body gives way below a very heavy one. A 2 m box of 100 kg sinks by 4 cm on a crate of 1 kg, and by 14 cm if it weighs 400 kg.
- The simulation runs on one thread.

## Check a contact during play

`world.touching(a, b)` walks the contact lists of the two bodies. Empty slots in the global pair table add no work. This is particularly useful for trigger zones, foot sensors and rules that test many unrelated pairs. Busy bodies still cost more than isolated ones.

A sensor now releases a contact when the shapes separate even if their broad-phase boxes continue to overlap. A later entry emits a new event. Recordings that relied on the old stale contact can diverge. Compare the first changed tick before accepting a new recording. The [contact cases](../tests/physics3-contacts.test.mjs) cover removal, sleep, restore, new joints, reversed arguments and re-entry.

## Roll a sphere across a triangle surface

Import `createTriangleSurface` from `@veyra-lang/engine/physics3` for a static two-sided triangle collider in the JavaScript host. Pass the same `positions` and optional `indices` as a navigation mesh. It snapshots inputs, preserves face IDs and accepts up to 262,144 triangles. Give it world-space coordinates. Degenerate faces are ignored.

```js
import { createTriangleSurface } from '@veyra-lang/engine/physics3'

const ground = createTriangleSurface({
  positions: [-10, 0, -10, 10, 0, -10, 0, 0, 10],
})
const start = { position: [0, 1, 0], velocity: [1, -600, 0], radius: 0.25 }
const end = ground.stepSphere(start, 1 / 60, { friction: 0.5 })
console.log(end.contacts[0].feature, end.position[1].toFixed(2))
```

`sweepSphere(origin, displacement, radius)` checks the entire segment against faces, edges and vertices. `ray(origin, displacement)` uses a point instead. The second argument already includes travel distance. Both return null for a miss. A hit contains the surface point, moving centre, normal, fraction, distance, feature, original triangle number and initial depth. A zero displacement with a positive radius tests the starting overlap.

`stepSphere(ball, seconds, options)` applies gravity, sweeps the full displacement and solves friction with the inertia of a solid sphere. Pass the result into the next tick. The step stops at the impact budget (eight by default, up to 64) and reports unconsumed time in `remaining`. When the budget runs out, reduce the following timestep. This is a separate solver for a ball against static geometry. It does not insert a body into `createWorld3`, change that simulation's replay state or handle joints, boxes or other moving bodies.

## Drive a four-wheel chassis

Import `@veyra-lang/engine/vehicle` for a 3D world that includes four suspension rays per vehicle. Ordinary `createWorld3` games keep their existing memory layout. The prepared vehicle world has 256 body slots. For a custom capacity use `vehicleSource` and `bindVehicles` or put `vehicle` in the project's `libraries` in place of `physics3`.

```js
import {createVehicleWorld} from '@veyra-lang/engine/vehicle'

const world = createVehicleWorld({hz:60})
world.plane({friction:1})
const van = world.box({size:[1.74,0.5,3.5], position:[0,0.75,0], mass:1000})
world.attachVehicle(van)
world.step(120)
world.controlVehicle(van,{throttle:0.65,steering:0.2})
world.step(60)
world.controlVehicle(van,{brake:1})
console.log(world.position(van),world.wheels(van))
```

The origin is the centre of mass. +Z is forward and +X is right. Each control call replaces the previous command. Throttle and steering use the range -1 to 1, brake uses 0 to 1. The two steered wheels follow different turning radii. Each tyre shares a single friction budget between side force, drive and braking. Springs and damping use relative velocity at the hit point. A moving platform carries the chassis and a dynamic support receives the opposite force.

Default wheelbase and track are 2.4 and 1.5 m. Radius is 0.31 m, rest travel is 0.46 m and the spring mount is at local height zero. Each spring uses 26,000 N/m and each damper 3,750 N·s/m. Total requested engine force is 7,200 N and brakes 14,000 N. Steering reaches 0.52 radians at the middle of the axle. Grip multiplies the friction of the hit surface. Use `layers` to select ground bodies. The solver limits spring stiffness and damping at low tick rates and on light supports.

`wheels(id)` returns front left, front right, rear left and rear right contacts from the start of the latest step. No ground gives a null body. Forces are in newtons, angles in radians, wheel travel in metres. The stored rotation follows distance travelled without separate wheel inertia or a gearbox. Rays can miss narrow edges. The tyres do not act as rigid collision shapes. The chassis still interacts with other bodies through its regular collider. This path uses World3 bodies. The separate triangle-surface helper is outside its ray queries.

Use `rvAttach`, `rvDrive` and `rvDetach` in Veyra. The ordinary `p3Step` advances the vehicle too. Both removal and reset release controllers. World snapshots include contacts and controls. The [study](../tools/vehicle-study.mjs) compares the same input at three tick rates and four friction coefficients. Distances describe this game model only.

## Simulate a piece of cloth

The optional `@veyra-lang/engine/cloth` module runs a rectangular grid of particles with stretch, shear and bending resistance. Its solver follows [XPBD](https://matthias-research.github.io/pages/publications/XPBD.pdf). It stores an adjustment per distance constraint for each substep. The bending term uses distances between second neighbours. Higher compliance means a softer constraint.

```js
import {createCloth} from '@veyra-lang/engine/cloth'
import {Mesh, Diffuse} from '@veyra-lang/engine/render'

const cloth = createCloth({
  columns:13, rows:13, width:2, height:2, mass:1, origin:[-1,2,-1],
  horizontal:true, stretch:0.00006, drag:4,
})
for (const corner of [0,12,156,168]) cloth.pin(corner)
cloth.load(84,[0,-15,0])
cloth.sphere(0,[0,0,0],0.6)
cloth.floor(0)
const mesh = new Mesh(cloth.geometry(),new Diffuse({side:'both'}))
cloth.step(60)
mesh.geometry = cloth.geometry()
```

The unpinned sheet hangs down from the first row, or extends along +Z with `horizontal:true`. Positions are in metres. `load` sets a persistent point force in newtons. Use a zero vector to remove it. `acceleration` sets uniform acceleration including gravity. `pin(i)` fixes the current point. A second argument moves the anchor, and `release(i)` makes it free. `sphere(slot,null)` removes a sphere and `floor(null)` removes the ground. Collider tests project free points at the end of each solver iteration. Thin obstacles, fast crossings, self-collisions and reactions on rigid bodies require a different collision model. The cloth and World3 step independently.

The prepared library selects a capacity of 256, 1,024, 4,096 or 16,384 points. There are up to 16 sphere slots. A call to `geometry()` refreshes the shared mutable positions and normals. Update the mesh reference after a size change. The mesh owns its material and the cloth owns its geometry. Call `cloth.dispose()` to release that geometry. `snapshot()` and `restore(snapshot)` cover simulation state including attachments, loads and obstacles. Use `clothSource` or `libraries.cloth` in a project to include the `cl` functions directly in the game's program.

## Combine shapes into a rigid body

```js
import { createCompoundWorld } from '@veyra-lang/engine/compound'

const world = createCompoundWorld()
const axle = world.compound({
  mass: 2,
  position: [0, 2, 0],
  parts: [
    { shape: 'sphere', radius: 0.5, offset: [-1, 0, 0] },
    { shape: 'sphere', radius: 0.5, offset: [1, 0, 0] },
  ],
})
world.kick(axle, [0, 1, 0], [1, 2, 0])
```

A compound consists of one to sixteen boxes, spheres or capsules and a single material, layer, sensor mode and motion state. Dimensions follow the other World3 constructors. The optional rotation of a part is a local XYZW quaternion. The default mass share is proportional to volume. Supply a positive relative `weight` on each part for a different distribution. Overlapping shapes contribute additively. The world position is the centre of mass. Author offsets in any common local frame and use `world.components(id)` for a detached copy of the centred layout.

The kernel sums the rotated inertia tensors and parallel-axis contributions in double precision, then keeps a symmetric tensor and its inverse for motion and impulses. It rejects severely ill-conditioned dynamic tensors. One conservative outer bound enters the spatial index. The exact narrow phase tests the individual shapes, preserving openings. Contact impulses act about the shared centre. Rays report the parent body and a zero-based `part` index. Hit events can also include `partA` or `partB`. Multiple child contacts with the same body can generate separate events. `touching` returns true if any pair touches. Shape slots are private, so each compound uses one plus the number of parts from the body capacity, while `stats.bodies` counts just the parent. Allow enough pair slots for all touching parts.

In Veyra fill `p3Piece` before calling `p3Compound(x, y, z, mass, count)`. Each row takes a shape constant, x/y/z offset, qx/qy/qz/qw, hx/hy/hz and weight. Set qw to 1 for an unrotated piece. Use half extents for a box. Use hx for a sphere or capsule radius and hy for half the capsule's straight section. A weight of zero means volume. The input rows are copied. Use `compoundSource` for a custom Veyra kernel or `libraries.compound` in a game. The vehicle build also includes these shapes. Select just one of the three physics libraries. The standard `createWorld3` and `libraries.physics3` retain the original memory layout and verified replays. The extended variant has separate snapshots. For 2,048 slots it reserves an additional 256 KiB of WebAssembly memory.

## Drive a character from physics

`createRagdoll(world, pose, { bones })` from `@veyra-lang/engine/ragdoll` connects a decoded glTF pose to World3 capsules. Each entry names a parent and child with `from` and `to`, plus optional radius and mass. Use an explicit `hinge` with a world axis and optional limits or the default ball joint for a connected segment. Build from a valid pose with positive uniform scale. Use a single coordinate system for physics and the model.

Step the world, evaluate animation and IK, then call `rig.sync(weight)` before drawing. Weight 0 selects animation and 1 uses the physical segment transforms. Intermediate values blend them. `rig.bodies` maps driven node indices to body IDs. Call `rig.dispose()` to release those owned bodies and restore animation. A deleted or reassigned body is detected, including after restoring a snapshot. This adapter requires an authored segment list and does not generate anatomical joint limits automatically.

## Keep a fast box or capsule on the right side of a wall

For a box or capsule approaching a box, the contact generator checks the full relative translation if it exceeds the short contact margin. This is part of `p3Step` for the ordinary, compound and vehicle kernels. It uses the existing working arrays. No extra state is required in snapshots. Collision filters still apply before a sweep.

For two oriented boxes, the solver intersects intervals on the six face directions and nine cross products. For a capsule it advances along separating planes of the distance between its centre segment and the box. The closest segment search is bounded to 22 refinements and the sweep to 24 advances. The method keeps the orientation fixed for this time estimate.

At the predicted time, the solver calculates the actual contact features. It translates the arms back to the start of the tick and solves a swept row with extra passes. A final mass-weighted bound on the approaching velocity protects against residual linear penetration. A sensor can report a complete crossing on a single tick without affecting momentum. A capsule whose core crosses the box resolves to its centre side on the axis of least overlap.

These are linear sweeps. Rotation, impulses from other contacts and accelerated trajectories can still require a finer time step. An object can overlap slightly while the solver resolves a contact. The test counts a wall crossing when the centre moves to the opposite side. It does not require zero geometric overlap throughout a step. A triangle surface uses its separate sphere query.

Run `node --test tests/physics3-sweep.test.mjs`. To compare to the initial revision run `node tools/sweep-study.mjs` with the reference tree from the measurement guide. The diagonal miss fixture puts an analytic separating plane through the top corner of the obstacle and leaves a clearance of 0.002 m along the vertical axis.
