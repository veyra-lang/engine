# Contributing to Veyra Engine

Pick a small change a player or game developer can try. Start with the [manual](https://veyra-lang.github.io/engine/guide/) or [open an issue](https://github.com/veyra-lang/engine/issues/new/choose). Report a fault in the compiler itself in the [language repository](https://github.com/veyra-lang/veyra). For private reports see [SECURITY.md](SECURITY.md).

## First local run

Install Node.js 22.18 or newer, npm and a C11 toolchain for the native tests. Work on a branch. Keep your saved Studio project or recording outside the source tree.

```sh
npm ci
npm run build
npm start
```

The site runs at [127.0.0.1:4173](http://127.0.0.1:4173/). Edit the source and build again. Keep generated pages out of pull requests. Start with one focused test and run the complete local checks before submitting changes.

```sh
node --test tests/engine-playtest.test.mjs
npm run verify
```

If a platform, compiler or browser is unavailable, state which checks remain. [Release checks](RELEASING.md) lists the separate browser and device tests.

## What makes a useful change?

- **Rules.** Include a small starting state and the commands that reveal the issue. For a scoring change, check positions as well as the score. For timing, include an adjacent press that still misses.
- **Rendering.** Include the camera, frame, device pixel ratio, actual buffer size and a cropped frame. Check restored graphics contexts, reduced motion and keyboard controls where relevant.
- **Performance.** Keep inputs and build options fixed. Record raw intervals and outliers. Check the same answers outside the timer. Show the cases that got slower.
- **Exports.** Try a clean folder and a project with an existing output. Verify the replay in the new build and keep any working copy intact.
- **Documentation.** Describe what to do, what should appear and one useful change to try. Run code samples against the same checkout.

Add a targeted regression test with a fix. Edit the Veyra sources of generated kernels and rebuild with the generator named in each module. Compiler and adapter updates go through [the pinned compiler check](tools/compiler.mjs). Avoid unrelated generated file changes.

## Send a pull request

Explain the visible change in a few sentences and include a reproduction and the checks you ran. Replace private assets, identifiers and recordings with examples you can share. Include the source and redistribution terms for any new art, fonts or libraries. Submit only material you can contribute under [MITNC-1.0](LICENSE).
