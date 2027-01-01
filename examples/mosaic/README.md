# Shift

Run `node tools/mosaic.mjs` from the engine root and open `.tmp/mosaic.html`. The showcase includes `Veyra-Mosaic.html`. Arrange the four symbols as shown. A move rotates a row or column by one cell. Use the edge buttons, drag along a line, or press a number from 1 to 4 and an arrow key. Z undoes the last move.

Sixteen two-bit cells fit in a single i32. The Veyra rules apply moves independently of the page. The search expands four moves from each end and keeps the goal side across hint requests. It can give a shortest route up to eight moves, which covers all seven starting positions. Farther away it suggests undoing a move. A plain board also works if a 3D context is unavailable.

Each cell is a patch of 256 boxes. Four instance buffers hold 4,096 boxes. A move updates the transforms and wraps them at the frame edges. The renderer test reads every RGB pixel of the raw WebGL 2 drawing buffer before the CSS colour mapping. The overlay symbols are also checked against a separate array model.

- `node --test tests/mosaic.test.mjs` checks 5,000 random commands and their inverses and verifies all seven shortest solution lengths.
- `node tools/mosaic-browser.mjs` exercises 15 layouts, pointer swipes, keyboard actions, reduced motion, a WebGL failure and the final state in Chromium and WebKit.
- `node tools/peer-startup.mjs --rounds 21 --out .tmp/startup.json` also needs the [reference packages and baseline](../../research/scale/README.md). It builds five local files. The rules, HTML, CSS and fonts stay the same while the graphics adapter, its dependencies, label and notices change.

The tested files use the reference Veyra renderer, the new renderer, Three.js, PlayCanvas and Babylon.js. The other engine runtimes are only used in the local experiment. The archive contains the Veyra game and the source adapters.
