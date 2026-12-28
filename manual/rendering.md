# Keep a moving scene sharp

Start with [the Sun Room](https://veyra-lang.github.io/engine/lighting/?effect=shadows&compare=1). Hold the camera still. Compare the edge of a brass ring with the shadow on the floor. If the ring looks sharp and the shadow looks soft, changing the display resolution may waste the frame budget. Change the shadow setting first.

## Check the frame budget with an agent

> Keep the same camera and recording. Measure the drawing buffer, frame intervals and shadow resolution at 390 × 844 and 1440 × 900. Keep text sharp, restore resolution after the slowdown and report the worst frame as well as the median.

## Draw the first frame

Place a canvas with the ID `view` in the page. Give it a CSS width and height. In a project that resolves the engine package, run this host code. Veyra builds the mesh and calculates the camera transforms. The browser passes the drawing commands to WebGL 2.

```js
import {
  Renderer, DisplayQuality, Scene, Perspective, Hemisphere, Sun,
  Mesh, Standard, box,
} from '@veyra-lang/engine/render'

const canvas = document.getElementById('view')
const renderer = new Renderer({ canvas, antialias: true, alpha: false })
const quality = new DisplayQuality({ gl: renderer.getContext(), mode: 'auto' })
const scene = new Scene()
const camera = new Perspective(42, 1, 0.1, 80)
camera.position.set(3, 2, 5)
camera.lookAt(0, 0, 0)

const block = new Mesh(box(2, 1, 2),
  new Standard({ color: 0xf05a23, roughness: 0.42 }))
const key = new Sun(0xffedcb, 2.4)
key.position.set(4, 6, 2)
scene.add(block, key, key.target, new Hemisphere(0xd0eeff, 0xf3cb98, 1.6))
renderer.setClearColor(0x163f44)

function draw(now) {
  quality.begin(now, !document.hidden)
  quality.resize(canvas.clientWidth, canvas.clientHeight, devicePixelRatio)
  const { width, height } = quality
  if (canvas.width !== width || canvas.height !== height) {
    renderer.setSize(width, height, false)
  }
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  block.rotation.y = now / 1800
  renderer.render(scene, camera)
  quality.end()
}
draw(performance.now())
```

Call `draw` from `requestAnimationFrame` for a rotating view. Pause your loop when the page is hidden. In a game, update the simulation on its own [fixed clock](game-runtime.md). A missed display frame should never make the next jump longer.

## What changes under load

The quality controller compares recent drawing cost with the frame interval. It uses GPU timer queries when available. It ignores disjoint timings, hidden tabs and interruptions. Your application reads the recommendations and applies them.

| Signal | Action |
| --- | --- |
| `quality.shadows` | Choose the full shadow map, use a smaller one or turn off dynamic shadows. |
| `quality.width` and `height` | Resize the drawing buffer when the values change. Retain the CSS size of the canvas. |
| `quality.pressure` | The first pressure level still requests full resolution. Further levels reduce the scale in steps. |
| `quality.fps` | Inspect recent cadence alongside a trace of individual frame intervals. |

A canvas measuring 390 × 844 CSS pixels at device ratio 2 requests 780 × 1688 drawing pixels before device limits. A ratio of 3 requests 1170 × 2532. Check both numbers with `renderer.getContext().drawingBufferWidth` and `drawingBufferHeight`. Keep interface text in a separate full-resolution layer.

Call `quality.setMode('sharp')` when the player prefers resolution or `quality.setMode('fast')` on a constrained device. Test the switch in [Mimo](wheel.md) with a moving kitchen utensil in view. Camera blur, texture filtering, depth of field and the resolution of a shadow are independent controls.

## Account for the resources

Read `renderer.info.render.calls` and `renderer.info.render.triangles` after a frame. A second view for a mirror consumes more rendering time even if it shares the same meshes. Use the scene-specific measurements in [lighting](lighting.md) to choose which passes to retain.

When the component unmounts, cancel the pending animation, then release the objects it owns. Dispose shared assets only after their last user exits.

```js
quality.dispose()
block.geometry.dispose()
block.material.dispose()
key.shadow.dispose()
renderer.dispose()
```

A browser can lose its graphics context. Use the renderer’s `onLost` and `onRestore` callbacks to pause simulation presentation and refresh any external data. The [stream test](../tools/render-streams-test.mjs) renders and reads actual pixels. The [rendering sources](../packages/engine/render/renderer.mjs) show where the passes allocate their targets.
