# Add a gamepad

Try a jump in [Mimo & the Moonwheel](https://veyra-lang.github.io/engine/wheel/). The lower face button starts a ride. Release it first. Hold it again to charge a jump, then let go at the flags. Holding the button across the menu change should never start a second action.

## Start with one action

For a browser project, create one reader for the scene. The browser samples a controller as it draws each frame. A game can update twice between frames or skip an update when a frame is late. Read the controls once per simulation step so a quick tap survives until the game can use it.

```js
import { Pad, watchGamepad } from '@veyra-lang/engine/gamepad'

const pad = watchGamepad({ deadzone: 0.18 })

export function readRide() {
  const input = pad.read()
  return {
    steer: input.leftX,
    lean: input.rightX,
    brake: input.leftTrigger,
    jump: Boolean(input.pressed & Pad.south),
  }
}

export function startRide() {
  pad.consumeButtons()
}

export function leaveRide() {
  pad.dispose()
}
```

Call `startRide()` when the player confirms a selection. Use `readRide()` inside the game loop and `leaveRide()` when the scene closes. A released stick reads zero. Full left is −1. Full right is 1. For a parachute that stays open while a button is held, use `input.down` in place of `input.pressed`.

## Keep the character still at rest

Open **Settings** in Mimo and release the left stick. If the wheel drifts, increase **Stick dead zone** until it holds a straight line. The [Veyra input rules](../packages/engine/gamepad/gamepad.vey) ignore the central circle and rescale the remaining travel. Pushing diagonally still gives the same top speed as pushing forward.

Try the same stick in [Kite Post](https://veyra-lang.github.io/engine/character/?campaign=1). Push the left stick slightly to walk, then squeeze the right trigger to run. The trigger switches on at 56% of its usable travel. It stays on until you ease below 37%. That gap keeps the courier from switching back and forth when your finger moves slightly.

## Recover from a disconnect

Focus the game and move a control to make a standard controller available. Some browsers expose controls only after a button press. Leave the keyboard and touch controls enabled for other mappings. Use `onLost` to pause an interrupted run and clear held actions. Offer a visible Continue button so the player can finish without a controller.

See the [complete character example](../packages/engine/gamepad/README.md) for pause, resume and keyboard input. [Save a flight](character.md) to replay the resulting game commands on a machine without a controller.

## Test a missed tap

In the Engine checkout, run these checks to feed the same events to the game without physical hardware.

```sh
node --test tests/gamepad-input.test.mjs tests/gamepad-play.test.mjs
node tools/gamepad-browser.mjs
node tools/gamepad-browser.mjs --webkit
```

The browser tests use simulated standard gamepads. On a device, try a short press between two updates, hold the button across a menu change and disconnect while turning. Look for one jump, a clean start and a paused game, respectively.
