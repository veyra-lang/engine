# Kite Post

A courier carries three letters from a mountain post office to a brass bell across a gorge. Run the route, edit the pilot, then play the same controls again. The camera, pilot, guide and scenery all read the same Veyra simulation.

## Try the route

From the engine checkout, install the pinned packages once. Build the page and start the local preview.

```sh
npm ci
node web/character/build.mjs
npm start
```

Open [the mountain post](https://veyra-lang.github.io/engine/character/) in a WebGL 2 browser. The built file at `docs/character/index.html` also works offline.

1. Walk forward with **W**. Pick up the first envelope. Hold **C** as you pass under the low crossbar. Try releasing C early. The pilot waits for enough headroom before standing up.
2. Walk up the sloping deck to the second envelope. The flag marks the last safe place to return to after a fall.
3. Keep moving forward. Hold **Space** at the orange pad, then glide through the gold ring. The cable car on the left offers another crossing.
4. Collect the last envelope and reach the bell. Open the menu and choose **Save a copy** to keep the inputs of this flight.

On a touchscreen, use the left thumb to steer and drag on the right to look. The lower buttons run, crouch and open the wing. On a keyboard use **WASD** to move, **Shift** to run, **Space** to jump and hold for flight, **Q** to turn towards the next destination and **R** to restart. The Play icon replays a delivery. **Take control** lets you continue from the current state.

## Fly with a gamepad

Focus the page and press a controller button. Move with the left stick and look with the right. Hold **B** or **LT** under the crossbar. Keep moving forward and hold **A** to glide after the ramp launches the courier. **RT** runs and **Y** faces the next stop. Use **Menu** to pause or continue and **X** to retry.

A saved flight contains movement and camera commands. You can replay it without the controller. The [gamepad guide](gamepad.md) includes a short example for a new character.

## Watch a camera avoid a wall

Open [the camera lesson](https://veyra-lang.github.io/engine/character/?lesson=camera). The pilot steps backwards, stops at the wall and walks away. The orange segment shows the requested camera position. The green segment ends at the actual camera. Switch between **Side view** and **Behind pilot**. Pause at the wall, open **View code**, then replay or take control.

The desired distance is 5.2 metres. The camera checks a straight segment from the pilot to the desired position, reserving 19 centimetres around its centre. At the nearest point the arm is about 1.62 metres long. On the way out it gradually extends. The fixed-angle lesson keeps both positions on one line. The main course also tests alternative angles near corners.

```js
import { createCharacter, sampleCharacter } from '@veyra-lang/engine/character'

const pilot = createCharacter(sampleCharacter('camera'))
for (let frame = 0; frame < 261; frame++) {
  pilot.step({ forward: pilot.api.cameraInput(frame) })
}
console.log(pilot.camera().distance.toFixed(2), pilot.camera().obstacle) // 1.62, screen
```

The [camera code](../packages/engine/character/lens.vey) contains both the small input sequence and the test for the first blocking surface. The sequence repeats every 744 ticks, or 6.2 seconds. With reduced motion enabled, the lesson opens paused at the wall.

**Ask an agent** — Keep the camera 5.2 m behind the pilot. Stop it 19 cm before a wall, then ease it back out. Replay the approach and check that the wall never hides the pilot.

## Reuse the pilot

For a page that already has a canvas, set its CSS width and height and use this entry point in a bundled browser module.

```js
import { mountCharacter } from '@veyra-lang/engine/character/view'

const flight = mountCharacter(document.querySelector('canvas'))
```

Pass a Studio document in `{ scene }` to start on your own level. Use `flight.controller.point()` for the pilot's position and `flight.controller.camera()` for the camera and its target. Call `flight.dispose()` when removing the canvas. A project with its own rendering loop can use [the controller](../packages/engine/character/index.d.mts) and [the view](../packages/engine/character/view.d.mts) separately.

The controller accepts camera-relative `right` and `forward` or world-space `x` and `z`. Each axis goes from −1 to 1. The input flags are `jump`, `run`, `crouch`, `glide` and `track`. Angles in the settings panel use degrees. The input deltas `turn` and `pitch` use radians.

**Ask an agent** — Add a third-person pilot to my current Studio scene. Keep the existing floors and parent transforms, then check every moving platform.

## Edit one thing at a time

| Open                                                  | What to try                                                                                                                                | A short request for an agent                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| [Pilot](https://veyra-lang.github.io/engine/character/?tab=pilot)   | Choose a cap and colours, rotate the model, then switch from Idle to Run or Glide. Adjust body height, collision radius and crouch height. | Give the pilot a teal coat and amber helmet. Keep the standing height at 1.36 m and the crouch at 0.81 m. Test the low gate. |
| [Move](https://veyra-lang.github.io/engine/character/?tab=motion)   | Read the preview of the next 1.8 seconds and try a stronger jump or lower descent rate. The preview uses a separate simulation.            | Set glide speed to 6.83 m/s and descent to 1.59 m/s. Check that the courier crosses the gap and lands on the far ridge.      |
| [Camera](https://veyra-lang.github.io/engine/character/?tab=camera) | Put a wall behind the pilot. Toggle the corner option and watch the two camera positions.                                                  | Compare camera clearance with corner avoidance on and off. Save a frame showing the difference.                              |
| [Route](https://veyra-lang.github.io/engine/character/?tab=route)   | Drag an obstacle or letter. Use the sliders to adjust its local coordinates. The guide searches for a route as the level changes.          | Move the first letter two metres left and verify that the bird still leads the courier to it.                                |
| [Veyra](https://veyra-lang.github.io/engine/character/?tab=code)    | Pick an example, change its values and use **Run rules**. A compiler error leaves the editor open.                                         | Raise the jump impulse to 10.8 m/s. Compare the same jump before and after the edit, then export the updated .vey file.      |

## Run the same route without a window

```js
import { createCharacter, replayCharacter } from '@veyra-lang/engine/character'

const flight = createCharacter()
for (let frame = 0; frame < 960 && !flight.state.victory; frame++) {
  const z = flight.state.pz
  flight.step({ forward: 1, crouch: z < 2.1 && z > -0.7, glide: true })
}
const take = flight.recording()
const crossing = replayCharacter(take, { until: 690 })
console.log(crossing.pose, flight.state.collected, flight.state.victory) // glide, 3, 883
```

The bundled route finishes in 883 ticks. Holding the run flag in the same example reduces the trip to 708 ticks. Without the glider the courier falls and returns to the flag. The results describe these specific inputs, on the bundled route.

**Ask an agent** — Replay the delivery at tick 690. Show the pilot's position and camera distance, then repeat with the glider disabled and report the first fall.

## Change a rule in Veyra

The code panel supplies an `onControl()` function. It runs once per simulation tick, after input is read and before the motor moves the capsule. For example, the following function increases the jump impulse and changes the speed under the wing.

```veyra
fn onControl() {
    impulse = 10.8
    if wingOpen {
        wishSpeed = 8.5
    }
}
```

Use [characterSource](../packages/engine/character/index.mjs) to append a reviewed function to the kernel and `bindCharacter` to connect its compiled program. See [the package examples](../packages/engine/character/README.md) for a runnable custom program. The default controller is already compiled. The editor includes its own local compiler for testing changes.

## Save and reopen

| File              | What travels with it                                                                                                                                                       | A short request for an agent                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Character project | Studio scene, outfit, controls, slopes and Veyra rule text. The editor waits for **Run rules** before using custom text from a file.                                       | Reopen this project and check the coat, crouch height and camera clearance.           |
| Studio scene      | A checked 3D layout with its group hierarchy and ordinary motion curves. Special slopes become horizontal decks. Studio's own script and event rules stay in the document. | Import Orchard run and verify the child pickup remains at its correct world position. |
| Complete program  | The numeric course, controller and active Veyra rules. Call `startCharacter()` before `advance()`.                                                                         | Build the source and verify the starting capsule fits.                                |
| Input recording   | The project's initial state and consecutive runs of the same input. Up to 36,000 ticks fit, or five minutes.                                                               | Reproduce the final score using only the recorded inputs.                             |
| Recorded run      | Standalone Veyra source with `performTake()`. A listing can contain up to 4,096 distinct command segments.                                                                 | Run performTake() in both compiler modes and compare the final pose.                  |

The Studio importer accepts a 3D layout with up to 512 scene nodes and 4,096 motion keys. It reads embedded artwork, checks placement and preserves parent motion. Kite Post supplies the playable pilot and interactions. The guide flies through a bounded visibility graph. It can find an airborne shortcut that the walker cannot use. The camera checks the solid scene volumes. Decorative details can extend past those bounds.

## Verify the example

```sh
node tools/character-source.mjs --check
node --test tests/character-motor.test.mjs tests/render-glb.test.mjs
node tools/character-browser.mjs
node tools/character-studio.mjs
```

The first command compares the generated browser module against the Veyra files. Run it without `--check` after editing a source. The browser checks require Playwright Chromium with WebGL 2. They exercise keyboard and touch, project transfer, the camera lesson, the renderer and downloaded programs. The test pages and measurements are local to `.tmp/character28/`. Mobile viewport emulation checks layout and input. Device-specific battery use and GPU limits require physical devices.
