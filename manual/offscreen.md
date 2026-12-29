# Draw in a worker

Drag through [Murmuration](https://veyra-lang.github.io/engine/murmuration/) to turn the flock. Open **Flight settings** and check **Rendering**. When the browser supports the complete worker path, the page handles your input while a second thread updates the birds and draws the scene.

## Give the renderer one job

Start with a container such as `<div id="sky"></div>`. Give the container a size. Set the canvas inside it to `width: 100%` and `height: 100%`. The renderer owns the drawing buffer. The page measures its container and passes the dimensions with each command.

This small drawing uses the same interface as the lake. Save it as `draw.mjs`.

```js
export function makeScene(canvas) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('A 2D context is required.')
  return {
    frame({ width, height, x, y }) {
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      ctx.fillStyle = '#17233d'
      ctx.fillRect(0, 0, width, height)
      ctx.fillStyle = '#f9c978'
      ctx.beginPath()
      ctx.arc(x, y, 16, 0, Math.PI * 2)
      ctx.fill()
      return { x, y }
    },
  }
}
```

Save the worker entry as `draw-worker.mjs`. Bundle the imports or map the package name in both build entries.

```js
import { serveSurface } from '@veyra-lang/engine/render'
import { makeScene } from './draw.mjs'

serveSurface(makeScene)
```

On the page, supply the two ways to start the same scene. A command in flight occupies one slot. Wait for its result or skip a display update if the renderer is still busy.

```js
import { openSurface } from '@veyra-lang/engine/render'
import { makeScene } from './draw.mjs'

const host = document.getElementById('sky')
const surface = await openSurface(host, {
  create: makeScene,
  worker: () => new Worker(
    new URL('./draw-worker.mjs', import.meta.url),
    { type: 'module' },
  ),
})
const width = Math.max(1, host.clientWidth)
const height = Math.max(1, host.clientHeight)
await surface.frame({ width, height, x: width / 2, y: height / 2 })
```

Use `surface.backend` to show which path started. A worker startup failure that selected the page is available in `surface.reason`. When leaving the scene, call `surface.dispose()`. It removes the owned canvas. Event handlers on the container remain yours.

## Pick a path

| Setting | What happens |
| --- | --- |
| `mode: 'auto'` | Try the supplied worker. If startup fails, create a fresh canvas for the page. Without a worker factory, use the page directly. |
| `mode: 'worker'` | Require a dedicated worker and a transferable canvas. A startup failure rejects the call. |
| `mode: 'main'` | Create the local renderer without constructing a worker. |
| `options` | Pass initial data to the scene factory. A worker must be able to receive it by structured clone. |
| `timeout` | Limit the wait for startup and each frame. The default is 10,000 milliseconds. A timer on the page cannot interrupt synchronous code on that same page. |
| `signal` | Close the surface if the signal aborts, including during startup. |

A canvas can [transfer control only once](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/transferControlToOffscreen). The surface attaches a canvas to the page only after its renderer is ready. This leaves room to recover from an unsupported worker graphics context. A second command while `surface.busy` is true rejects immediately. A frame that has started may change the simulation. If it fails, the surface closes. The caller can restore a saved state in a new surface after inspecting the failure.

Keep input handling, focus and menus on the page. Keep large particle arrays and GPU resources in the thread that draws them. Only command data and return values should cross the boundary. An acknowledged frame means the renderer returned. The monitor may display that frame later. A worker uses [immediate termination](https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate) on disposal, so save player progress before closing the surface.

## Keep the wings in step

The [simulation](../web/murmuration/flock.vey) records how many birds occupy each cell and sums their positions and velocities. Each bird then responds to that snapshot. Putting 8,192 birds in one view does not require checking every pair of birds. The trade-off is that cell averages lose individual neighbour information.

The game uses 90 simulation steps per second and caps catch-up at nine per frame. A long pause slows the simulation instead of building a queue of old commands. The [renderer](../web/murmuration/lake.mjs) reads eight floats per bird from WebAssembly memory. The GPU uses them to move an instanced mesh, bend its wingtips and tilt its body. A cached colour target holds the sky and mountains. Water samples that target again at wave-dependent coordinates. The lake is a stylized reflection.

## Test a turn with an agent

> Keep the same bird positions when I switch between page and worker rendering. Replay the same steering inputs and compare all eight values per bird. Pause before saving a frame.

## Repeat the checks

From the Engine checkout, install development dependencies using `npm ci` and install the Playwright browsers for the browser checks. The first command exercises startup, disposal and failures without a GPU. The second runs the Veyra tests. The browser checks run the actual bundled game.

```sh
node --test tests/render-surface.test.mjs
node --test tests/murmuration.test.mjs
node tools/murmuration-browser.mjs
node tools/murmuration-browser.mjs --webkit
```

Keep the seed, number of birds and simulation tick fixed when comparing two devices. The GPU, browser, pixel ratio and frame scheduling can still change the picture and responsiveness.
