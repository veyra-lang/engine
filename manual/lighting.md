# The Sun Room

Learn sixteen lighting techniques by changing one working scene in the Veyra renderer. The room, orbits, carved dial, metal finishes, plants and sky are generated from code. The scene runs from a single HTML file and makes no requests for assets.

## See the effect first

From the engine checkout, install the pinned packages with `npm ci` and run the following command.

```sh
node web/lighting/build.mjs
```

Open `docs/lighting/index.html` in a WebGL 2 browser. You can also open [the room](https://veyra-lang.github.io/engine/lighting/).

1. Choose **Surfaces → Subsurface scattering**. Press **Compare**. The left side sets this one effect to zero. The right side uses its current strength. Drag the divider across the amber.
2. Select **Difference ×5**. Each colour channel now shows five times the absolute difference between the two cached views, clamped to display white. This makes subtle changes easier to locate. It does not measure perceptual quality.
3. Press **Play**, then drag to orbit. Click the scene before using the mouse wheel. On a touchscreen use one finger to orbit and two to zoom. The camera button restores the starting view.
4. Open **Details** below the image. Compare the same camera and display size on Economy, Balanced and Cinema. Disable reflection first if drawing the room twice is too expensive.
5. Under **Code**, insert the example and run it. The glow now follows the clock. Download the program as a `.vey` file to keep it. Resetting or switching presets asks before replacing your edits.
6. Use **Find effect** above the program to jump to the state for a different control.

With the image focused, the arrow keys orbit and plus or minus zoom. Space toggles playback, C toggles comparison, D toggles the difference view, R restores the camera and Escape closes a dialog or comparison. Reduced-motion mode starts paused. Playback also stops submitting frames when the page is hidden or the preview is outside the viewport.

### Link directly to one effect

```text
lighting/?effect=scattering&compare=1&amount=100&split=44&preset=honey&quality=cinema&t=0.5
```

Use one of the channel IDs below. Choose **Code** to select the same channel in an unmodified program. `amount` and `split` are percentages. `t` selects an instant from 0 to 24 seconds and pauses playback. `diff=1` enables the difference view when `compare=1`. The available presets are `honey`, `blue` and `storm`. A shared link includes the selected control, preset, quality, instant and comparison settings. It omits arbitrary source edits, other modified controls and camera gestures.

## What changes in each comparison

| Channel | What to look at | Implementation and limit |
| --- | --- | --- |
| `noise` | Stone veins and blue mineral bands | Six octaves of periodic value noise generate colour textures at scene creation. The slider fades their contribution. |
| `normal` | Broken highlights on brass | Central height differences produce tangent-space normal maps. The silhouette stays fixed. |
| `roughness` | Width of a reflection | Green stores roughness in a packed data texture. At zero each finish starts with a constant roughness. Curvature within a pixel broadens sharp glints independently. |
| `occlusion` | Contact around the base | Screen-space depth and reconstructed normals estimate nearby occlusion. Hidden geometry is unavailable and the composite darkens direct light too. |
| `environment` | Arches and polished rings | A synthetic half-float panorama includes radiance above one. The sky and a filtered environment light come from it. Without a renderable HDR target, the background falls back to a solid colour. |
| `shadows` | Penumbra under the stand | Hardware depth comparisons sample a rotated disk. Zero leaves a hard shadow. At a given setting, the filter footprint does not grow with blocker distance. |
| `reflection` | The pedestal in the floor | A reflected camera uses an oblique clip plane and skips the floor. A single mirror can follow a tilted mesh. |
| `scattering` | Amber lit from behind | Eight steps integrate single scattering along a chord. The light path to each point is solved for a homogeneous sphere. The approximation assumes direct light and omits multiple scattering. |
| `particles` | Dust near a window | Seeded point sprites drift with time, without collisions or self-shadowing. |
| `shafts` | Light crossing the room | A ray march tests the directional shadow map up to visible depth, with a 15-unit limit. This approximates single scattering in a uniform medium. |
| `blur` | Moving satellites | A velocity buffer tracks rigid meshes, individual instances and optional CPU vertex deformation. The filter cannot reconstruct hidden surfaces. |
| `grade` | Warm highlights and cool shadows | A split-tone curve follows the filmic shoulder. Output is standard display RGB. |
| `bloom` | Glow around bright edges | Highlight extraction and separable filtering at one quarter of each image dimension. One blur scale. |
| `focus` | Leaves and arches | The blur disk samples prefiltered colour. It checks nearby depth to avoid sampling a sharp foreground through a coarse mip. Thin contours can still leak. |
| `vignette` | Corners of the frame | Lens falloff in screen coordinates. Strong settings can conceal important edge details. |
| `grain` | Dark, smooth areas | One deterministic noise value per pixel and instant. Strong grain can increase encoded video size. |

The page bundles the Veyra compiler, renderer, text, font, shaders and licences. The scene uses the engine’s WebGL 2 device, cameras, scene graph, materials and targets. Veyra programs supply the light controls, motion, geometry and procedural texture fields. At startup the browser compiles the chosen Veyra preset to WebAssembly, creates meshes and bakes material maps. A new preset or quality tier regenerates the panorama. A GPU pass filters it into six roughness bands using GGX importance sampling. A normal-incidence lobe, a Fresnel approximation and a diffuse lookup keep the per-frame cost bounded. Neither local lights nor objects enter the panorama. Light transport and post-processing run on the graphics device at render time. The comparison views are real renders at one instant. Sliding the divider reuses them.

## Connect a scene

Add `<canvas></canvas>` to a page and bundle the following module from the engine workspace. The renderer needs a dedicated canvas and a perspective camera with the normal WebGL depth convention. The light rig is scaled for a small scene centred near the origin. Pass `bounds` when the scene has a different scale.

```js
import * as R from '@veyra-lang/engine/render'
import {
  bakeField,
  compileLighting,
  createLighting,
  lightingSource,
} from '@veyra-lang/engine/lighting'

const renderer = new R.Renderer({ canvas: document.querySelector('canvas') })
const camera = new R.Perspective(36, 1, 0.08, 64)
camera.position.set(1, 2, 6)
camera.lookAt(0, 1, 0)
const scene = new R.Scene()
const maps = bakeField('amber')
const sphere = new R.Mesh(
  R.sphere(0.85, 72, 48),
  new R.Standard({ color: 0xf18a32, roughness: 0.62, ...maps }),
)
sphere.position.y = 1
sphere.castShadow = true
scene.add(sphere)
const floor = new R.Mesh(
  R.plane(12, 12),
  new R.Standard({ color: 0x18272a, roughness: 0.29 }),
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)

const program = compileLighting(lightingSource({ preset: 'honey' }))
const light = createLighting(renderer, scene, camera, {
  program,
  bounds: { center: [0, 1, 0], radius: 5 },
  focusDistance: 6,
  animate(seconds, orbit) { sphere.rotation.y = orbit },
})
light.surface(sphere.material, { amber: true })
light.reflect(floor, 0)
light.track(sphere)
light.resize(960, 600, devicePixelRatio)
light.compare('scattering', 0.5)
const report = light.render(0.5)
console.log(report.memory.estimatedBytes)
```

### Control the program

The editor’s saved text can replace the result of `lightingSource`. It declares sixteen `real` states in the interval 0–1, an `orbit` angle in radians and `pub fn frame(seconds: real)`. For a moving glow, change the body of that function.

```text
pub fn frame(seconds: real) {
    orbit = seconds * 0.67
    bloom = 0.45 + 0.4 * sin(seconds * 2.0)
}
```

Compile once and sample at absolute times. Preset evaluation restores its original state and memory before each call. It rejects missing channels, out-of-range values and non-finite times. The editor limits source length to 16,384 characters, linear memory to two pages, forbids memory growth and sets an execution budget of 4,096 fuel units. The optional animation callback can run twice, including at a negative shutter offset. Set absolute transforms there. Avoid incremental updates or game logic with side effects.

### Reuse and clean up

- `light.apply({ preset: 'blue', quality: 'economy', program: null })` selects static controls. A supplied program takes precedence over static `values`. Pass the matching scene preset and program together when changing both.
- `light.surface(material)` opts an `R.Standard` material into the map controls and filtered shadows. `{ amber: true }` assumes a uniformly scaled sphere. Other meshes need an appropriate thickness model.
- `light.reflect(mesh, height)` sets a horizontal mirror at a world-space Y coordinate. For a local XY surface use `light.reflect(mesh, new R.Plane(new R.Vec3(0, 0, 1), 0))`. The plane follows the mesh, including rotation and non-uniform scale. Use one mirror and give it a dedicated standard material.
- `light.focusAt(node)` sets and returns the depth along the current viewing axis at the node origin. Pass a world-space `R.Vec3` for a particular hit point. Repeat after moving the camera to keep following a subject. Behind-camera targets fail without changing the last valid focus. To set numeric depth directly, call `light.apply({ focusDistance: 4 })`. Raise the `focus` channel to see it.
- `light.apply({ shutterSeconds: 1 / 48 })` chooses the interval between two absolute animation samples. The default is 0.181 s. Zero turns off motion blur. Without an animation callback, positive intervals use the last rendered pose. `blur` controls the fraction of that movement to show.
- `light.track(root)` registers the triangle meshes currently under that object. The renderer stores previous transforms and uses 64 additional bytes per reserved instance. For fixed topology and packed Float32 positions, `light.track(root, { vertices: true })` adds 12 bytes per vertex. This can follow CPU skinning or morphs when the animation callback updates the position attribute and sets `needsUpdate`. Keep vertex and instance identities stable across samples. Set `motionBudget` in bytes at creation to override the 64 MiB limit on these extra arrays. A group that would exceed the limit is rejected in full. Use `light.untrack(root)` before replacing meshes, changing their topology or reordering instances. Call `light.refresh()` after adding geometry.
- The filter reconstructs short trails from nearby opaque pixels using 16 by 16 velocity tiles. It stores displacement at one eighth of a pixel and limits tracked motion to 15.5 pixels. Overlapping trajectories, transparent materials, GPU-only deformation and particles need a different exposure method. `light.stats().memory.motionBytes` counts the history arrays. Render targets are accounted for separately.
- `light.compare(id, 0.5)` selects one control. Render the scene once, then call `compare` with the same ID and a new fraction to reveal either side. A third argument of `true` shows the amplified difference. Call `light.compare(null)` and render to return to a single view.
- Call `light.resize(width, height, devicePixelRatio)` when the viewport changes. CSS controls layout. The renderer sets its internal pixel ratio to one and sizes the drawing buffer itself.
- `light.dispose()` releases the light rig, its targets, sky and shader hooks. The caller still owns the original mesh geometries, materials, map textures and renderer. Dispose those separately. The pipeline controls the scene background, fog, shadows and drawing buffer while active. On graphics context restoration, the next draw rebuilds the filtered environment and frame targets. An unsaved draft and camera pose remain in place.

## Budget by device

| Budget | Economy | Balanced | Cinema |
| --- | ---: | ---: | ---: |
| Maximum primary pixels | 960,000 | 2,100,000 | 3,350,000 |
| Environment filter samples per pixel | 32 | 64 | 96 |
| Width of a filtered band | 192 | 320 | 512 |
| Requested shadow edge | 768 | 1,536 | 3,072 |
| Filtered shadow comparisons | 8 | 20 | 32 |
| Air steps | 8 | 16 | 32 |
| Contact samples | 6 | 10 | 18 |
| Shared lens samples | 6 | 10 | 18 |
| Mirror width and height | 36% | 58% | 90% |
| Maximum dust points per view | 200 | 560 | 1,200 |

Economy starts automatically on a narrow phone viewport unless the address specifies a quality. Balanced and Cinema can multisample the main colour pass up to 1.65 million pixels if supported. Above that size the renderer relies on the higher pixel count. Some devices expose only a subset of renderable texture formats.

The preview passes the real device pixel ratio into `light.resize`. Economy and Balanced request up to twice the CSS size. Cinema can request three times that size. The limits above and a 4,096-pixel edge cap still apply. During animation, call `light.observe(intervalMs)` after each render and `light.pause()` while idle. Balanced uses `DisplayQuality` to reduce shadow resolution first, then sample counts and buffer size under sustained pressure. It keeps a depth map for light shafts. Comparison locks the tier until playback resumes.

Open **Details** after playing for several seconds. The interface displays recent medians for browser frame intervals, CPU command submission and completed graphics timer queries. A browser without an available timer reports no GPU figure. The figures cover different parts of the pipeline and cannot be added to compute a frame budget. Resizing, the first shader compilation and unrelated device load can all affect a short sample.

Memory is an estimate based on unique geometry arrays, source pixels and target dimensions. It includes the renderer’s WebAssembly workspace, one shared 65,536-byte material workspace, synthetic panorama, filtered atlas, colour, depth, shadow and multisample buffers. It excludes driver overhead, ordinary material mipmaps, implicit environment conversions, browser presentation surfaces, compiler allocations and system memory. Switching comparison mode, resizing or changing quality releases and rebuilds the target set. Some targets are created only after the effect first runs. Disabling an effect can save computation before any memory is returned.

## Independent material comparison

The optional Godot check uses four meshes, three directional sources, an ambient term and a 768 × 512 perspective camera. Both sides receive the same positions, indices, normals, tangents, UV coordinates, colour bytes, normal maps and packed roughness. Godot reverses triangle order for its front-face convention. Its light energy is scaled for its diffuse convention. The browser uses Veyra’s WebGL 2 renderer with a custom `R.Standard` surface. Its tangent frame is reconstructed from texture and position derivatives. Godot reads the mesh tangents directly. Godot uses its built-in `StandardMaterial3D` and a `SubViewport`. No image from one renderer is used as input to the other.

Each engine renders the same five conditions. Both perform one full warm-up round followed by a recorded round, ten frames per condition. A reference run on Apple Silicon used Chromium 147 and the mobile renderer in Godot 4.8. The counts below are pixels whose largest absolute RGB channel change reached at least 5 levels out of 255 compared with that renderer’s own full material.

| Change | Veyra WebGL 2 | Godot |
| --- | ---: | ---: |
| Remove procedural colour | 124,224 | 125,679 |
| Remove the normal map | 19,644 | 29,315 |
| Replace mapped roughness with a constant | 33,232 | 34,766 |
| Restore the original material | 0 | 0 |

Each side reproduced its own starting image exactly. Across the two full-material images, the mean absolute difference was 3.456 levels per colour channel on 128,108 foreground pixels. The 99th percentile of the largest channel error per pixel was 27. The peak was 130. The test excludes pixels that match each renderer’s own flat background in both images.

This comparison checks the transfer of surface data and the direction of visible changes on one fixture. Differences in rasterization, sampling, specular response, light units and display conversion remain. It does not rank engine speed, assess artistic quality, compare the whole observatory or establish pixel parity on other machines.

## Reproduce the checks

Browser checks create a new folder under `.tmp` and print its path. They require local Playwright browser binaries. If you supply `--out`, choose an unused directory. The Godot check uses a local graphical renderer and may briefly open a small window. Supply the executable with `--godot` if it is not on the search path.

```sh
node tools/lighting-kernel.mjs --check
node --test tests/lighting.test.mjs
node tools/lighting-resources.mjs
node web/lighting/build.mjs
node tools/lighting-browser.mjs --screens --captures
node tools/lighting-browser.mjs --engine webkit
node tools/lighting-browser.mjs --engine firefox
node tools/lighting-godot.mjs --out .tmp/light-control --godot godot
node tools/lighting-frames.mjs --out .tmp/light-pairs --width 1200 --height 760 --format webp
node tools/lighting-frames.mjs --out .tmp/light-hero --width 1600 --height 900 --format webp --hero
```

The browser test opens the bundled file directly, blocks external requests, exercises the live editor and reads the WebGL framebuffer. It intercepts clipboard writes inside the test page and checks the fallback when the clipboard is unavailable. It also exercises context recovery where supported and checks a simulated double-density display. It verifies all effects, a byte-identical return after moving the divider, keyboard controls, responsive layouts and automated accessibility checks. A synthetic mobile viewport remains a desktop browser test. Real phones need separate checks for heat, memory pressure, touch gestures and display quality.

The resource test runs the integration example above in a local browser. It recreates the lighting pipeline, switches presets, checks host resource counters after disposal and closes the renderer. To rebuild the embedded WebAssembly scan-line kernel after editing `packages/engine/lighting/fields.vey`, run `node tools/lighting-kernel.mjs`. The `--check` mode compiles the source, runs its tests and verifies the generated bytes.

Frame exports use an unchanged camera, an absolute time and the same scene on both sides. By default the selected effect is at 1 on one side and 0 on the other. The index records file hashes, render dimensions and pixel changes measured before image encoding. Choose `--amount 0.7`, `--time 2.5`, `--preset blue` or `--only normal,roughness` to narrow a comparison. Choose PNG for lossless delivery.

## Implementation references

- [Khronos material conventions](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#materials) describe channel packing and tangent-space normals. [Filament’s lighting notes](https://google.github.io/filament/main/filament.html) explain image-based lighting and roughness-dependent filtering.
- [Unity screen-space ambient occlusion](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.0/manual/post-processing-ssao.html) and [Unreal volumetric fog](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-fog-in-unreal-engine) provide background on the trade-offs. The lab uses a reduced-resolution screen-space pass shared by two effects.
- [NVIDIA subsurface scattering](https://developer.nvidia.com/gpugems/gpugems/part-iii-materials/chapter-16-real-time-approximations-subsurface-scattering) and [motion blur](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-27-motion-blur-post-processing-effect) discuss families of real-time approximations.
- [Oblique View Frustum Depth Projection and Clipping](https://terathon.com/lengyel/Lengyel-Oblique.pdf) describes the near-plane change used for a mirror. The implementation accounts for camera roll and a cropped view.
- [MDN graphics timer queries](https://developer.mozilla.org/en-US/docs/Web/API/EXT_disjoint_timer_query) explains why timing support depends on the browser and invalid samples must be discarded.

## Bake a static lightmap

Use `bakeLightmap(options)` from `@veyra-lang/engine/lightmap` for a synchronous result, or `planLightmap(options)` to spread the ray work over multiple frames. Supply world-space triangle surfaces. Array coordinates and indices are immutable during a bake. Each receiver needs its own non-overlapping region in one UV atlas. Objects without UVs still cast shadows and contribute indirect light.

```js
import { planLightmap } from '@veyra-lang/engine/lightmap'
import { Flat } from '@veyra-lang/engine/render'

const task = planLightmap({
  surfaces: [
    { positions: floorPositions, indices: floorIndices, uv: floorAtlasUV,
      color: [.8, .8, .8] },
    { positions: wallTriangles, color: [.95, .2, .1] },
  ],
  width: 192, height: 192, direction: [1, 3, 0], samples: 32,
  bounces: 1, denoise: 1, padding: 2,
})
function frame() {
  if (task.step(256) === 'pending') requestAnimationFrame(frame)
  else if (task.result) floor.material = new Flat({ map: task.result.texture })
}
frame()
```

The direction points towards the sun. The solver casts visibility rays against an indexed triangle surface. With one bounce, a cosine-weighted hemisphere samples the sky and nearby diffuse reflectors, including their own emission and direct sun visibility. With zero bounces it uses direct light and receiver emission only. There are no glossy paths, moving occluders or further bounces. Rebuild the map after changing lights, geometry or colours. Use a diffuse receiver with the atlas as its primary UV for display. The texture contains colour and lighting together, so avoid applying the same light twice.

The linear and direct RGB arrays retain one triplet per texel. The display texture is encoded in sRGB. Release it with `texture.dispose()`. A pending plan can be cancelled and exposes `progress` between zero and one. Initial rasterization, building the index and final filtering run synchronously. Width and height are at most 1,024 each. Samples are limited to 512 per texel and 67,108,864 per atlas. Padding is 0–16 texels and indirect-only filtering uses a radius of 0–4. Neither fixes a bad unwrap.

## Multi-sample exposure

For an offline still, `@veyra-lang/engine/optics` works with the WebGPU and WebGL 2 paths of `openRenderer`. Stop the render loop for the duration of the exposure. Use a perspective camera with unscaled axes. A pinhole sample is the default lens. Raise the radius in scene units to blur surfaces on either side of the selected plane.

```js
import { captureExposure, focusDepth } from '@veyra-lang/engine/optics'

const image = await captureExposure(view, scene, camera, {
  focusDistance: focusDepth(camera, subject),
  lensRadius: 0.1,
  samples: 32,
})
```

Every sample gets a separate eye and off-axis projection. This is a [thin-lens model](https://pbr-book.org/4ed/Cameras_and_Film/Projective_Camera_Models). Geometry can be revealed through the aperture. Output is an opaque, top-left, sRGB RGBA8 buffer. The integration decodes display samples to linear light, averages them, then encodes once. It cannot recover highlights clipped before readback. Exposure is deliberately more expensive than the interactive depth filter.

For a moving shutter, pass `seconds`, positive `shutterSeconds` and a `pose(time)` function that sets absolute scene transforms. Times may be sampled out of order. After any attempted pose, the function runs again with the reference time, including on error or cancellation. Draw the original scene after completion to restore the view. Supplying an AbortSignal cancels between samples. An in-flight GPU copy must finish first. No partial image is returned on cancellation, renderer change, concurrent use or resize.

Use 1 to 256 samples, with at least two for a nonzero shutter or aperture. The pixel-buffer limit defaults to 192 MiB. Budget 20 bytes per pixel plus 66,048 bytes for conversion tables. These figures exclude GPU surfaces, browser staging buffers, the scene and any canvas used for PNG export. A hard ceiling of 16,777,216 pixels also applies.
