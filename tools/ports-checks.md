# Platform integration and release checks

The [export guide](../manual/ports.md) covers playing and building a game. This reference is for people integrating a game into another host or maintaining the exporter. Pick the check that answers your question. A website build requires none of the device labs below.

## Start in the repository

Use a fresh checkout with Node.js 22.18 or newer. Run from the repository root in a POSIX shell. Install the project dependencies and rebuild the Studio templates first. If you have already run the recorded example in the guide, keep its `my-games` directory and skip creating it again.

```sh
npm ci
npm run build:studio
mkdir -p .tmp
node tools/ports-fixtures.mjs my-games
```

Each export and test report needs a fresh destination. If you choose a different name, change the matching input directory in subsequent commands. Rebuild the templates after changing the player.

The six fixtures are Orchard, Crossing, Midnight, Tidepost, Prism and Five sparks. Each JSON file contains a starting project, controls and expected final observations. You can also use an unpacked Studio folder.

The folder reader uses the current editable files. For a stage it loads `scene.json`, `rules.vey` and the referenced files under `assets`. For a board it loads `game.json`, `rules.vey`, its declared `modules` and sprites. It never uses an old HTML page, compiled Wasm or generated C as the source for a new build. If a compact `recording.json` exists, the builder applies its commands to the edited game and checks the final state. A mismatch stops the export before it publishes a new folder. Hand the full ZIP to an agent, including any regression recording.

## Inspect a local build

The following example targets the browser and the current desktop. Check the compiler and run the plan before building.

```sh
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs doctor --json
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs plan my-games/sparks.json --target web,desktop --json
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs build my-games/sparks.json --target web,desktop --out build-01
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs check build-01 --json
```

The `desktop` shorthand targets this computer. `all` includes the Mac app and expects macOS, Apple development tools and Zig. Steam is included only with a depot configuration. Use `--recording take.json` for a separate take, `--size` to favour smaller native binaries and `--app-id com.example.mygame` for a stable mobile identity. Without an explicit identifier, the default is derived from the project title. Rename a project with an explicit identifier if you want to keep its identity.

The plan validates the project and any recording. The doctor command reports local tools and output capabilities. Both run locally. The inventory check compares file names, sizes and SHA-256 digests and repeats the Steam check where applicable. Run it before opening generated projects in other tools. Retain the initial manifest separately for an independent comparison. A checksum inventory cannot establish the publisher’s identity.

For both Mac architectures, use `--universal` with `--target macos` on a Mac. An exported ZIP can build and check that application offline.

```sh
node ports/cli.mjs build . --target macos --universal --out universal
node ports/cli.mjs check universal
```

Return to the checkout for the remaining examples unless a section specifies a ZIP.

## Choose a target

| Target                     | Result                                                                                                      | Additional tools and runtime                                                                                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `web`                      | `web/index.html`, icons, manifest and offline service worker                                                | Open the file directly for local play. Serve the whole directory over HTTPS for installation and offline reopening.                                                      |
| `macos`                    | `macos/Game.app` for the build Mac’s architecture                                                           | Apple developer tools. AppKit draws boards and Metal draws stages. Ad hoc signing is for local use.                                                                      |
| `win32-x64`, `win32-arm64` | A Windows `Game.exe` for each selected CPU                                                                  | Zig for cross-builds, or a GNU-compatible C compiler on the matching host. Uses Windows windowing and GDI.                                                               |
| `linux-x64`, `linux-arm64` | A Linux `Game` executable for each selected CPU                                                             | Zig for cross-builds, or cc locally. The interactive window loads the SDL2 runtime. Headless checks do not need SDL2.                                                    |
| `source`                   | `game.c`, `board.c`, public headers, portable player, artwork and Makefile                                  | C11, system math library and an assembler supporting `.incbin` for the window or capture target.                                                                         |
| `abi`                      | C11 game library, header, local art, host sample, tests and input map                                       | Use a C11 compiler with Make, or CMake 3.20+ to build a shared or static library.                                                                                        |
| `android`                  | Android Studio project. Choose an offline WebView or C11 with JNI.                                          | Android SDK 36, Build Tools 36.0.0, Android Gradle plugin 9.2.1, Gradle 9.4.1 and JDK 17. Minimum Android 8. The native project pins NDK 28.2.13676358 and CMake 3.22.1. |
| `ios`                      | Xcode project with an offline WebKit player or a UIKit host for C11, plus a separate simulator build script | Xcode and an installed simulator runtime. Deployment target iOS 15. Use an Apple development team for device distribution.                                               |
| `unreal`                   | A plugin with an Actor Component, on-demand texture, Blueprint accessors, ID map and C++ host test          | Unreal Engine 5.4+ and the project’s C++ toolchain to build the plugin. The independent host test only needs C and C++.                                                  |
| `steam`                    | Per-platform depots, preview script, upload template and local integrity manifest                           | Supply your own numeric app and depot IDs. SteamCMD, Steamworks access and branch configuration are separate.                                                            |

