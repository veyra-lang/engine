# Cala Luma

Build a house by the water, cross your own bridge and follow Zest, the harbour cat, to the lighthouse. Cala Luma is a small working example of a Veyra world with an editor and a third-person view.

## Open the island

Run these commands from the engine checkout. The build uses the pinned local compiler, Veyra's WebGL 2 renderer, Manrope and fflate.

```sh
npm ci
node web/island/build.mjs
```

Open `docs/island/index.html` in a WebGL 2 browser. The file contains the whole project and can run offline. You can also open [the village](https://veyra-lang.github.io/engine/island/).

Choose **Cala Luma → Build with Veyra** to see how three short functions change the village.

## Shape the village

1. Choose **House**. Tap on clear ground for a small house, or drag to choose the footprint. A red outline means the lot runs into water, a landmark, a bridge or another building. Try the flat ground between the harbour and the houses.
2. Select a house. Pull the upper handle to lift its roof, the side handle to change its walls and the corner to size the foundation. The lower handle moves the entire building. The four miniature houses change the architecture and colour together. Turn the front door with the rotate button.
3. Draw a **River** inland. Choose **Bridge** and drag between dry banks. The bridge follows the heights of the two ends. **Erase** removes the bridge when you touch its deck. Try a **Path**, **Flowers** or a grove from **Trees**.
4. Drag the clock through sunset. Shadows change direction, windows light up and a beam sweeps the sea. The sun button cycles between useful times.
5. Choose **Walk** to enter the same plan. Pet Zest at the pier. She pauses if you fall behind. Approach the lighthouse and use the action again. If a new canal blocks the route, return to **Build**, draw a bridge and resume walking.

| Action            | Mouse and keyboard                       | Touch                                         |
| ----------------- | ---------------------------------------- | --------------------------------------------- |
| Select tools      | Click a tool or press 1 through 8        | Tap a tool                                    |
| Orbit             | Right-drag, Alt-drag or drag with Move   | Drag in Move                                  |
| Shift the view    | Shift-drag, middle-drag, WASD or arrows  | Slide with two fingers                        |
| Zoom              | Wheel or the plus and minus buttons      | Pinch                                         |
| Undo and redo     | Ctrl or Command + Z, add Shift to redo   | Curved arrows                                 |
| Walk and look     | WASD to walk, Shift to run, drag to look | Left stick to walk and drag elsewhere to look |
| Jump and interact | Space and E                              | Jump and the yellow action button             |
| Photograph        | Camera, then Space or the shutter        | Camera, then the shutter                      |

In Photo, the readout gives the target X and Z in metres, bearing and camera distance. Drag to orbit and use **Focus** to adjust the blur away from the target. The shutter saves a PNG without the controls. **+** keeps one of six local camera bookmarks. A bookmark applies a view to the current village. The link button includes a copy of the plan, camera and sunlight in the URL fragment. Share an HTTP or HTTPS link with someone who can open the same page. A file link depends on a local path.

The editor keeps a recent plan in browser storage when available. It holds up to 47 undo steps during the current session. A saved plan contains the layout. The clock, camera, avatar, quest and undo history are separate. A recipe opens a working copy. A subsequent manual edit makes that layout the new local plan. Keep a link to preserve an earlier world.

## Build the same things in code

The **Cala Luma → Build with Veyra** menu shows [three snippets](../web/island/recipes.mjs) that are compiled with the browser build. Each starts from the original harbour. Applying one through the editor creates a single undo point, including when you had already changed the layout.

| Example        | What changes                                                                          | Editor address                                          |
| -------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Sunset terrace | The houses on the square change height and style. A twelfth house takes the free lot. | [terrace](https://veyra-lang.github.io/engine/island/?recipe=terrace) |
| A third bridge | A new canal bends round the harbour. The third bridge connects the square.            | [canal](https://veyra-lang.github.io/engine/island/?recipe=canal)     |
| Lemon garden   | One house gives way to flowers, two lemon trees and an olive.                         | [garden](https://veyra-lang.github.io/engine/island/?recipe=garden)   |

The bridge program uses cell coordinates, counted from zero. The first pair marks the start of a line, the second marks its end and the last argument controls the brush radius.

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

Use the kernel from Node or a bundled project without loading the editor.

```js
import { load } from '@veyra-lang/veyra'
import { bindIsland, islandSource } from '@veyra-lang/engine/island'

const town = bindIsland(load(islandSource()))
town.clear()
town.stroke('river', [24, 0], [24, 39], 1)
console.log(town.api.planRoute(-5, 0, 5, 0)) // -1, the river cuts the route
town.bridge([20, 20], [28, 20])
console.log(town.api.planRoute(-5, 0, 5, 0)) // 15 steps
```

The brush uses cells. The route query uses metres and chooses the nearest walkable endpoints. The search walks through adjacent cells, checking headlands, buildings, trees, water and bridge decks. The arrow shows the direction to the cat or the final destination. It does not reveal the whole path.

## Embed a working view

Use a frame from the same origin. `?cover=1` runs the wide moving view with no controls. At 1440 × 900 the framing leaves the left 35 percent for a title and at least 22 pixels on the other edges. `?detail=1` centres a close-up of the square for comparing recipes. Both use the real renderer. The camera stops when the document is hidden or the frame moves off screen. A reduced-motion preference keeps the cover still.

```html
<iframe id="isle" title="Cala Luma" src="./island/?detail=1&recipe=canal"></iframe>
```

In the parent page, wait for the child's `ready` message and send only fixed commands. The following code belongs in a bundled script under the site's content security policy.

```js
const frame = document.querySelector('#isle')
const channel = 'veyra-island'
const version = 1

function command(type, id) {
  frame.contentWindow.postMessage({ channel, version, type, id }, location.origin)
}

addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow) return
  const m = event.data
  if (m?.channel !== channel || m.version !== version) return
  if (m.type === 'ready') {
    document.querySelector('#garden').onclick = () => command('recipe', 'garden')
    document.querySelector('#build').onclick = () => command('edit')
  }
})
command('state')
```

The example expects two buttons with IDs `garden` and `build`. Use `cover`, `edit`, `walk` and `photo` to change modes. `pause` and `resume` control frame submission. `state` requests another `ready`. The only recipe IDs are `terrace`, `canal` and `garden`. Messages cannot submit source code. The child accepts its direct parent on the same origin and reports `ready`, `mode`, `changed`, `paused`, `resumed`, `pet` and `lit`. Each reply includes the mode, recipe ID and plan revision. A null file origin has no messaging.

## Read and test the implementation

- [The island kernel](../packages/engine/island/README.md) exposes the editable layout, typed arrays, fixed simulation step and compact save format. [island.vey](../packages/engine/island/island.vey) samples a 97 × 81 surface under 48 × 40 cells. [history.vey](../packages/engine/island/history.vey) rebuilds the surface and collisions from a plan.
- [walk.vey](../packages/engine/island/walk.vey) handles motion, jumping, route search and the quest. [life.vey](../packages/engine/island/life.vey) poses the walker, cat, gulls, sails and mill.
- [forms.vey](../packages/engine/island/forms.vey), [houses.vey](../packages/engine/island/houses.vey), [flora.vey](../packages/engine/island/flora.vey) and [village.vey](../packages/engine/island/village.vey) produce the geometry and an approximate field of light from windows and lanterns. The browser groups instances by shape. The sea shader reads shore distances to make foam follow new channels.
- The [scene adapter](../web/island/scene.mjs) limits the render resolution on smaller devices and skips the blur pass on the lower-cost path. The picture uses a shadow map for the sun and local light estimates. The browser needs WebGL 2.

Run `node tools/island-source.mjs` after editing the kernel, then verify the checked-in source and the manual examples.

```sh
node tools/island-source.mjs --check
node --test tests/island.test.mjs
node tools/island-browser.mjs
node tools/island-capture.mjs
```

The last two commands require a Playwright Chromium installation with WebGL 2. They write only under `.tmp/island28/`. The browser test drives an instrumented local bundle over a file URL and a loopback server. Inspect `acceptance/evidence.json` and `acceptance/frames/`. The capture command opens the regular build with no inspection hooks and writes 1920 × 1080 frames to `press/`. A narrow viewport checks layout and touch interaction in Chromium. Real devices can have different GPU limits and browser storage policies.
