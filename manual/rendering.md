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

## Pick from a large world

Reuse one `Raycaster`. On stable geometry it builds a bounding volume hierarchy (BVH) after five passes through a mesh with at least 96 triangles. A group of at least three instances becomes eligible on its second pass. Use `prepare` to move this one-time cost to level loading. The two trees are independent. Copies share the mesh tree and keep their own instance IDs.

For static scenery, pass one array of meshes to `ray.prepare(meshes, false)` and reuse the array in `ray.intersectObjects(meshes, false)`. With 4 to 8,192 meshes and at least 64 objects including instances, the caster can build one world-space index across material and geometry boundaries. It checks membership, matrices and attribute versions before using that index. A changed list falls back to per-mesh picking until the next preparation. Cala Luma prepares the village on the first selection after an edit.

```js
import { Mesh, Raycaster, Vec3, plane } from '@veyra-lang/engine/render'

const surface = new Mesh(plane(16, 16, 128, 128))
const ray = new Raycaster(new Vec3(0.124, 1.5, 5), new Vec3(0, 0, -1))
ray.prepare(surface)
const hit = ray.intersectObject(surface)[0]
console.log(hit.faceIndex, hit.uv, ray.indexBytes)
ray.clearIndex()
```

The index never reorders source data. Materials, draw ranges, UVs, normals, layers, near/far filtering and stable distance ties use the original intersection rules. Unaligned draw ranges use a linear scan. Set `ray.indexed = false` to force the reference path. For raw typed-array writes set `attribute.needsUpdate = true` after the last write. Attribute setters and `setMatrixAt` also invalidate the CPU index before upload. Rebuild after edits if the next query must be warm.

Each caster retains up to 256 trees within 32 MiB of numeric storage. Larger individual trees or input sets above 1,048,576 items take the linear path. Construction uses temporary bounds and sort storage. Call `clearIndex()` on teardown or level replacement to release all cached trees immediately.

## Group static objects

```js
import { Group, Mesh, Flat, box, batchMeshes } from '@veyra-lang/engine/render'

const source = new Group()
const shape = box()
const wall = new Flat({ color: 0x49749e })
for (let i = 0; i < 400; i++) {
  const block = new Mesh(shape, wall)
  block.position.set(i % 20, 0, Math.floor(i / 20))
  source.add(block)
}
const batches = batchMeshes(source, { cellSize: 10 })
console.log(batches.stats.meshes, batches.stats.batches)
```

Add `batches.group` to the scene in world coordinates. Keep the source out of the render tree. Resolve a ray result through `batches.source(hit)`. Call `batches.rebuild()` after edits. A rejected rebuild leaves the previous snapshot usable. Dispose the batch before retiring its shared geometry and materials.

A cell lets the camera and shadow passes skip whole regions. A single large batch can submit more triangles because one visible object keeps an entire group in view. Smaller cells trade calls for culling. Use `maxInstances` to cap an individual group. Set `mergeColors: true` to bake plain material colors into the instance stream when the rest of the material matches. Refresh the snapshot after recoloring the source. Coincident surfaces can change draw order. Give overlapping layers explicit render orders or separate them in depth.

Use opaque triangle meshes with the built-in Flat, Diffuse or Standard materials. Place callbacks, transparency, lights, camera nodes and existing instances outside the subtree. For a movable group, build it at the origin and move the returned group.

## Switch detail levels

A `new LOD(0.1)` holds ordered levels. Call `lod.addLevel(closeModel, 0).addLevel(distantModel, 20)` with detached nodes. The initial threshold is 20 world units from the camera. The next transitions occur beyond 22 and below 18. The gap prevents repeated switches near the threshold. The renderer selects once before the shadow pass. For headless picking call `lod.update(camera)` first. Add levels through `addLevel` and use `clear()` before replacing a set.

## Use WebGPU with a WebGL fallback

```js
import { openRenderer } from '@veyra-lang/engine/render/device'
import { Mesh, Scene, Flat, Perspective, box } from '@veyra-lang/engine/render'

const host = document.createElement('div')
document.body.appendChild(host)
host.style.cssText = 'width:640px;height:360px'
const view = await openRenderer(host, { antialias: true, shadows: true })
view.setSize(640, 360)
const camera = new Perspective(45, 640 / 360, 0.1, 100)
camera.position.z = 5
const scene = new Scene()
scene.add(new Mesh(box(), new Flat({ color: 0xf09439 })))
console.log(view.backend, view.render(scene, camera))
const image = await view.capture(scene, camera)
console.log(image.width, image.height, image.pixels.length)
view.dispose()
```