The browser and default mobile players run the same embedded WebAssembly. Native mobile hosts load a C11 game and its local artwork. The Studio build tools use Node to package artifacts. Finished Windows, Linux and Mac games execute Veyra-generated C11 code and do not load a JavaScript engine. The Windows and Linux players use a portable software renderer with articulated 3D meshes, a depth buffer, directional shadows, sprites, 2D effects and an ASCII status display. Pixel colours, type and shading vary between display backends. Compare simulation observations to test gameplay. Native and Unreal exports require fixed storage and held poses for imported GLB animation. The web target and both WebView hosts retain live animation support.

### Play and verify a recording

Use the project’s controls. The portable desktop player accepts mouse clicks, project action keys, Escape to pause and R to restart unless the game binds that key. The generated player maps pointer coordinates through the fitted board rectangle. `--verify` requires a recording and compares its full recorded observations. `--frame` renders to a new PNG. None of the following commands needs a display server.

On Linux x64, verify the recording and save a frame.

```sh
./build-01/linux-x64/Game --verify
./build-01/linux-x64/Game --frame 30 shot.png
```

On macOS, check the player inside the application bundle.

```sh
./build-01/macos/Game.app/Contents/MacOS/Game --verify
```

For C sources, run `make` and then `./replay`. Run `make portable` followed by `./portable --smoke` for the first frame. Use `make linux` or `make windows` on a matching host. The generated `board.h` defines the frame, action encoding, replay and lifecycle contracts.

