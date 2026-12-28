# Mimo & the Moonwheel

Roll a wheel of cheese from one bakery counter to the next. Mimo balances on the rind. A sudden turn, a moving utensil or a crosswind can put the wheel on edge. Slow down, lean against the tilt and give it a moment to settle.

[Start a ride](https://veyra-lang.github.io/engine/wheel/) or open the [course source](../web/wheel/courses.vey). The game runs in a browser with WebGL 2. Once built, the HTML file includes the renderer, character models, fonts, game and wardrobe.

## First ride

Select **Roll out** for automatic forward motion. A keyboard player can also start by holding **W**. In the market, a straight ride leads to the finish. Turn toward the floating crescents when you want to collect the other two crumbs.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Roll forward | Hold W or ↑ | Tap Roll out once |
| Steer | A and D or ← and → | Slide the left pad |
| Lean | Q and E or J and L | Hold Lean left or Lean right |
| Brake | S, K or ↓ | Hold Brake |
| Jump | Space or I | Tap Jump |
| Retry a flag | R | Pause, then Back to flag |
| Start over | Shift + R | Pause, then Fresh start |
| Pause or resume | Escape or P | Pause or Continue |

The pointer on the gauge shows how far the cheese has tilted. If it moves right, press Q briefly to bring it back. Braking dampens the wobble. Holding a lean after the pointer crosses the middle can tip the wheel the other way.

On a phone, use two thumbs to combine controls. Slide from Steer down to Brake to keep steering as you slow. Hold either lean button and slide down to Jump without lifting that thumb. Return to the top row to release the added action, or lift your thumb to release both. A connected keyboard also works. Tab to a visible button and hold Space or Enter to activate it.

An orange pad launches the wheel. The turquoise flags mark a manual leap. Build speed before those flags and follow the jump cue. The wheel can take off for a short time after it leaves a lip. Pressing jump shortly before landing also works. Holding the button will not repeat a jump.

## Ride with a gamepad

Focus the page and press a controller button. Select a course with the D-pad. Press **A** to roll automatically or hold **RT** for manual speed. The left stick steers and the right stick leans. Squeeze **LT** to brake gradually or press **B** for full braking. Use **LB** and **RB** for short balance corrections. Tap **A** to jump and **X** to return to the last flag.

Press **Menu** to pause or continue. Use the D-pad to select an action, **A** to confirm and **B** to go back. Choose **Settings** and raise **Stick dead zone** if the wheel turns while the stick is still. The setting lasts until you close the page. A disconnected controller pauses the ride.

The [gamepad guide](gamepad.md) shows how to reuse the same controls in another project.

## Courses and stamps

All four courses are available immediately. Use the arrows around a course name, or select its name to see the list and your best times.

| Course | Target | What to watch |
| --- | --- | --- |
| [Morning Market](https://veyra-lang.github.io/engine/wheel/?stage=1) | 24 s | Pass the fruit, cross the jam and let both orange pads do the work. |
| [Copper Kitchen](https://veyra-lang.github.io/engine/wheel/?stage=2) | 26 s | Follow the moving turner across the sink. After the second flag, a slim knife on the right bypasses a whisk. |
| [Clockwork Pantry](https://veyra-lang.github.io/engine/wheel/?stage=3) | 26 s | Dodge a rolling pin and lean into the breeze. After the second flag, the fast left belt has a gap. The outside bend is wider. |
| [Cloud Crossing](https://veyra-lang.github.io/engine/wheel/?stage=4) | 27 s | Jump at the turquoise flags. Use short adjustments in the wind and let the next two springs carry you. |

Each course awards three separate stamps. Gather all three crumbs, meet the time target and make a clean delivery. A clean delivery has no falls, bumps or retries. Stamps accumulate across successful rides. A flag retry keeps collected crumbs and adds one second to the clock. Fresh start clears the current run.

## Wardrobe

Open the shirt button next to Settings. Pick any baker and any cheese. Drag the model to turn it or use A and D. The arrow keys change the choice in the focused row. The heart saves a pair under Favorites. **Wear it** applies the pair. **Reset** selects the original baker and cheese. Closing the wardrobe cancels an unconfirmed change.

**Copy link** shares a pair. The fragment holds exactly two digits, each from 0 to 3. The first selects a baker, the second a cheese. [Try Biscuit with Rosemary](https://veyra-lang.github.io/engine/wheel/#look=12). When the page opens from a local file the button copies just the fragment, keeping the local file path private.

| ID | Baker | Cheese |
| --- | --- | --- |
| 0 | Ginger | Alpine Gold |
| 1 | Biscuit | Daisy Wax |
| 2 | Truffle | Rosemary |
| 3 | Honey | Moonberry |

Every combination rolls on the same contact profile. A shared pair is temporary until the player selects **Wear it**. Best times, stamps, settings and favorites are stored in the browser under `moonwheel.v1`. If storage is unavailable, the current page can still keep the results until closed.

## Picture, motion and sound

Adaptive rendering starts at the display resolution within the device budget. A slower device can trade shadow detail and depth effects for a steadier frame rate. Settings also offers Full resolution and Lightweight. Camera flourishes and Snack chat can be switched off. Browser reduced-motion preferences stop the automatic wardrobe turn and menu orbit. Sound effects are optional and generated from short filtered noise bursts.

## Run and inspect the project

From the engine checkout with its dependencies installed, build the local page.

```sh
node web/wheel/build.mjs
```

Open `docs/wheel/index.html`. The same page works beneath a project subdirectory. Add `?stage=3` for the pantry or `?stage=3&cover=1` for a silent, hands-free replay without controls. The latter uses a compact recording of ordinary commands generated during the build. It pauses in a background tab.

The seven source units assemble in the order exported by [compile.mjs](../web/wheel/compile.mjs). The compiler runs during the build. The shipped page instantiates the result directly.

| Unit | Responsibility |
| --- | --- |
| [world.vey](../web/wheel/world.vey) | Surfaces, slopes, moving frames, checkpoint and pickup coordinates |
| [courses.vey](../web/wheel/courses.vey) | Four authored routes, hazards and prop positions |
| [motor.vey](../web/wheel/motor.vey) | Contact solver, balance, impulses, jumps, timing and stamps |
| [pose.vey](../web/wheel/pose.vey) | Gait, paw placement, head, lifted ears, tail and cameras |
| [sculpt.vey](../web/wheel/sculpt.vey) | Smooth paw volumes, continuous limb sections and rolled sleeves |
| [rind.vey](../web/wheel/rind.vey) | The curved wheel, recessed eyes, wax lip and face colours |
| [visible.vey](../web/wheel/visible.vey) | Visible instances selected by the camera and size on screen |

## Repeat a ride

The simulation runs at 120 ticks per second. A command pairs a tick count with a bit mask. Forward, brake, left, right, lean left, lean right, jump and retry use the consecutive bits 1, 2, 4, 8, 16, 32, 64 and 128.

```js
import { motor, tape, perform } from './tools/wheel-routes.mjs'

const vm = motor()
const route = tape(vm, 4)
const report = perform(vm, route)
console.log(report.ticks / 120, report.awards)
```

The command-line proof runs every course and both shortcuts. Use `--json` to see the complete command tapes. Only controls cross the replay boundary. No position, clock or stamp is injected.

```sh
node tools/wheel-routes.mjs
node tools/wheel-routes.mjs --json
node --test tests/wheel*.test.mjs
node tools/wheel-browser.mjs
```

The browser check requires a local Chromium executable available to Playwright. It writes local evidence to `.tmp/wheel28/acceptance`. The test build supplies clock ticks for repeatability. The ordinary release omits the test interface. To rebuild the eight transparent wardrobe previews from the live meshes, run `node tools/wheel-swatches.mjs`.
