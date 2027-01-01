# Reproduce the engine measurements

Start with the local [comparison](../landscape/README.md). Its “Сравнить на моём устройстве” panel runs two compiled versions in a worker with no network or installation. Select 64, 1,024 or 16,383 finite bodies, start a run and leave the tab visible. It checks the expected identities, all nine hit fields and the state of the sleeping contact scene before showing the medians. Use Download JSON to keep the individual samples. Leaving the page cancels a run. The local results are separate from the recorded Apple M3 Pro tables.

The interactive probe compiles both versions with 16,384 body slots, 12,288 pairs, one joint and 256 events. It uses the captured binding and kernel from `f068e70` in [reference](reference), checked against two pinned source digests at build time. Each run calibrates the number of repetitions and rotates the variants through 21 rounds. Precomputed geometry, instance creation and index creation are excluded. The first index build, refresh plus packet, and prepared packet are shown separately. The local probe demonstrates how overhead and timer precision change with scene size. Its capacity and browser environment differ from the Node cases.

## Prepare a reference

Use Node 22.18 or newer. Run all commands below at the root of the engine checkout after `npm ci`. The captured Node results use v25.9.0 on macOS arm64. Nothing in this guide publishes a build. All comparison inputs are deterministic. Keep the measured output in a scratch directory rather than replacing the published snapshot.

```sh
mkdir -p .tmp/scale/base .tmp/results
```

In the supplied source archive the baseline is one directory above the engine root.

```sh
tar -xzf ../baseline-f068e70.tar.gz -C .tmp/scale/base
```

In a Git checkout that contains the reference commit the equivalent command is

```sh
git archive f068e70f545b33e67a5d64c3ee269010c63578bd packages/engine vendor/veyra web/island | tar -x -C .tmp/scale/base
```

A custom baseline directory can be passed to the comparative tools with `--base`. To check the current checkout and build the offline examples, run

```sh
npm run verify
node tools/showcase.mjs
node tools/landscape-browser.mjs .tmp/showcase
```

The final command needs local Chromium and WebKit builds for the pinned Playwright version. The HTML file, images, CSV and example pages work offline. Keep them in the same relative locations. The test follows the report links, compares captured frames, cancels a live run, downloads a complete JSON and recalculates its percentiles.

## Engine-only trials

```sh
node tools/picking-bench.mjs --rounds 21 --out .tmp/results/picking.json
node tools/contact-bench.mjs --rounds 21 --out .tmp/results/contact.json
node tools/ray-study.mjs --rounds 21 --out .tmp/results/rays.json
node tools/pile-study.mjs --rounds 21 --out .tmp/results/pile.json
node tools/sweep-study.mjs --out .tmp/results/sweeps.json
node tools/vehicle-study.mjs --out .tmp/results/vehicle.json
node tools/flow-bench.mjs --rounds 21 --budget 4096 --out .tmp/results/flow.json
node tools/height-bench.mjs --out .tmp/results/height.json
node tools/rooms-study.mjs --out .tmp/results/rooms-load.json
```

## Optional comparisons

The engines below install under a separate scratch prefix. They never enter the application workspace dependencies. The package versions and raw per-round results are recorded in the corresponding JSON. The optional download commands require connectivity.

```sh
npm install --prefix .tmp/scale/reference --no-fund --no-audit --ignore-scripts --save-exact three@0.187.0 three-mesh-bvh@0.9.8 @babylonjs/core@9.40.0 playcanvas@2.25.0 @dimforge/rapier3d-compat@0.21.0 bitecs@0.4.0
node tools/picking-bench.mjs --three --rounds 21 --out .tmp/results/picking-peers.json
node tools/peer-physics.mjs --rounds 21 --out .tmp/results/sensors.json
node tools/ray-study.mjs --rapier --rounds 21 --out .tmp/results/ray-peers.json
node tools/surface-bench.mjs --rounds 21 --out .tmp/results/surface.json
node tools/ecs-bench.mjs --rounds 21 --out .tmp/results/ecs.json
node tools/peer-render.mjs --rounds 20 --out .tmp/results/peers-chromium.json
node tools/peer-render.mjs --rounds 20 --webkit --out .tmp/results/peers-webkit.json
node tools/peer-startup.mjs --rounds 21 --out .tmp/results/startup.json
```

For the Godot trials supply an installed local executable. The recorded comparison used Godot 4.8 stable for macOS. Adjust the path for another host.