The Windows host presents a top-down pixel buffer with [StretchDIBits](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-stretchdibits). Linux uses the [SDL2 event queue](https://wiki.libsdl.org/SDL2/SDL_PollEvent) and [texture upload](https://wiki.libsdl.org/SDL2/SDL_UpdateTexture). The local HTML page can run from disk. For an installed site, [service workers require a secure context](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register). The worker scopes its cache to this game’s directory, so updating one game leaves other games intact.

## Phone host behaviour

A stage combines independent touches for walking and jumping. A side view omits forward and back controls. Boards expose only the actions marked for touch in Studio, preserve quick taps until the next tick and transform portrait directions back to world coordinates. Direct taps work even on boards with no buttons. Losing focus clears held controls. Visibility changes suspend simulation. For the WebView, see the root `input.json`. The native hosts use `profile.json` alongside `art.bin`, including when the same build also contains a web target.

For Android, open the generated project or run `gradle :app:assembleDebug` inside it. In the default build the Activity loads a single local document using [loadDataWithBaseURL](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content#loaddatawithbaseurl) with no Internet permission and no native JavaScript bridge. See [build commands](https://developer.android.com/build/building-cmdline), [toolchain compatibility](https://developer.android.com/build/releases/agp-9-2-0-release-notes) and [signature verification](https://developer.android.com/tools/apksigner).

For iOS, open `Game.xcodeproj` and select the Game target, or run `sh simulator.sh` in a fresh copy. In the default build the app grants [WebKit file access](<https://developer.apple.com/documentation/webkit/wkwebview/loadfileurl(_:allowingreadaccessto:)>) only to its bundled HTML. A [simulator or device](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) is needed for a launch test. The simulator build is not an App Store signature or a device archive.

For a native Android build, use Android Studio’s [CMake integration](https://developer.android.com/studio/projects/gradle-external-native-builds). The APK contains arm64-v8a and x86_64 libraries. The [JNI bridge](https://developer.android.com/ndk/guides/jni-tips) copies the frame into a reusable bitmap. The linker requests [16 KiB page alignment](https://developer.android.com/guide/practices/page-sizes). On iOS, UIKit receives [multiple touches](https://developer.apple.com/documentation/uikit/uiview/ismultipletouchenabled) and [CADisplayLink](https://developer.apple.com/documentation/quartzcore/cadisplaylink) schedules the same fixed-step game.

Both native players use a separate game for **Replay**. **Back** returns to the saved run. Moving to the background pauses and attempts to save a local checkpoint within the history limit. **Reset** starts over. A new project fingerprint invalidates earlier saves. Use a distinct application ID for each game that players should be able to install side by side.

1. Test in portrait and landscape with both three-button navigation and gesture navigation. Rotate while holding an action, return from the background and confirm that no movement remains latched. Try two simultaneous touches in Orchard, then a short tap in Five Sparks.
2. The Android host reserves space around the WebView for the status bar, navigation bar, display cutout and gesture edges. This protects controls placed near the bottom corners. The game has no external navigation history. In WebView mode, Android Back leaves the Activity. In native mode it first closes a replay or pauses a running game. Press it again while paused to exit. See [window insets and system gestures](https://developer.android.com/develop/ui/views/layout/edge-to-edge) and [touch target guidance](https://support.google.com/accessibility/android/answer/7101858?hl=en).

## Integrate a C or C++ game

Use the six recordings from the first example. Build Five sparks for a C host, Unreal and both native phone players.

```sh
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs build my-games/sparks.json --target abi,ios,android,unreal --mobile-runtime native --app-id game.example.fivesparks --out native-demo
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs check native-demo
make -C native-demo/abi test
sh native-demo/unreal/Tests/run.sh
```

The two tests must agree on tick 145 and the final frame. The first builds a C game and verifies memory limits and independent instances. The second runs the C++ host used by the Unreal component and checks its blue-green-red-alpha texture bytes. To choose another game, replace `sparks.json` with `orchard.json` and use a new output directory.

The Game ABI is the interface between the game and your host. Start with `abi/demo.c`, `abi/veyra_port.h`, `abi/profile.json` and `abi/README.md`. The library exposes the following lifecycle.

1. Call `vgp_defaults`, set a maximum resolution, history length and memory limit, then call `vgp_measure`. The defaults fit a 960 × 640 box, 36,000 input ticks and 64 MiB per game. The budget includes the simulation, art, command log, frame and renderer buffers. Restore needs one extra temporary simulation. Host image copies, allocator overhead, the stack and device surfaces are separate.
2. Open a handle with `vgp_open` and `art.bin`. Give each world its own handle. Separate handles may run concurrently. Serialize calls using the same handle.
3. Pass action bits with `vgp_buttons` and touch events with `vgp_contact`. Use stable IDs. One pointer can act on the game surface alongside multiple held controls. A short tap survives until the next simulation tick. Pass elapsed nanoseconds to `vgp_advance`. A single call consumes at most 100 milliseconds of elapsed time.
4. Read the observations, world nodes, events and shapes from `vgp_read`. Use `vgp_pixels` to borrow a frame or `vgp_copy` for a checked RGBA or BGRA copy. Borrowed pointers expire on the next change to the handle.
5. Call `vgp_pause` when play is interrupted. `vgp_save` records a bounded command stream. For a 120 Hz game, 36,000 ticks cover five minutes. Once the history fills, play continues and saving reports a capacity error. A damaged, incompatible or over-budget checkpoint leaves the current session unchanged. A successful `vgp_load` restores the game paused.
6. Close the handle with `vgp_close`. Use another handle for a replay preview if the player needs to return to a live session.

## Use the simulation in Unreal

Copy the generated `Plugins/VeyraGame` folder to a C++ Unreal project, enable the plugin and rebuild the Editor target. Add the component to an Actor. Its fixed clock advances the generated C simulation, and Blueprint calls supply inputs and read node positions, shapes and observations. The `Bindings.json` file maps project names to indices. The generated README contains a concrete C++ example. Use your own Unreal actors for presentation or put the exported game on a surface.

For a playable panel, add an Image inside a Scale Box in a Widget Blueprint. On Event Tick call **Update Game Texture** on the component. Bind a returned texture to the Image with **Set Brush From Texture** when it first becomes available. The component refreshes the same texture and permits two in-flight transfers. While both buffers are busy, it skips the visual update and keeps the simulation running. Convert the pointer to the visible image’s normalized coordinates, ignoring letterbox margins. Use **Read Event** for effects and sounds. Use **Save Checkpoint**, **Start Replay** and **Is Replay Match** for playback, then **Load Checkpoint** and resume.

Keep the generated Content files next to the plugin so [UnrealBuildTool stages them](https://dev.epicgames.com/documentation/en-us/unreal-engine/integrating-third-party-libraries-into-unreal-engine). The [texture update API](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UTexture2D) supplies pixels on demand. The application still owns its levels, audio, input and platform packaging.

Run `sh Tests/run.sh` inside the Unreal export to check two independent game instances, recorded state and reset through a C++ consumer. That check does not exercise UnrealHeaderTool or the Editor. See [plugin layout](https://dev.epicgames.com/documentation/en-us/unreal-engine/plugins-in-unreal-engine) and [module rules](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules).

## Call the exporter as a library

Save this as `export-sparks.mjs` in the repository root. Start it with the source adapter so the modules resolve to the checked-out compiler and engine.

```js
import { readProject, plan, exportGame, checkExport } from './packages/studio/ports/index.mjs'

const { project, recording } = readProject('my-games/sparks.json')
const options = { recording, target: ['web', 'android', 'ios'], out: 'release-03' }
console.log(plan(project, options))
const built = exportGame(project, options)
console.log(checkExport(options.out), built.artifacts)
```

```sh
node --import ./tools/ports-source.mjs export-sparks.mjs
```

## Prepare local Steam files from a Studio ZIP

This section runs inside the extracted platform ZIP. A game built for both Windows and Linux from a different host needs Zig available on the command path. The example uses test numbers. For your own game use the actual IDs assigned in Steamworks.

Save the following as `steam.json` beside `package.json` in a fresh test project without a Steam configuration.

```json
{
  "appId": 1000,
  "description": "Internal playtest",
  "depots": { "win32-x64": 1001, "linux-x64": 1002 }
}
```

```sh
node ports/cli.mjs build . -t steam --steam steam.json -o playtest
node ports/cli.mjs check playtest
node ports/cli.mjs steam-check playtest/steam --json
```

Inspect `playtest/steam/launch-options.json`. Verify paths from the installation root, test the corresponding local binaries, and assign each depot to the intended package. macOS launches an application bundle. [Steam’s architecture selector](https://partner.steamgames.com/doc/store/application/depots) distinguishes 32-bit and 64-bit packages. Check processor compatibility separately for ARM64 and x86-64.

A successful Veyra check reports `"uploaded":false`. A Steamworks partner can use [SteamPipe](https://partner.steamgames.com/doc/sdk/uploading) to run the preview script in SteamCMD and review the logs and mappings. Keep the upload template separate from automated checks. Its `.vdf.example` suffix helps prevent accidental selection. Its contents can upload data. For an authorized upload, copy the complete verified Steam folder and remove only the `.example` suffix of the upload template in that copy. Check app and depot IDs again before using it. The script leaves branch selection to the publisher. Test an installation on a private branch before selecting a public build. Enter credentials only in the trusted Steam login flow.

## Verify the exporter

Return to the root of the checkout. The next groups exercise the exporter itself. Keep the generated evidence and record which toolchains and devices were actually used.

### Portable C and C++ on Linux or macOS

Use a C11 compiler, C++17 and Make. The first suite tests recordings, native frames, invalid inputs and cleanup of failed builds. The second checks multiple game instances, command history and frame output through the ABI. Use `.tmp/abi-portable` here to keep these results separate from the simulator builds below.

```sh
node tools/ports-test.mjs --out .tmp/portable
node tools/ports-abi-test.mjs --out .tmp/abi-portable
```

For instrumentation, run the first suite with `--sanitizer` to check undefined behaviour, bounds and float-to-integer conversions. Use `--asan` for AddressSanitizer on a supported host. These switches cover the portable player. Check Apple frameworks and cross-built binaries separately. The ABI suite has a separate `--sanitizer` run. Use a fresh destination and omit the JVM for that run.

### Studio downloads and offline browser play

Install the Playwright browser engines used by the checkout. The first two commands exercise both editors. The third additionally builds a desktop executable and stages a local depot with test IDs. It needs the compiler for the current host.

```sh
node tools/ports-archive-test.mjs --out .tmp/studio-exports --all --screens
node tools/ports-archive-test.mjs --out .tmp/studio-native --all --native
node tools/ports-archive-test.mjs --out .tmp/studio-steam --all --native --steam
```

The archive checks modify `rules.vey`, rebuild in an extracted project without installing packages and call a new function from the resulting WebAssembly. They verify the original generated files survived, reject a stale Five sparks recording and check that only a preview script has a live VDF extension. They never invoke SteamCMD.

To check touch controls and offline reopening in Chromium and WebKit, serve the previously generated portable exports through the test harness. It requests a fresh URL after the server stops serving game files.

```sh
node tools/ports-browser.mjs .tmp/portable
node tools/ports-browser.mjs .tmp/portable --webkit
```

### macOS host, cross-builds and Steam

Use a Mac with Apple development tools, the iOS simulator SDK, Zig on the command path and a compiler with the requested sanitizers. This prepares both processor variants of Windows and Linux, a Mac application, a local Steam staging tree and six default simulator builds. The next two commands exercise the Mac build and its local depot copy.

```sh
node tools/ports-test.mjs --out .tmp/full --zig zig --macos --simulator --sanitizer
node tools/ports-cross-test.mjs --root .tmp/full --out .tmp/host-report
node tools/ports-cross-test.mjs --root .tmp/full --out .tmp/depot-report --steam
```

For a foreign executable, take the cross-test script, `evidence.json` and the six corresponding target trees to a compatible machine. For a depot test include the matching Steam folders. The script checks executable hashes before replaying the game and rendering frame 30. A compatible emulator may be selected explicitly, for example with `--target win32-x64 --runner wine`. Record whether a result used an emulator or the target operating system.

### iOS Simulator on macOS

The first command consumes the default iOS builds from `.tmp/full`. The next two produce and test the native equivalents. Install a compatible iOS runtime in Xcode first. The launch tests create temporary simulator devices in their own device set.

```sh
node tools/ports-ios-test.mjs --root .tmp/full --out .tmp/ios-report
node tools/ports-abi-test.mjs --out .tmp/abi --simulator
node tools/ports-ios-test.mjs --root .tmp/abi --out .tmp/native-ios
```

### Android builds on an SDK host

Install the Android components listed in the [export guide](../manual/ports.md) and populate the Gradle cache before running the build-only checks. The first command checks the default Android projects in `.tmp/full`. The second checks the native Android projects in `.tmp/abi`. If you skipped the Apple toolchain, substitute `.tmp/portable` and `.tmp/abi-portable` respectively.

```sh
node tools/ports-android-test.mjs --root .tmp/full --out .tmp/android-report
node tools/ports-android-test.mjs --root .tmp/abi --out .tmp/native-android
```

These checks use offline Gradle and verify the debug signatures and embedded content. They do not install an application. To inspect prebuilt trusted packages, set `--packages` to a directory containing each fixture under its own name with a file named `debug.apk`. To test the Java bridge on a computer, run the ABI suite in another fresh directory with `--jdk` set to the installed JDK root.

For an optional launch test, start a dedicated emulator and read its serial from `adb devices`. Add `--emulator` followed by that serial to a build check with a fresh report directory such as `.tmp/android-device`. The test refuses physical devices and existing installations with the same app ID. It installs its debug build, checks the private startup or replay report, captures a screenshot and removes the app it installed.

### How to interpret the reports

Refer to the [earlier default host report](../manual/verified-ports.json) and the [native host report](../manual/verified-native-ports.json) for the actual scope of the recorded work.

**What was checked locally.** Android Studio’s complete SDK platform and emulator image were unavailable on the test Mac. A separate local build compiled Java against Android 16 framework classes from Robolectric, converted the classes with D8 and packed resources with Google AAPT2. The six APKs passed v2 and v3 signature verification using an ephemeral test key. The embedded HTML and WebAssembly matched the corresponding browser and iOS builds. Chromium and WebKit tested the controls, including narrow and landscape layouts. These results do not confirm a Gradle build, device startup, Android system gesture handling or store acceptance. Production signing needs the publisher’s own key.

The native check also built six debug APKs with Eclipse Compiler for Java, D8, AAPT2, Clang and LLD. It used the public [Android Open Source Project headers and platform stubs](https://android.googlesource.com/toolchain/prebuilts/ndk/r17/+/refs/heads/main/) for API 26. All twelve native libraries passed architecture and 16 KiB load alignment checks. Both signature schemes verified. The same JNI methods reproduced the reference frames on a desktop Java virtual machine.

A separate [Robolectric](https://robolectric.org/getting-started/) 4.18 test ran the generated Activity on an Android 15 (API 35) framework inside a desktop JVM. It loaded each debug APK’s manifest and artwork, used the Java classes from before D8 conversion and linked the same C sources for the host CPU. It checked the game surface, quick taps, simultaneous controls, keyboard input, simulated insets, orientation changes, pause, recreation, checkpoint recovery and rejection of a damaged save. Every replay reached the expected tick and frame. The portrait layout now fits Tidepost’s full objective on the tested 392 dp screen.

This framework check does not execute the APK’s DEX or Android native libraries. Verify Gradle output, installation, startup, real system gestures and performance on a device or SDK emulator before distribution.
