# Garden of lights

Run `node tools/garden.mjs` from the repository root and open `.tmp/garden.html`. The showcase names it `Veyra-Garden.html`. This offline editor uses the same particle pool as `@veyra-lang/engine/particles`.

Change the emitter direction, motion and colours, pause the scene and save a PNG or a JSON preset. Import the JSON in a new window. A preset captures configuration and seed, so the emitter starts again. It does not contain a copy of the current GPU positions.

```js
import { createEmitter } from '@veyra-lang/engine/particles'

const preset = JSON.parse(await file.text())
if (preset.format !== 'veyra.emitter.1') throw Error('Unknown emitter file')
const lights = createEmitter(renderer, preset.emitter)
scene.add(lights.node)
lights.step(2)
renderer.render(scene, camera)
```

Step twice per 60 Hz simulation tick. Use `lights.dispose()` when replacing the effect. A single particle occupies twelve real lanes. Choose a displayed count close to a compiled pool size. The [rendering guide](../../manual/rendering.md) describes memory accounting, fallback and readback.

`node tools/garden-browser.mjs` tests the editor. `node tools/particles-browser.mjs --require-webgpu` compares particle motion, parameter changes and pixel readbacks. `node tools/particle-bench.mjs --rounds 21` measures dispatch and transfer separately from rendering.