This opt-in renderer shares the frame traversal, cameras, meshes and lights with the established WebGL path. WebGPU uses a reversed 32-bit floating-point depth buffer for the main camera. It supports opaque and transparent Flat, Diffuse and Standard surfaces, grouped material slots, scene overrides, RGB or RGBA vertex colors, instance tints, fog, up to four suns, eight point lights, hemisphere fill, optional four-sample antialiasing and a filtered shadow map from the first shadow-casting sun. It renders that map anew each frame. Each surface can use seven independently transformed RGBA8 maps for base color, opacity, roughness, metalness, emission, ambient occlusion and tangent-space normals. The sampler and either UV channel belong to each map. Transparent surfaces use the same back-to-front order as the WebGL renderer. Normal alpha, additive and multiplicative blending are available. `capture` returns RGBA bytes with the first row at the top. Choose dimensions in drawing pixels.

The default backend is `auto`. If WebGPU is unavailable, the device is lost or a scene needs a different material path, the entire view switches to WebGL 2. Read `fallbackReason` to find out why. Attach input to the host because a transition replaces the canvas. Explicit `backend: 'webgpu'` surfaces unsupported draws as errors. `backend: 'webgl2'` forces the compatibility path. Custom shader programs, render callbacks, non-triangle primitives, polygon offsets, texture arrays, anisotropic filtering and advanced render targets still need WebGL. Use the original `Renderer` for direct control over individual passes.

Build [the harbour example](../examples/beacon/README.md) with `node tools/beacon.mjs`. On the same camera and tick, compare calls, submitted triangles and the readback of both views.

## Separate CPU preparation from GPU execution

Import `FrameProfiler` from the render package. Pass `const profile = new FrameProfiler(180)` to `new Renderer({ canvas, profile })` or `await openRenderer(host, { profile })`. After rendering, `profile.sample()` returns the most recent CPU phases in milliseconds. `profile.summary()` gives a sample count, median, nearest-rank p95 and maximum per column. At most 4,096 complete frames and 32 phase names fit. Reset a measurement with `profile.reset()`.

The CPU columns include collection and commands for each pass. WebGPU also reports preparation and submission. Device timestamps arrive later. Read an earlier frame with `profile.sample(id)`, where `id` was `profile.latest` when the frame finished. The optional GPU value sums the WebGPU render passes, or comes from a WebGL elapsed-time query. An absent value means the timing was unsupported, busy, lost, invalid or still pending. The CPU and GPU overlap. Adding their durations double counts some of the frame.

Use `await view.waitForGPU()` only in controlled measurements. This waits for the queue on WebGPU and synchronously reads one pixel on WebGL 2. It excludes browser presentation and can slow the application. Use a separate profiler for game systems. Call `begin()`, then `mark('simulation')` and `mark('navigation')` after those phases, then `end()`. Each mark records elapsed time since the previous mark or begin. A new begin discards an unfinished frame.

## Reduce distant terrain without gaps

`createHeightfield` from `@veyra-lang/engine/terrain` accepts a square grid with 2ᵏ + 1 samples per side, up to 1,025. Samples are copied to float32 heights in rows along X, then Z. The patch is centred at the origin. Specify `spacing` in local units and leave `lockEdges` on for neighbouring tiles. Both tiles need identical samples at the common edge. Use a nonzero value at a sample index in the optional `pins` array to retain that vertex near a road or building.

```js
import { createHeightfield } from '@veyra-lang/engine/terrain'
import { Standard } from '@veyra-lang/engine/render'

const heights = Float32Array.from({ length: 65 * 65 }, (_, i) =>
  2 * Math.sin((i % 65) * 0.11) * Math.cos(Math.floor(i / 65) * 0.12))
const field = createHeightfield(heights, { spacing: 2 })
const ground = new Standard({ color: 0x789b46 })
const patch = field.lod(ground, [
  { distance: 0 },
  { distance: 100, error: 0.05 },
  { distance: 220, error: 0.3 },
])
console.log(patch.meshes.map(m => m.geometry.userData.terrain.triangles))
patch.dispose()
ground.dispose()
```

Call `field.geometry()` for full resolution. A numeric tolerance limits vertical displacement from the full triangulation, in local units. Zero allows exactly coplanar triangles to merge. The two children of a split agree with their parent at its original vertices. The maximum difference between affine planes on each child is bounded by the midpoint deviation. The generator adds this to the larger child bound and shares the larger result across both sides of a split edge. This controls height, without guaranteeing a limit on normal, texture, shadow or screen-space changes. Reuse the full-resolution collider for stable movement across a visual transition. A height grid cannot represent overhangs. The separate density volume API can.

## Keep a moving terrain window

