# Kite Post

Your first delivery takes three glides through an orchard. By the last, you will duck under an arch, ride a spring, fold your wing through a striped hoop and climb into a high seal in a crosswind.

[Fly the Stamp Rally](https://veyra-lang.github.io/veyra/games/kite-post/) · [Pick a scenic route](https://veyra-lang.github.io/veyra/games/kite-post/?book=1) · [Download the editable project ZIP](https://veyra-lang.github.io/veyra/games/kite-post/project.zip)

## Start a delivery

The Stamp Rally opens at the next delivery you can fly. On a fresh save, **The milk round** starts in Orchard lifts. Follow the little mechanical bird to the first envelope. Keep moving forward across the orange strip. Once the courier lifts off, hold the wing open until you land. Collect three letters and ring the bell to open **Pencil sketch**.

On a phone, steer with your left thumb. Use your right thumb to hold the wing or drag the view. On a keyboard, steer with **WASD**, hold **Shift** to run and **C** to crouch. **Space** jumps on the ground and opens the wing in flight. **Q** turns towards the next destination and **R** restarts the flight.

Pick **Campaign · Stamp Rally** in the menu to see your progress or return to an earlier delivery. A red seal marks a required pass. Miss one and the game shows which move to practise. Choose **Retry from flag** when available or **Start over**. For a full stamp, collect all three seals and finish without a fall.

| District      | Deliveries | One move to practise                                                                                        |
| ------------- | ---------- | ----------------------------------------------------------------------------------------------------------- |
| Orchard lifts | 1–10       | On Pencil sketch, aim for the first and last seals. The middle one is optional.                             |
| Candle quay   | 11–20      | On Featherfall, keep the wing closed through the striped hoop. Open it afterwards to catch the blue spring. |
| Glass peaks   | 21–30      | On Running late, hold Run across the orange strip before opening the wing in the air.                       |
| Violet switch | 31–40      | On Roof garden, take either spring on the second crossing. The shorter line on the left skips a seal.       |
| Comet fair    | 41–50      | On Last dispatch, duck for the first arch, fold at the second hoop and aim high at the last.                |

Select **Watch** to study your fastest flight or **Race best** to fly alongside it. The game keeps the fastest recording and a full stamp separately. A quicker flight that misses an optional seal leaves your full stamp intact.

## Fly without unlocking a route

The [Air routes book](https://veyra-lang.github.io/veyra/games/kite-post/?book=1) opens four trips straight away. Try [Windmill row](https://veyra-lang.github.io/veyra/games/kite-post/?scene=mill) for precision, [Lantern sound](https://veyra-lang.github.io/veyra/games/kite-post/?scene=lantern) for a long spring crossing or [Star station](https://veyra-lang.github.io/veyra/games/kite-post/?scene=aurora) for a crosswind. [Mountain post](https://veyra-lang.github.io/veyra/games/kite-post/) is the short route used in the camera and movement examples.

## Run locally

For offline play, unzip the project and open `docs/character/index.html` in a WebGL 2 browser. To edit the game, use `npm ci`, `npm test`, `npm run build` and `npm start` in that folder. From the full engine checkout, the commands below build just Kite Post.

```sh
npm ci
node web/character/build.mjs
npm start
```

## Cross the gorge on Mountain post

1. Walk forward with **W**. Pick up the first envelope. Hold **C** as you pass under the low crossbar. Try releasing C early. The pilot waits for enough headroom before standing up.
2. Walk up the sloping deck to the second envelope. The flag marks the last safe place to return to after a fall.
3. Keep moving forward. Hold **Space** at the orange pad, then glide through the gold ring. The cable car on the left offers another crossing.
4. Collect the last envelope and reach the bell. Open the menu and choose **Save a copy** to keep the inputs of this flight.

The Play icon replays a delivery. **Take control** lets you continue from the current state. Changing the movement rules or route layout lets you practise without replacing the original records.

## Fly with a gamepad

Focus the page and press a controller button. Move with the left stick and look with the right. Hold **B** or **LT** under the crossbar. Keep moving forward and hold **A** to glide after the ramp launches the courier. **RT** runs and **Y** faces the next stop. Use **Menu** to pause or continue and **X** to retry.

A saved flight contains movement and camera commands. You can replay it without the controller. The [gamepad guide](gamepad.md) includes a short example for a new character.

## Watch a camera avoid a wall

Open [the camera lesson](https://veyra-lang.github.io/veyra/games/kite-post/?lesson=camera). The pilot steps backwards, stops at the wall and walks away. The orange segment shows the requested camera position. The green segment ends at the actual camera. Switch between **Side view** and **Behind pilot**. Pause at the wall, open **View code**, then replay or take control.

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

## Test the follow camera with an agent

> Back into the wall and walk out again. Keep the camera 19 cm clear of the wall and show me the closest frame.

## Reuse the pilot

For a page that already has a canvas, set its CSS width and height and use this entry point in a bundled browser module.

```js
import { mountCharacter } from '@veyra-lang/engine/character/view'

const flight = mountCharacter(document.querySelector('canvas'))
```

Pass a Studio document in `{ scene }` to start on your own level. Use `flight.controller.point()` for the pilot's position and `flight.controller.camera()` for the camera and its target. Call `flight.dispose()` when removing the canvas. A project with its own rendering loop can use [the controller](../packages/engine/character/index.d.mts) and [the view](../packages/engine/character/view.d.mts) separately.

The controller accepts camera-relative `right` and `forward` or world-space `x` and `z`. Each axis goes from −1 to 1. The input flags are `jump`, `run`, `crouch`, `glide` and `track`. Angles in the settings panel use degrees. The input deltas `turn` and `pitch` use radians.

## Add a pilot with an agent

> Put the courier in my Studio scene. Keep the floors where they are and test a landing on each moving platform.

## Edit one thing at a time

| Open                                                                     | What to try                                                                                                                                | A short request for an agent                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| [Pilot](https://veyra-lang.github.io/veyra/games/kite-post/?tab=pilot)   | Choose a cap and colours, rotate the model, then switch from Idle to Run or Glide. Adjust body height, collision radius and crouch height. | Give the pilot a teal coat and amber helmet. Keep the standing height at 1.36 m and the crouch at 0.81 m. Test the low gate. |
| [Move](https://veyra-lang.github.io/veyra/games/kite-post/?tab=motion)   | Read the preview of the next 1.8 seconds and try a stronger jump or lower descent rate. The preview uses a separate simulation.            | Set glide speed to 6.83 m/s and descent to 1.59 m/s. Check that the courier crosses the gap and lands on the far ridge.      |
| [Camera](https://veyra-lang.github.io/veyra/games/kite-post/?tab=camera) | Put a wall behind the pilot. Toggle the corner option and watch the two camera positions.                                                  | Compare camera clearance with corner avoidance on and off. Save a frame showing the difference.                              |
| [Route](https://veyra-lang.github.io/veyra/games/kite-post/?tab=route)   | Drag an obstacle or letter. Use the sliders to adjust its local coordinates. The guide searches for a route as the level changes.          | Move the first letter two metres left and verify that the bird still leads the courier to it.                                |
| [Veyra](https://veyra-lang.github.io/veyra/games/kite-post/?tab=code)    | Pick an example, change its values and use **Run rules**. A compiler error leaves the editor open.                                         | Raise the jump impulse to 10.8 m/s. Compare the same jump before and after the edit, then export the updated .vey file.      |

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

## Check a landing with an agent

> Show where the courier is at tick 690 on Mountain post. Try the same takeoff with a closed wing and tell me when the first fall happens.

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

## Check a missed delivery

A pilot can reach the bell and still miss a required seal. Run the following example as a JavaScript module from the project root. It flies **Last dispatch** twice. The second pilot keeps the wing open through the striped hoop.

```js
import { circuit } from './web/character/circuit.mjs'
import { dispatchFlight } from './tests/character-rally.fixture.mjs'

const last = circuit[49]
for (const skipFold of [0, 1]) {
  const { result, e } = dispatchFlight(last, 6, false, skipFold)
  console.log(result.ticks, result.marks, e.wrongLeg.value)
}
```

| Pilot          | Ticks | Seals | Missed leg |
| -------------- | ----: | ----: | ---------: |
| Folds the wing | 1,713 |     3 |          0 |
| Keeps it open  | 1,684 |     2 |          2 |

The test pilot checks the controls every six ticks and uses keyboard directions. It can fly past a missed hoop to measure the whole trip. In a ranked game the courier stops at the miss. [air.vey](../web/character/air.vey) records the first missed leg and [routes.mjs](../web/character/routes.mjs) rejects that recording before it can replace your best time.

## Save and reopen

The rally book keeps up to two minutes of input per pace flight in this browser. It replays the commands with the original pilot to check the time. With local storage blocked, records last only for this session. A downloaded input recording can be longer.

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
node --test tests/character-motor.test.mjs tests/character-routes.test.mjs tests/character-rally.test.mjs
node tools/character-browser.mjs
node tools/character-studio.mjs
node tests/character-rally.browser.mjs
```

The first command compares the generated browser module against the Veyra files for the pilot. Run it without `--check` after changing those files. Rebuild the page when you change [air.vey](../web/character/air.vey) or the [delivery list](../web/character/circuit.mjs).

The browser checks use the full checkout and Playwright Chromium with WebGL 2. They exercise keyboard and touch, project transfer, the camera lesson, the renderer and downloaded programs. The rally tests check every delivery with control recordings and write local evidence under `.tmp/kite-campaign/`. Mobile viewport emulation checks layout and input. Device-specific battery use and GPU limits require physical devices.
