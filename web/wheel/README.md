# Mimo & the Moonwheel

[Play locally](../../docs/wheel/index.html) · [Player guide and replay format](../../manual/wheel.md) · [Course definitions](./courses.vey)

The browser runs the compiled Veyra simulation at 120 ticks per second. Positive course distance is world −Z. The axle sits at `(cx, cy, -cs)`. Both chase and turntable cameras read the live pose.

## Project layout

| Files | Role |
| --- | --- |
| `world.vey`, `courses.vey`, `motor.vey` | Course fields, contacts, moves, balance, flags and awards |
| `pose.vey`, `sculpt.vey`, `rind.vey`, `visible.vey` | Cameras, limbs, tail, sculpted wheels and instance culling |
| `compile.mjs`, `build.mjs`, `runtime.mjs` | Build-time compiler, bundled standalone page and typed WebAssembly field views |
| `mimo.mjs`, `mimo-data.mjs`, `mouse.mjs`, `loft.mjs` | Authored character mesh, garment variants, joints, smooth paw volumes and moving skin |
| `cheese.mjs`, `relief.mjs` | Cheese materials, cavities, petals, rosemary and crescent ornament |
| `kit.mjs`, `forms.mjs`, `bake.mjs`, `road.mjs` | Native Veyra geometry, stamps, materials, lane ribbons and moving obstacles |
| `habitat.mjs`, `visible.mjs`, `table.mjs`, `square.mjs`, `market.mjs`, `kitchen.mjs`, `pantry.mjs`, `clouds.mjs` | Stage scenery, serving ware, moving clockwork and the sky bakery |
| `view.mjs`, `lens.mjs`, `weather.mjs` | Directional shadows, depth-aware lighting, focus, indirect colour, dust and confetti |
| `app.mjs`, `ui.mjs`, `input.mjs`, `wardrobe.mjs`, `swatches.mjs`, `records.mjs`, `foley.mjs` | Page lifecycle, controls, favorites, local records and optional effects |

## Run

From the engine checkout with dependencies installed, run the following commands.

```sh
node web/wheel/build.mjs
node tools/wheel-routes.mjs
node --test tests/wheel*.test.mjs
node tools/wheel-browser.mjs
```

`buildWheel()` emits one self-contained `docs/wheel/index.html`. The stage query accepts 1 through 4. A URL fragment such as `#look=12` previews a baker and cheese. The `cover=1` query plays a silent loop using the same ordinary inputs as the route tests.

## Inspect a pose

The test and export path uses ordinary renderer objects. A shared mesh can appear in more than one node. Apply each node’s world matrix and account for its determinant when baking mirrored paws.

```js
import * as R from '@veyra-lang/engine/render'
import { motor } from './tools/wheel-routes.mjs'
import { library } from './web/wheel/kit.mjs'
import { mouse } from './web/wheel/mouse.mjs'

const vm = motor()
vm.start(1)
vm.e.idle(0.72)
const kit = library()
const model = mouse(new R.Scene(), kit, vm)
model.style(0, 0)
model.draw(0.72, 0, 3.8)
model.root.updateWorldMatrix(true, true)
model.actor.traverse(node => {
  if (node.geometry && node.visible) console.log(node.name, node.geometry.attributes.position.count)
})
model.dispose()
kit.dispose()
```

The wheel is available as `model.wheel`. A full turntable uses `vm.e.wardrobeView(aspect, heading)`, with the resulting camera pose in `vm.a.framing.v`. Run `node tools/wheel-swatches.mjs` after changing the models to refresh the eight in-game icons from these same meshes.