Use `createTerrainStream({ tileSize, load, radius, concurrency, maxTiles, maxBytes })` from the terrain module. Attach `stream.group` to the scene. Call `stream.move(x, z)` when the viewer moves in local coordinates. Tile centres are integer multiples of the tile size. A radius of one requests a square of up to nine tiles, nearest first. The loader `load(i, j, signal)` returns a fresh, detached `{group, bytes, dispose}`, directly or in a promise. The result of `field.lod(material, levels)` has this shape. Its byte count covers geometry arrays. Include other retained buffers in your own estimate when needed.

The stream hides old tiles, keeps recently used tiles within both limits and evicts the least recently used hidden tile before a visible one. The memory limit applies to accepted resources. Loader temporaries and in-flight results are extra. Observe the abort signal and release your own temporary work on rejection. A late successful result is automatically disposed. A shared material remains the caller's responsibility.

Inspect `stream.stats` for visible, limited, failed and in-flight counts. Use `stream.failures()` for individual errors. Call `retry()` to repeat failed requests or `invalidate(i, j)` after editing a tile. Stop with `dispose()` and use `await stream.idle()` to wait for outstanding loaders to settle. A loader that ignores cancellation must still settle for the stream to become idle.

## Hide geometry behind a solid wall

For indoor scenes, register a few opaque boxes that hide large parts of a room. Both WebGPU and WebGL 2 use the same optional Veyra visibility pass.

```js
import { Scene, Mesh, Flat, box, OcclusionCuller } from '@veyra-lang/engine/render'
const scene = new Scene()
const wall = new Mesh(box(7, 5, 0.3), new Flat({color: 0x25608a}))
wall.position.z = -5
scene.add(wall)
scene.occlusion = new OcclusionCuller().add(wall)
// Render as usual. Read scene.occlusion.active and scene.occlusion.culled afterwards.
```

Use up to 32 uncut, single-material `box()` meshes with one segment per side. Move, rotate or scale their nodes freely. The culler checks the geometry again before use. A clipped, hidden, transparent, edited or detached wall loses its effect for that camera. Override materials, depthless targets and visible render hooks suspend the pass. The camera must use a standard perspective or orthographic projection. Shadow maps retain their own draw lists.

The camera projects all eight corners. The whole candidate sphere, including the effect of nonuniform scale or shear, must lie inside the inset silhouette and beyond the far side of a single wall. Supply accurate aggregate bounds on any instances you want to cull. A gap between boxes does not count as a wall. The culler keeps uncertain cases and does no GPU readback. It still traverses the scene. An open view may cost more with the culler enabled. Use `scene.occlusion.enabled = false` for comparison and `.remove(wall)` or `.clear()` when unloading the level.

## Schedule render passes

A `RenderGraph` schedules WebGL 2 effects for one `Renderer`. Each pass has a unique name and reads earlier results by name. The last pass, `present` by default, writes to the target that was active on entry. The engine validates dependencies, drops unreachable passes and shares compatible targets only after their last reader. In this example `drawBlur` and `combine` are application functions that draw full-screen geometry with the supplied textures.

```js
import { RenderGraph } from '@veyra-lang/engine/render'

const graph = new RenderGraph([
  {name:'scene', draw:({renderer}) => renderer.render(scene,camera)},
  {name:'soft', reads:['scene'], target:{scale:0.5, depth:false},
    draw:({renderer,textures}) => drawBlur(renderer,textures.scene)},
  {name:'present', reads:['scene','soft'],
    draw:({renderer,textures}) => combine(renderer,textures.scene,textures.soft)},
], {maxBytes: 48 * 1024 * 1024})
console.table(graph.describe(1280,720).passes)
graph.render(renderer)
// When closing the view, call graph.dispose() before renderer.dispose().
```

A callback must completely write its target synchronously. Use the supplied `width`, `height`, `output`, `textures`, `depths` and optional frame `data`. A pass can request a sampleable depth buffer with `depth:'texture'`. Keep all intermediate textures within their declared lifetimes. Their storage may be reused by the next pass. External textures remain the caller's responsibility. A failed pass still restores the caller's destination. Each callback restores other renderer state it changes.

The graph resizes with the drawing buffer or current destination. The default 128 MiB target budget counts format, requested samples, depth and resolves. This estimate excludes the output, other renderer resources, padding and driver allocation. Call `describe(w,h)` to inspect the slot used by each pass and the estimated bytes with and without reuse. A size above budget fails before replacing the previous targets.

## Stereo views and optional WebXR

Use an ordinary WebGL 2 `Renderer`. The host owns its canvas. A page must have a secure context, WebXR and permission from the user. Bind the request directly to a button press. Pause the normal animation loop while presenting. A scene unit represents a metre.

