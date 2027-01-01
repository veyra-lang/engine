# Physics and lighting lab

From the engine root, run `node tools/lab.mjs .tmp/lab.html`. Open `.tmp/lab.html` in a browser with WebGL 2. The five experiments share a viewport while owning their own controls and resources.

- Move around the 65,536 Gaussian points and observe the sort order. The demo creates the data locally.
- Release the hanging cloth and watch the solver respond to the constraint change.
- Strike a composite frame at different points to see the angular response.
- Change grip before braking and compare the stopping distances.
- Compare two lighting calculations under the same view.

Run `node tools/lab-browser.mjs` and `node tools/splats-browser.mjs` for the interactive checks. The [physics guide](../../manual/physics3.md), [rendering guide](../../manual/rendering.md) and [lighting guide](../../manual/lighting.md) describe the interfaces and limits of each subsystem.
