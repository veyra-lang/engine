# Night Post

Move a mail van around the container terminal. Pick up all three packages and reach the green arrow. Leave the drones behind or use a container to break their line of sight. Each drone patrols, follows the van and then looks for it at the last position it saw. Click a tile or use arrows and WASD. Space cancels the current destination. P pauses and R resets. Open **?** to switch between Russian and English. Changing the language keeps the recording.

From the engine checkout with dependencies installed, run the following.

```sh
node tools/dispatch.mjs
node packages/engine/cli/main.mjs verify examples/dispatch
node packages/engine/cli/main.mjs shot examples/dispatch --at 0,145,157,229,241,283
node tools/dispatch-browser.mjs
```

Open `.tmp/dispatch.html` offline. Choose **Показать маршрут** to load the recording. Drag the slider to 2.2 seconds, then pick a new destination. Play without giving input to keep the rest of the current recording. The engine replaces future inputs only when you issue a new order. The control labelled **В начало** starts a fresh game.

The game runs at 20 ticks per second. The van moves every six ticks and each drone updates its tree every twelve. All gameplay runs in [rules.vey](rules.vey) using [three libraries](game.json). The engine compiles the rules before export. The models in [harbour.mjs](harbour.mjs) read the exact same grid and numeric entity columns. The WebGPU and WebGL 2 backends share that scene. Camera orientation follows the available space. [Timeline](../../manual/game-runtime.md#rewind-a-compiled-game) stores full snapshots every fifteen ticks.

[The recorded delivery](replays/delivery.json) uses only four pointer presses. Both the browser and command line can replay it. The final position is cell 12 on tick 283 after 48 moves. In the alternative route in [the regression test](../../tests/dispatch.test.mjs), the van is intercepted on tick 181. The test restores tick 43 and takes over, then compares the complete state to a fresh winning run. No recording is sent to a server.

Press K or open the help panel and choose Controls. Select the primary or alternate binding, press the new key or a standard gamepad button, then save. A conflict swaps the two slots. A gamepad can steer with the D-pad or left stick. Start toggles pause and Select opens the controls. Bindings persist where the browser permits local storage for the current origin. The game records the resulting world actions.

Run `node tools/bindings-browser.mjs` to check the edited keyboard and a synthetic standard controller in Chromium and WebKit. Both use the ordinary browser input path. The test also checks the original 48-move victory after changing the buttons.

In the turn-based view, select destinations on the grid using the arrow keys and Enter. Home returns the cursor to the van. Wait cancels the current destination. Use undo and replay to review the previous turn or choose a new branch. No time passes between commands. The direct entry `.tmp/dispatch.html#turns` does not request a graphics device until the player explicitly opens the 3D view.

Run `node tools/turns-browser.mjs` to compare the complete keyboard route to the reference replay, then check undo, a changed destination, small screens, touch, returning from 3D, automatic fallback and axe reports in two browsers.