```sh
node tools/peer-godot.mjs --godot /path/to/Godot --rounds 21 --repeats 32 --out .tmp/results/godot.json
node tools/peer-grid.mjs --godot /path/to/Godot --rounds 21 --out .tmp/results/godot-grid.json
```

- [TriangleMesh](https://docs.godotengine.org/en/stable/classes/class_trianglemesh.html) receives the same vertices and ray segments. The test records face differences, hit identity, point error and normal angle. One implementation runs in GDScript and the other goes through JavaScript. Time for these interfaces is part of each measurement.
- [AStarGrid2D](https://docs.godotengine.org/en/stable/classes/class_astargrid2d.html) and the Veyra grids receive identical uniform four-neighbour maps. An independent breadth-first search verifies path length and reachability. The indexed Veyra path prepays storage and precomputation for a static map. An edit invalidates the index. Ordinary weighted navigation and scheduled flow fields remain separate workloads.
- [Rapier scene queries](https://rapier.rs/docs/user_guides/javascript/scene_queries/) use the JavaScript compatibility package. The triangle surface comparison separates ray queries from a swept sphere. The rigid-body probe compares a first hit with normal, including conversion to the same nine output lanes. Each implementation has different semantics for rays starting inside solids. The common benchmark starts above the scene, outside all shapes.
- The bitECS comparison uses the same row counts, update operations and membership changes. Recorded timings distinguish a pre-established group from a changing set. All updated component values are checked outside the timer.

## Browser and GPU trials

```sh
node tools/batch-browser.mjs --out .tmp/results/batch.json
node tools/device-browser.mjs --require-webgpu --out .tmp/results/device.json
node tools/beacon-browser.mjs --out .tmp/results/beacon.json
node tools/beacon-bench.mjs --rounds 21 --out .tmp/results/harbour.json
node tools/beacon-bench.mjs --webkit --rounds 21 --out .tmp/results/harbour-webkit.json
node tools/occlusion-browser.mjs --rounds 21 --require-webgpu --out .tmp/results/occlusion.json
node tools/render-streams-test.mjs --out .tmp/results/graph.json
node tools/particles-browser.mjs --require-webgpu --out .tmp/results/particles.json
node tools/particle-bench.mjs --rounds 21 --out .tmp/results/stream.json
node tools/fbx-study.mjs --fetch --out .tmp/results/fbx.json
```

The FBX command verifies pinned source and test-fixture hashes before comparing the bundled converter with the native ufbx implementation. It needs a C compiler. The 12 files exercise separate features. They cannot establish compatibility with every exporter.

Each of the following scripts also accepts `--out FILE`. The test harness writes to new scratch paths and uses no player credentials.

| Area | Scripts under `tools/` | What is exercised |
| --- | --- | --- |
| Rules and replays | `composer-browser.mjs`, `turns-browser.mjs`, `bindings-browser.mjs` | Visual thresholds, retiming, recorded victory, key remapping, keyboard-only turn mode and automatic fallback |
| Drawing and effects | `lab-browser.mjs`, `maker-browser.mjs`, `garden-browser.mjs`, `splats-browser.mjs` | Resource lifecycle, controls, editing, image readback, import and export |
| Projects | `nesting-browser.mjs`, `pair-browser.mjs`, `menu-browser.mjs`, `fbx-browser.mjs` | Overrides, conflict handling, game menu export, models and clips |
| Multiplayer | `rooms-browser.mjs` | A practice worker and a local server with connected clients |
| Numerical parity | `rays-browser.mjs`, `spatial-browser.mjs` | Moving composite shapes in three runtimes, rendered PCM in memory |
| Shared puzzle | `mosaic-browser.mjs` | All seven levels, pointer movements, keyboard controls, 15 screen sizes and DOM fallback |

## Interpreting the tables

[The aggregator](summary.mjs) pools raw timings from three independent processes where a three-run series is available. Run each of those experiments three times in separate processes, using different output files. Keep large browser builds, the release suite and other heavy workloads out of performance runs. The medians and nearest-rank p95 come from all 63 observations per measured path. Individual process medians are retained. A ratio uses the quotient of pooled medians. The p95 switch compares the two p95 values independently. A maximum, a mean and a display FPS are different quantities.

The historical snapshots in `earlier-layout` and `earlier-physics` are retained for auditing. The tables read the current `contact-a.json` through `contact-c.json`. `picking.json` and `contact.json` hold earlier single runs. Replaying the application on a different machine can change timings and even the relative order of implementations.

- **Picking.** The same set of deterministic rays, all hits, both triangle windings on the terrain. Veyra uses the complete public hit API, including sorting. Both implementations must return identical face and instance IDs, material slots, points, distances, normals and UVs. Three.js and its extension use independent meshes with the same typed input arrays, an indirect BVH to preserve face numbers and a tolerance of 0.000001 for floating-point attributes. Cala Luma is the engine's actual editable terrain and static village, without water, camera setup or a rendered frame. Its comparison only covers Veyra. No results of other engines are inferred from this one.
- **Timing.** Runs alternate in the same process. A batch repeats a fixed ray packet enough times for timer resolution. Report medians and nearest-rank p95 of batch means, in milliseconds per query. `gainP05` is the fifth percentile of the same-round ratios, not a confidence interval. The tree timings are separate repeated builds on geometry with prepared bounds. `indexBytes` counts allocated typed buffers retained by the spatial index, excluding source meshes, sort scratch and the host. Include construction when estimating break-even for short sessions. Frequently changing geometry can use linear queries.
- **Contacts.** Each batch performs 256 public `touching` calls. Cases cover all hits, all misses, alternating pairs, and one complete step plus mixed gameplay queries. The fixture uses an inert floor and resting balls. Contact lists still cost more in a dense collision pile. The two worlds have identical complete state hashes outside the timer. Run `node tools/physics3-bench.mjs` for the separate awake-body workload.
- **Flow fields.** Seed 7, 25 percent walls, alternating one and two destinations. The weighted case also randomizes traversal costs. Complete cost and direction arrays and state hashes must match the original. The final step includes publication. Report total processing separately from the maximum uninterrupted slice per flood. A game waiting a frame between slices will get the new result later. There is no claim of a proportional reduction in total CPU work.
- **Rendering.** Batch test uses 4,096 opaque boxes, four materials, mirrored transforms, 512 by 512 pixels and 49,152 triangles. Both paths are in the same renderer. The timer includes a synchronous one-pixel readback after each render, excluding simulation, browser compositing and presentation. Full-buffer comparison happens before timing and after edits. The fourfold slowdown is Chromium CPU emulation. Timer quantization can round fast CPU-only samples to zero.
- **Cross-engine rendering.** WebGL 2 with a 512 × 512 drawing buffer and no MSAA. Draw 4,096 unlit cubes through each engine's native mesh path or four explicitly prepared hardware-instanced draws. Both Veyra revisions already provide explicit instancing. Geometry has positive scale, with four materials. The camera and all matrices are static. Verify all 262,144 RGB pixels against an independently constructed image and count calls at the WebGL interface before and after timing. Rotate the order of ten pages, discard two frames on refocus and average twelve frames with one pixel of synchronous readback per frame. The median and p95 describe those packet means. Browser scheduling and GPU synchronization can limit resolution. Frameworks differ in render queues, culling and default scene processing. The experiment only covers this path. The one recorded startup duration excludes script download and is unsuitable for a startup ranking.
- **Overlaps.** Compare 256 static spherical sensors paired with 256 dynamic spheres at zero gravity. A query reads 128 overlaps and 128 misses. The moving case also switches all sphere positions and advances the simulation each iteration. All pairs are checked individually outside timing and counted inside. Rapier and Veyra use their public JS interfaces. This does not compare general rigid-body simulation or contact response.
- **Device.** Separate canvases compare geometry, seven material maps, RGBA vertex colours, blending, multiple material slots, masks and overrides. A render hook then exercises a complete fallback. Shadows, multisample resize and distant depth use separate fixtures. WebKit can exercise the GL fallback when WebGPU is unavailable.
- **Harbour.** The local file runs with reduced motion. The comparison locks the camera and simulation. It includes scene and shadow draws. The CPU-only figure shown in the page is a short interactive sample. Use the controlled batch test for timing. Pixel counts compare full RGB readbacks, with the largest difference on any one 8-bit channel. Culling acts on a whole batch, so it can increase submitted triangle counts even as draw calls fall.

## What the extra tests measure

- **Active rigid bodies.** `tools/pile-study.mjs` captures one awake scene after 240 reference ticks. A different trajectory during the initial fall would invalidate comparison of a chaotic pile. Each timed interval starts from that snapshot and advances eight steps with four substeps. Restores are outside timing. All public globals and every array are compared at every step. Only the removal of a stale contact flag on an empty pair is accepted. The corrected slots are recorded under `retired`. Each kernel must repeat its own final hash and stay within its contact budget. The 200-body case can be slower than the baseline. The full solver does not inherit the speedup of a contact query.
- **Finite body queries.** The same 512 normalized rays visit a known grid of spheres, capsules and rotated boxes, with 384 expected hits. The old and current scalar APIs produce hits with nine output lanes. The indexed scalar and packed implementations must exactly reproduce the new full search. The baseline and Rapier must hit the expected body with peak attribute discrepancy below 0.001. The packed runner reuses a Float32 output. `refreshScan` also copies the poses and recomputes the bounds on an unchanged scene. Initial creation and the approximate number of single queries that amortize an index use separate samples. The memory column counts the query module's fixed Wasm allocation. It excludes the live physics world and the temporary sort. The moving fixture is a separate 96-frame correctness test.
- **Analytical projection.** [The circle reference](ray-cases.mjs) contains 3,084 rays at 6 distances. False positives, missed hits and correct IDs with incorrect points or normals are separate counts. All coordinates use representable inputs. Numerical improvements do not recover precision already lost when a transform was stored in f32.
- **Fast translation.** [The contact reference](collision-cases.mjs) checks 2,880 direct paths, 8,000 oblique hits and 8,000 oblique misses for boxes and capsules. A centre crossing is distinct from a missing contact event. The linear sweep does not guarantee collision detection for extreme rotations. The vehicle study checks replay identity, spring load and stopping distance with four grip values and three tick frequencies. A car that never stops within the test window has no reported stopping distance.
- **Particle compute.** Four updates per sample. The graph includes the cost of waiting for the GPU. Results separate host WebAssembly, ordinary GPU submission, persistent GPU storage, position download and full-output download. Drawing is outside these measurements. The separate particle browser test checks position and velocity drift, integer ages, selective reads, device fallback and the rendered result. Small pools can run faster on the CPU.
- **Occlusion and frame resources.** Occluders are explicitly supplied solids. The empty view exposes culling overhead. Image checks exercise both blocked and visible cases. The render graph counts the logical RGBA texture footprints implied by the schedule. Its memory saving is a model of reusable targets, excluding driver alignment, depth storage and browser memory.
- **Multiplayer.** The server benchmark runs complete match inputs and simulates all rooms at a target 60 Hz, including packing and state checks. It excludes transport and rendering. Replays must verify after the timer. This is insufficient to predict concurrent players over the Internet.
- **Startup.** [Shift](../../examples/mosaic/README.md) runs the same WebAssembly puzzle through five small single-file applications. The only changed components are the graphics adapter, engine libraries, renderer label and credits. Babylon uses direct module imports. All packages are bundled by esbuild. File sizes include inline scripts, notices and fonts. The gzip size is hypothetical for transport. Timings use a new page context in an already running browser and include local parsing, Wasm setup, creation of 4,096 boxes, the first WebGL 2 draw and a synchronous pixel read. They exclude launching the browser, downloading the game and waiting for display presentation or fonts. Each environment first plays every level, comparing all 262,144 RGB pixels at each of 42 board states. Subsequent rounds rotate the file order and verify the starting board. Chromium starts in offline mode. WebKit uses local file navigation with all HTTP and HTTPS requests blocked. A network request or socket fails the test. Compare the exact packages here. A project with imported assets or different plugins will have a different footprint.

## Module packaging

```sh
node tools/modules-study.mjs --rounds 21 --out .tmp/results/modules.json
node --test tests/module-blocks.test.mjs
```

The test rebuilds the former representation of the **same** compiled modules. Previously they were Base64 strings with a separate DEFLATE pass for each particle capacity. The current representation uses independent [LZ4 blocks](https://github.com/lz4/lz4/blob/dev/doc/lz4_Block_format.md), with the first member of a family acting as a dictionary for its variants. The build-time encoder discards compression when it would increase the size. The runtime uses [Uint8Array.fromBase64](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Uint8Array/fromBase64) where available and a bounded byte loop elsewhere. The compiler and full game source stay outside the player.

The optional `--before PATH` checks an existing copy of the pre-packaging `packages/engine` directory byte for byte. This is a same-kernel check. The original f068e70 revision predates some of the modules. For independent interoperability checks add `--lz4-prefix PATH` pointing at a local liblz4 installation with include and lib directories. The small [C oracle](../../tools/lib/verify-lz4.c) decodes the generated block in liblz4 and encodes its own block for the JavaScript reader. The archived run used liblz4 1.10.0. The system library is optional and is never shipped with a game.

[modules.json](modules.json) compares the JSON size of the program definitions alone, including keys, delimiters and Base64. It excludes host code, the decoder and assets. The timing loop measures decoding only, in microseconds, and verifies output against the original outside timing. Results for the complete puzzle, with the common decoder and fonts included, are in [startup.json](startup.json). [startup-original.json](startup-original.json) preserves the earlier experiment before constructor pruning and module packing. Each contains a new measurement of the same baseline executable to show run-to-run variation.

## Native projects

Run these tests in new output directories. The [ports guide](../../manual/ports.md) describes the supported game types. Desktop, simulator and GPU dependencies are optional for web development.

```sh
node tools/ports-test.mjs --out .tmp/ports-local --macos --zig /path/to/zig
node tools/native-study.mjs .tmp/ports-local --out .tmp/results/native.json
node tools/studio-stage-native-test.mjs --metal --results=.tmp/results/metal.json
node tools/vulkan-shaders.mjs --check
node tools/vulkan-study.mjs --include /path/to/include --library /path/to/lib --rounds 21 --runs 3 --out .tmp/results/vulkan.json
```

Use Apple developer tools for Mac executables and Metal. Zig 0.17.1 was used for Linux and Windows cross-compilation. The desktop suite emits six examples for five targets. On each matching Linux or Windows environment, run `python3 /path/to/tools/native-replay.py linux-arm64 --out linux-arm64.json` from the directory containing `evidence.json`, selecting the actual target. The replay script supports `--qemu`, `--loader` with `--lib` and `--wine`. The [native study](../../tools/native-study.mjs) joins the optional execution records with the binary and frame digests. The captured records identify their execution environments. Tested were macOS arm64, Linux arm64 and Linux x64 using translation, plus Windows x64 via Wine. The Windows arm64 binary passed structural checks only. Headless replays do not test every system window, controller or audio driver.

The [Vulkan project](../../packages/studio/ports/vulkan/README.md) is an optional C11 Stage backend. To link directly to [MoltenVK](https://github.com/KhronosGroup/MoltenVK), give its library directory and add `--molten`. Use the standard Vulkan loader with `--validation` instead for the validation layers. `--smoke --rounds 5 --runs 1 --sanitizer` checks a reduced workload with the host sanitizers. `--lifetime` on macOS probes repeated creation and destruction. The memory floor after the first close stayed above the initial baseline. Stable later observations are not proof that no allocations remain.

The primary run uses four scenes, three resolutions, three processes and 21 paired CPU and GPU renderings per process. Each GPU time includes completion and the entire CPU-visible readback. Simulation, opening the renderer, display presentation and screenshot encoding are excluded. [Raw timing](vulkan.json), [separate run under load](vulkan-parallel.json), [hardware validation](vulkan-validation.json) and [SwiftShader validation](vulkan-swift.json) have different conditions. The validation layer reported a portability extension warning on MoltenVK. Consult [the portability specification](https://docs.vulkan.org/refpages/latest/refpages/source/VK_KHR_portability_enumeration.html). Image differences are measured with thresholds and inspectable frame pairs. GPU output is not asserted to be bit-identical to the software renderer.

## Mobile checks

```sh
node tools/ports-test.mjs --simulator --out .tmp/ios-local
node tools/ports-ios-test.mjs --root .tmp/ios-local --out .tmp/ios-record
node tools/ports-abi-test.mjs --out .tmp/abi-local --jdk /path/to/jdk17 --android-api /path/to/android.jar
```

The iOS runner uses its own temporary simulator. Set `--device` to a CoreSimulator device identifier and optionally `--runtime`. The archived results cover iPhone 17, iPhone SE (third generation) and iPad mini (A17 Pro) on iOS Simulator 26.2. There are 18 native replay results and 18 starts of web projects. The resize example uses one specific scene, orientation and layout. Its screen coverage is not a frame-rate test.

The Android paths check native and web exports separately. `tools/android-local.mjs` takes `--root`, `--out`, `--jdk`, `--android-api`, `--aapt2`, `--d8`, `--sysroot`, `--zig` and `--apksig-jar`. These inputs are local developer tool paths. The native builds use API 26 sysroot stubs with an API 36 platform jar. Each package receives a temporary debug signature. No user keystore is used. `tools/android-framework.mjs` additionally takes the exported projects, built packages and local [Robolectric](https://robolectric.org/getting-started/) dependencies through `--root`, `--packages`, `--jdk`, `--jars` and `--out`. It executes generated Activities with Android API 35 on a host JVM. The JNI library for that test is compiled for the host. APK installation, DEX execution in Android and physical-device rendering have not been verified. The mobile archive excludes local toolchains and signing material.

## Release checks

```sh
npm run verify -- release > .tmp/results/release.log 2>&1
node tools/verification.mjs --log .tmp/results/release.log --out .tmp/results/checks.json
```

The export keeps subcommand names, test files, elapsed durations and outcomes. It rejects incomplete runs, missing checked files and skipped unit tests and strips local addresses and temporary paths. Follow the platform checks above separately when the corresponding SDK is available. The full release suite does not install, publish or sign store releases.

## Focus and motion in the lighting pipeline

Run `node tools/optics-browser.mjs --out .tmp/results/optics.json`. The tool prints its PNG directory. The geometry fixtures render through WebGL 2 without antialiasing on the economy preset. The [checks](../../tests/optics-results.mjs) compare measured properties across resolutions and devices. They do not depend on exact pixel hashes.

- [Focus](optics/near.png) and [reversed focus](optics/far.png) use the same off-axis targets at depths 4 and 10. Contrast is the mean absolute red-channel difference between horizontal neighbours in a fixed box. In two strips outside each focused target, compare the background to [the unfiltered frame](optics/sharp.png). The changed count uses a difference greater than three 8-bit red levels.
- [Reflection](optics/mirror1.png) checks a red body against the analytically projected centre of its virtual image at three camera poses. This nearest-pixel test verifies visibility at the expected position. It does not measure a fitted centroid. Remove the green body behind the plane and check for any frame change above three RGB levels. The CPU tests independently compare the projected points, including asymmetric frusta.
- Compare [the still](optics/mesh-still.png) and [the moving part](optics/mesh-moving.png). Count pixels in the left-hand strip that brightened or darkened by over six red levels. All modes reproduce both edges of the smear. A second static part stays sharp. The additional 477 × 237 test exercises a partial velocity tile, hide, detach, restore, zero count and per-frame transforms supplied by the application. Counters are inspected after releasing six fixtures and then the renderer.

[The before file](optics-before.json), [original edge](optics/before-near.png) and [short trail](optics/before-mesh-moving.png) refer to an intermediate version of these new tests before the edge and velocity-tile changes. They are separate from the historical `f068e70` speed comparisons. [The resulting measurements](optics.json) include the additional resource and state checks. The tests do not claim exact motion through occlusion or exact bokeh at every contour.

## Lens quality and photo mode

The archived [release run](verification.json) was started before the final optics changes. Reproduce the checks for this increment using the commands below. The latest release script includes the new browser tests as well.

```sh
node tools/lens-study.mjs --out .tmp/results/lens.json
node tools/exposure-browser.mjs --out .tmp/results/exposure.json
node tools/photo-browser.mjs --out .tmp/results/photo.json
node tools/lighting-resources.mjs
node tools/beacon-browser.mjs
```

- [Sample quality](lens.json) compares two paired spiral patterns with precomputed aperture positions. The latter minimise a weighted combination of quadratic and quartic error in a circular aperture's response to stripes, with a fixed centre and mean squared radius of one half. `node tools/lens-study.mjs --generate` refits the coordinate tables offline. Eight sample counts use these tables. Other counts fall back to the paired spiral. The evaluation uses a separate grid of 181 directions and 40 frequencies (cycles per unit radius) and compares complex amplitudes to numerical integration on the unit disk. Lower is better. The maximum over the grid decreases at all eight counts. P95 can increase, for example at 48 compared with the original spiral. This measures the sampling pattern, excluding renderer errors and camera motion. See [sampling theory](https://pbr-book.org/4ed/Sampling_and_Reconstruction/Sampling_Theory).
- [Exposure checks](exposure.json) run on the available WebGPU and WebGL 2 paths. A blocked mark becomes visible through a finite aperture. A moving green rectangle covers more pixels with a shutter interval than at rest. Interruption must restore its pose. A single pinhole exposure matches the native capture.
- [Photo mode](photo.json) verifies the two exported PNGs, touch focus, keyboard control, cancellation, restart and layout at 12 sizes in both engines. Zero aperture must reproduce every red-channel byte. The API, limits and return format are in the [camera guide](../../manual/lighting.md#multi-sample-exposure).