```js
import { enterVR } from '@veyra-lang/engine/render/xr'

let headset
startButton.onclick = async () => {
  try {
    headset = await enterVR(renderer, scene, {
      near: 0.05, far: 200, scale: 1,
      frame(time, frame, pose) { animate(time) }, // once, before all views
      error(cause) { showError(cause) },
    })
  } catch (cause) {
    showError(cause)
  }
}
stopButton.onclick = () => headset?.end()
```

The helper requests immersive VR, prepares a compatible WebGL context and an XRWebGLLayer, and tries local-floor with local as a fallback. The optional `origin` transform places the viewer's reference space in the world. A scale from 0.25 to 2 controls the requested framebuffer resolution. Device policies can further limit it. A rejected start cleans up the acquired session. Watch the session's end event to restore the main view.

If the host already owns a session, use `followXR(renderer, scene, { session, space, layer, frame })` and call `dispose()` to detach. It leaves the borrowed session running. For a custom frame loop, `createXRView(renderer, scene, { origin }).draw(pose, layer)` returns the number of views drawn. A missing pose skips that frame. Up to sixteen view transforms, projections and rectangles are checked before drawing. Viewports, scissor state and framebuffer bindings are restored. Each eye renders independently, including shadows. The graphics counters describe the last view.

The browser test uses a real two-region framebuffer with simulated tracking, frame callbacks and loss of pose. No physical headset, controller input, AR camera compositor or headset frame rate has been verified.

## Surface materials without hand-written shaders

```js
import { createSurfaceMaterial } from '@veyra-lang/engine/material'

const paint = createSurfaceMaterial({
  version: 1,
  nodes: [
    { id: 'rock', type: 'noise', values: { scale: 2, detail: .5 } },
    { id: 'dark', type: 'color', values: { hex: '#124841' } },
    { id: 'jade', type: 'color', values: { hex: '#75edac' } },
    { id: 'pigment', type: 'mix', inputs: { a: 'dark', b: 'jade', mask: 'rock' } },
    { id: 'finish', type: 'surface', inputs: { color: 'pigment', height: 'rock' } },
  ],
})
mesh.material = paint.material
paint.update('rock', { scale: 3.5 })
const data = JSON.stringify(paint.snapshot())
// After detaching the material from every mesh
paint.dispose()
```

The graph describes a standard material with lit base colour, roughness, metallic response, emission and an optional height perturbation of the normal. It uses the same scene lights, shadows and material transforms as a built-in surface. Height does not move vertices. The checks operation uses primary UVs, most other patterns use object space and the rim uses the angle of view. Noise uses four octaves. The strata operation attenuates high frequencies on screen, except inside a height chain to avoid higher order screen derivatives.

`materialNodes` describes all input types, defaults, control ranges and output types. `inspectMaterial(data)` validates imported data and returns a normalized graph and the IDs needed for the output in evaluation order. Specify exactly one surface, at most 32 nodes in total, and a unique 1–32 character ASCII name for each node. Start with a letter and use letters, digits, hyphens and underscores. Each input names a node or remains disconnected. Ports accept colours or numbers. Cycles, duplicate identifiers, missing nodes, unknown fields and invalid parameters also fail in disconnected subgraphs.

The compiler emits one calculation per reachable node in GLSL and WGSL. It interpolates no user identifiers or free-form expressions. The optional x and y coordinates only position cards in the editor. Change controls through `update` to write a uniform without compiling again. Compile a new graph for structural changes and dispose the replaced one. Use the optional renderer in automatic mode or a WebGL 2 renderer. Shader patches from outside the graph still need WebGL. With WebGPU the graph cache retains up to sixteen distinct expressions, each with up to sixteen render states. Each active material gets a 512-byte uniform buffer. No such buffer is created for built-in surfaces.

Run `node tools/maker.mjs .tmp/materials.html` from the checkout and open that file offline. Click an output and then an input of the same colour, drag a wire, or choose a source from the input list. On a narrow screen the inspector is initially visible and the diagram is collapsible. The JSON download is a portable graph for the API above. A PNG download is a preview including camera and lighting. Changes stay in this tab until saved. Undo retains 64 edits.

## Gaussian splats

```js
import { readSplats, createSplatCloud } from '@veyra-lang/engine/splats'

const cloud = createSplatCloud(readSplats(buffer))
scene.add(cloud.mesh)
renderer.render(scene, camera)
// Once the scene no longer needs the cloud
cloud.dispose()
```

