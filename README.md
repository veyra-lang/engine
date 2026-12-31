# Veyra Engine

A 2D and 3D game engine with a visual editor and local playtesting tools for coding agents. Run game rules as WebAssembly in a browser or compile the same rules to native code. Record a move, change a rule and find the first tick where the outcome changes.

**[Open Studio](https://veyra-lang.github.io/engine/studio/start.html)** · [Make a game](https://veyra-lang.github.io/engine/guide/) · [Use an agent](manual/agents.md) · [Choose an export](manual/ports.md) · [Compare engines](https://veyra-lang.github.io/engine/compare/) · [Contribute](CONTRIBUTING.md)

[![Sunlit houses and a windmill above Cala Luma harbour](web/covers/cala.jpg)](https://veyra-lang.github.io/engine/island/)

**Export your first game.** Pick Orchard run in [Studio](https://veyra-lang.github.io/engine/studio/start.html#orchard), choose **Open in editor**, then **Export** and **Play offline**. Open the downloaded `index.html` to play without a server.

## Change the island

[Run this function](https://veyra-lang.github.io/engine/#build) in Cala Luma. It cuts two stretches of canal and adds a bridge. The editor can undo the entire change at once.

```veyra
pub fn canal() {
    village()
    beginEdit()
    paintLine(15, 21, 31, 22, CANAL, 1)
    paintLine(31, 22, 30, 30, CANAL, 1)
    addBridge(24, 18, 24, 25)
    commit()
    setSun(14.1)
}
```

The [island library](packages/engine/island/) supplies the terrain and building operations. The [three examples](web/island/recipes.mjs) run against that library. To try the same change with a coding agent, open this checkout and give it the following task.

> Cut a canal across the square in Cala Luma. Add a crossing and keep the path to the lighthouse open. Make it one undoable edit and test the route before and after undo.

| [Balance on a cheese wheel](https://veyra-lang.github.io/veyra/games/mimo/)                     | [Fly the Stamp Rally](https://veyra-lang.github.io/veyra/games/kite-post/)                    | [Light an observatory](https://veyra-lang.github.io/engine/lighting/)              |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [![Mimo & the Moonwheel](web/covers/wheel.jpg)](https://veyra-lang.github.io/veyra/games/mimo/) | [![Kite Post](web/covers/character.jpg)](https://veyra-lang.github.io/veyra/games/kite-post/) | [![Light reflecting off a brass orrery](web/covers/blue.webp)](manual/lighting.md) |
| [Build a moving bridge](manual/wheel.md)                                                        | [Change a flight rule](manual/character.md)                                                   | [Compare 16 lighting passes](manual/lighting.md)                                   |

[**Mimo & the Moonwheel**](https://veyra-lang.github.io/veyra/games/mimo/) crosses 50 islands in five seas. Ride a tailwind uphill, then brake before the pontoons sink. [Watch The Breakwater](https://veyra-lang.github.io/veyra/games/mimo/?stage=48&cover=1), [try a wheel with candy lights](https://veyra-lang.github.io/veyra/games/mimo/?shop=1#look=0-19) or [download the project ZIP](https://veyra-lang.github.io/veyra/games/mimo/project.zip).

[**Kite Post**](https://veyra-lang.github.io/veyra/games/kite-post/) has 50 deliveries. Time a jump off a spring, fold your wing through a hoop and race your best flight. The [four scenic routes](https://veyra-lang.github.io/veyra/games/kite-post/?book=1) are open from the start. [Download the project ZIP](https://veyra-lang.github.io/veyra/games/kite-post/project.zip).

[![A flock of birds turning above a lake at sunset](web/covers/flight.jpg)](https://veyra-lang.github.io/engine/murmuration/)

[**Steer a flock**](https://veyra-lang.github.io/engine/murmuration/) with a finger or mouse. The [bird simulation](web/murmuration/flock.vey) runs in Veyra. On browsers with OffscreenCanvas and WebGL 2 in a worker, the [drawing surface](manual/offscreen.md) keeps both the simulation and rendering off the page thread.

## Run from source

Use Node.js 22.18 or newer and npm. The workspace includes a pinned Veyra compiler. The browser build needs no separate compiler installation.

[Which parts are Veyra, which are JavaScript, and why](manual/languages.md).

```sh
git clone https://github.com/veyra-lang/engine.git
cd engine
npm ci
npm run build
npm start
```

Open [the local site](http://127.0.0.1:4173/) or [the project picker](http://127.0.0.1:4173/studio/start.html). The 3D examples require WebGL 2. Start with **Orchard run**, play the recorded solution, then take control before the jump.

## Start your own game

```sh
npx veyra-engine new ../my-game --template 3d
cd ../my-game
npm test
npm start
```

The folder holds a complete small game with rules, tests, a bot and a recorded win. `veyra-engine` also [playtests, films and exports it](manual/command-line.md). Every command takes `--json` for coding agents.

## Change a rule and check it

```sh
node packages/studio/agent/cli.mjs --self-test
```

This changes the reward for one light from 100 to 250 in memory. The two recordings first disagree at tick 45. Both players reach the goal, with 500 and 950 points. [Connect six playtest tools](manual/agents.md) to an editor or terminal client, or [compare the two runs visually](manual/compare.md). Use `node packages/studio/agent/cli.mjs --rules --self-test` to check all 18 observations in one pass. Even a single tick of unintended motion will fail the check. The [playtest skill](skills/veyra-playtest/) shows how to use this on your own recording.

## Compare a workflow

| Starting point                                                                                                           | In Veyra Engine                                                                                        | What to verify                                                                              |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| [Clay Engine](https://clayengine.com/) and agent playtesting                                                             | [Replay the same jump](manual/playtesting.md) with all 267 possible start ticks at one hold length     | This recording has 74 successful starts. Test another level before changing the controller. |
| [Unity](https://unity.com/blog/unity-ai-mcp-how-to-get-started) and an editor agent                                      | [Attach a recording](manual/agents.md) to a local process. Inspect a frame or preview a rule edit      | The process uses an immutable snapshot. Save reviewed changes in your project.              |
| Godot and scene scripting                                                                                                | Compile the rules and [test a recorded game](manual/desktop.md) independently of the scene             | Compare the rendering and physics behaviour on the target host.                             |
| [PlayCanvas](https://developer.playcanvas.com/user-manual/engine/) and a web editor                                      | [Keep the editor offline](manual/studio-offline.md) and export the source and regression case together | Studio stores projects locally. Set up version control for shared work.                     |
| [Unreal Engine](https://dev.epicgames.com/documentation/en-us/unreal-engine/packaging-your-project) and native packaging | [Export a C++ component](manual/ports.md) and verify its game host separately                          | Test the plugin in the Unreal Editor before packaging a level.                              |

See the [full workflow table and measured physics costs](https://veyra-lang.github.io/engine/compare/), the [raw timings](research/physics/) and the [per-platform test report](manual/verified-native-ports.json). None measures the frame rate of every game.

## Where the code lives

| Directory                           | Contents                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [packages/engine](packages/engine/) | [Simulation](packages/engine/kernels/), [renderer](packages/engine/render/), [assets](packages/engine/assets/), [playtests](packages/engine/playtest/) and [rollback](packages/engine/rollback/) |
| [packages/studio](packages/studio/) | Project export, desktop integration, [platform builders](packages/studio/ports/) and [agent tools](packages/studio/agent/)                                                                       |
| [web/studio](web/studio/)           | Browser editors, project picker and offline support                                                                                                                                              |
| [web](web/)                         | Playable examples and site source                                                                                                                                                                |
| [manual](manual/)                   | Project guides, controls, code and verification steps                                                                                                                                            |
| [tests](tests/) and [tools](tools/) | Regression tests, builders and release checks                                                                                                                                                    |
| [vendor/veyra](vendor/veyra/)       | Pinned WebAssembly compiler and browser and Node adapters. See the [compiler source](https://github.com/veyra-lang/veyra) and [Labs](https://github.com/veyra-lang/labs).                        |

The engine and Studio are a preview. The [license](LICENSE) is MITNC-1.0, with exclusions in Section 2. See [component notices](THIRD_PARTY.md), [release checks](RELEASING.md) and [security reporting](SECURITY.md).
