# Hedgehog Hour

A hedgehog guards a moonflower until dawn. Beetles crawl out of five burrows. Knock them over, or bar their way with crates and logs.

```sh
npm ci                   # once, in the root of the repository
cd examples/hedgehog
npm start                # play in the browser, reloads after each save
npm test                 # rule tests, test/, the replay and the page size
npm run build            # dist/index.html, one offline file
```

The game started as `veyra-engine new hedgehog --template 3d`. It uses three parts of the engine.

| Part | Where to look |
| --- | --- |
| [Command line](../../manual/command-line.md) | `replays/dawn.json` is a run of `bot.mjs`. Every `npm test` plays it again and compares the final state |
| [3D physics](../../manual/physics3.md) | `build` in `rules.vey` makes the bodies and hangs the gate on two hinges. `flip` replaces an upright beetle by a body that tumbles |
| [Navigation](../../manual/nav.md) | `map` in `rules.vey` builds the ground from the beds and hedges. `obstacles` moves the crates on the grid. One flow field leads all beetles. The bot plans with `createNav` |

`garden.mjs` draws what stands still, `actors.mjs` what moves. `view.mjs` connects both to the rules. All shapes come from code.