Use a WebGL 2 renderer or the automatic device with fallback. A cloud is one instanced translucent draw of anisotropic Gaussian ellipses. The projection uses the covariance of each oriented 3D ellipsoid. Opaque depth can hide the cloud. Within it, a stable radix order sorts centres from far to near. Translation alone does not change that order. Rotation of the camera or the cloud can require a new sort. A centre-based order is approximate for overlapping volumes, especially across independent clouds. No per-pixel order-independent transparency or higher-order spherical harmonic lighting is applied.

The loader accepts packed 32-byte .splat records or the supported binary little-endian PLY vertex layout with position, log scales, orientation, DC colour and opacity. Higher bands are ignored. Each input is limited to 128 MiB and 524,288 points. For generated data supply XYZ positions, three positive scales, XYZW rotations and RGBA in [0,1]. Colours default to sRGB. Use `colorSpace: 'linear'` for linear inputs. The reported byte count covers numeric work buffers owned by the cloud on the CPU. Source arrays, GPU copies and temporary import memory are separate.

Open the **Cloud** scene in the local laboratory to try a file without uploading it. Run `node tools/lab.mjs .tmp/lab.html` to build the laboratory.

## Keep particle simulation on the drawing device

Use `createEmitter` when an effect has many independent particles and no gameplay outcome depends on their last bit. Pass the same renderer that draws the scene. The following fragment assumes `scene` and `camera` have already been created and framed.

```js
import { openRenderer } from '@veyra-lang/engine/render/device'
import { createEmitter } from '@veyra-lang/engine/particles'

const renderer = await openRenderer(host, { effectBudget: 64 * 1024 * 1024 })
const spray = createEmitter(renderer, {
  count: 65536, seed: 19, origin: [0, 1, 0], velocity: [0, 4, 0],
  lifetime: 2, spread: 1.4, floor: 0, bounce: 0.35,
  low: '#2454de', high: '#aaf5ff'
})
scene.add(spray.node)
spray.step(2) // two 1/120 s steps for this 1/60 s simulation tick
renderer.render(scene, camera)
const { x, y, z } = await spray.read(0, 4, ['x', 'y', 'z'])
console.log(x[0], y[0], z[0], spray.backend, spray.stats.downloaded)
spray.dispose()
renderer.dispose()
```

The renderer reserves space for each pool. The default total budget for effects is 192 MiB. The compiled capacities are 64, 256, 1,024, 4,096, 16,384, 65,536, 262,144 and 1,048,576. `count` selects the visible prefix. The next capacity is simulated in full, so one extra particle above a boundary can quadruple the work. Twelve real columns occupy 48 bytes per slot before allocator rounding and draw resources. Count GPU storage and host memory separately. Device limits can be smaller than the configured budget.

The Veyra kernel in `packages/engine/particles/spray.vey` advances by exactly 1/120 s. Pass 1 through 1,024 ticks to `step` and bound the catch-up work in your frame loop. Ages advance in integer ticks. The WebGPU path uses the same storage for compute and drawing. It needs no readback per frame. Under WebGL 2 the WebAssembly version simulates and uploads the live vertex data. Passing `null` instead of a renderer runs a headless simulation. `configure` updates motion and style. `reset` respawns from the initial seed with the current settings. If a renderer changes to the fallback path, the emitter starts again. `stats.restarts` exposes that event.

Small pools can complete sooner on the CPU. Sampling an entire field forces a transfer. Use `read(first, count, columns)` on the smallest useful range, and await the previous read. Floating-point force integration can differ slightly between WebAssembly and GPU hardware. Keep collisions, rewards and replay checks in the authoritative simulation.

### Supply a custom field

`createComputeField(vm, name, { renderer })` from `@veyra-lang/engine/compute` accepts an unmetered fixed-size Veyra compute kernel with real columns of equal length. Create it once. `run(...args)` dispatches a single update and `repeat(steps, ...args)` groups updates under a limit of 67,108,864 row updates per submission. `backend: 'webgpu'` requires a compatible device. `backend: 'wasm'` forces the host implementation.

Initial upload includes the kernel inputs and outputs. Run `field.upload()` explicitly after replacing host values. Calling it while the device holds newer data will overwrite that work. `await field.read(['spark.x'], 8, 4)` returns a copy and leaves the host VM untouched. Use the actual names from `field.columns`. Check `field.stats` for transfers, storage and readback allocation. Dispose the field before discarding the renderer and recreate custom fields after a device change.

Build the interactive editor with `node tools/garden.mjs`. Open `.tmp/garden.html`, vary the pool, save a preset and import it on the other backend. The browser checks are `node tools/garden-browser.mjs` and `node tools/particles-browser.mjs --require-webgpu`.
