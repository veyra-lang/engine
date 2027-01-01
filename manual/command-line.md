# From an empty folder to a tested game

`veyra-engine` creates a game, plays it, tests it, films it and exports it. The same commands serve a person at a terminal and a coding agent. Add `--json` for one JSON object. The exit code is 0 for success, 1 for a failed game or check and 2 for a wrong command.

## Make a game

Run this in a checkout of the engine after `npm ci`.

```sh
npx veyra-engine new ../marble --template 3d
cd ../marble
npm test
npm start
```

`new` writes a complete game. The 3D template rolls a marble over floating stones. The 2D template sends a moth through a garden at night. Both take under a second to create. No download is needed, because the folder links to the engine that created it.

`npm test` runs `veyra-engine verify`. `npm start` runs `veyra-engine run` and prints the address to open.

| File | What it holds |
| --- | --- |
| `rules.vey` | The game in Veyra, with its tests at the end |
| `game.json` | Level objects, parameters, controls, values, events and sounds |
| `main.mjs` | The entry of the page. It calls `startGame` |
| `view.mjs` | The 3D drawing. A 2D game draws the `graphics` in `game.json` |
| `bot.mjs` | A player for tests and films |
| `replays/` | Recorded runs with the expected state hash |
| `AGENTS.md` | The working loop for a coding agent |

## Change a rule with an agent

> Read AGENTS.md. Make the marble slippery on the summit stone and keep every lamp reachable. Run verify and 20 playtests. Show me a picture of the summit and tell me how the finish time changed.

## Play while you edit

`run` rebuilds after each save. The page then replays your buttons with the new rules and continues at the same tick. A mistake in the code shows the file, line and column over the last good build. Press <kbd>F9</kbd> to save the current run in `replays/`.

The server listens on `127.0.0.1` only. It serves the finished page and never the folder.

## Playtest without a screen

```sh
npx veyra-engine playtest --runs 20
npx veyra-engine playtest --seed 7 --trace 60 --json
npx veyra-engine playtest --random --runs 50
npx veyra-engine playtest --expect won --save replays/route.json
npx veyra-engine playtest --replay replays/route.json
```

A run is a list of buttons, one entry per tick. The buttons come from `bot.mjs`, from random keys with `--random` or from a file with `--replay`. The same seed gives the same run. The report has the outcome, the number of ticks, a hash of the complete state, the range of every value, the number of events and the time per tick. `--trace 60` adds the state after every 60 ticks.

`--expect` fails the command when the outcome differs. `--replay` fails it when the hash differs, and lists each changed value.

A bot returns the buttons for one tick.

```js
export default function createBot({ input, random }) {
  return ({ state, vm }) => input(state.x < 3 && 'right', random() < 0.01 && 'jump')
}
```

## Take pictures and record a film

```sh
npx veyra-engine shot --at 0,150,420
npx veyra-engine record --from 0 --to 600 --out clips/route.mp4
npx veyra-engine record --frames --fps 30
```

Both commands open the page in a Chromium browser without a window and set the game clock for each frame. The computer's speed never matters, so a film has no dropped frames and a second recording has the same pictures. A `--fps` above the tick rate blends two ticks as the live page does. The last frame is checked against the hash of the headless run. Without a graphics card a 3D frame of 1280×720 takes about a quarter of a second on a busy four-core machine. Use `--size 640x360` for a quick look.

`record` writes an mp4 when `ffmpeg` is installed. Otherwise, or with `--frames`, it leaves numbered PNG files. `--no-ui` hides the values and the end card.

The commands look for a Chromium in the Playwright cache, at `CHROME_PATH` and in the usual places for Chrome. Choose another with `--browser PATH` or the variable `VEYRA_BROWSER`. Nothing is downloaded.

## Verify and build

```sh
npx veyra-engine verify
npx veyra-engine verify --update
npx veyra-engine build
```

`verify` runs the tests in the rules, the files in `test/` and every replay twice. It then builds the page and compares its size with `limits.size` in `game.json`. A replay fails if one bit of the final state differs. Use `--update` to accept a change that you intended.

`build` writes `dist/index.html`. The file holds the compiled rules, the drawing code and the interface. It opens without a server. Its security policy blocks every connection.

## Settings in game.json

`game.json` uses the fields of [a 2D game project](game-runtime.md) and adds these.

| Setting | Meaning |
| --- | --- |
| `modules` | More `.vey` files, for example `["enemies.vey"]` |
| `libraries` | Engine kernels, for example `{ "physics3": { "bodies": 160 } }`. See [3D physics](physics3.md), [ECS](game-runtime.md#entities-and-components), [navigation and behavior](nav.md) |
| `pointer` | `true` records the mouse or a finger on the canvas |
| `limits.memory` | Memory for the rules in MiB, 16 by default |
| `limits.fuel` | Work units per tick, 50,000,000 by default. A runaway loop stops with an error |
| `limits.size` | Largest page in KiB, 2048 by default |

## Use it from Node

```js
import { openGame, verifyGame } from '@veyra-lang/engine/cli'

const game = openGame('.')
for (let i = 0; i < 120; i++) game.step(1)
console.log(game.state, game.hash)

const report = await verifyGame('.')
console.log(report.ok, report.size.gzip)
```

`step` takes the button bits. Bit 0 is the first action in `game.json`. `snapshot()` and `restore()` let a bot try a move and take it back.

## Limits

- `run`, `shot`, `record`, `verify` and `build` need `esbuild`. `shot` and `record` also need `playwright-core`. A checkout of the engine has both.
- Runs hold at most 36,000 ticks, ten minutes at 60 ticks per second.
- A view must take all motion from `frame.time` and the state. A view that reads the wall clock records different pictures each time.
- `sin`, `cos` and `pow` come from the JavaScript host. Browsers may round them differently in the last bit. Keep them out of rules when a replay must match across browsers.
