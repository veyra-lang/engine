# Export your game

To play on this computer or send one friend a copy, you need only a browser. For an app, Studio gives you a project to build on your computer. Everything below stays local until you decide to share it.

## Play a game in a browser

1. Open [Five sparks in Studio](https://veyra-lang.github.io/engine/studio/start.html#sparks) and choose **Open in editor**. If your game is already open, start at step 2.
2. Choose **Export → Play offline**. Your browser downloads `index.html`.
3. Double-click the file. In Five sparks, choose **Play** and light the five brass studs. Try the same file with Wi-Fi off.

You can send just that HTML file to a friend. Keep your editable project if you want to make changes later. If Studio shows an unfinished code edit, apply it and play once before exporting. Otherwise the download uses the last working rules.

## Choose a destination

To get an app or a folder for a website, open **Export → Choose platforms** in Studio. Select the devices you need. Start with **Web** if you want to try the workflow first.

| You want to               | Select                       | After building, open                  |
| ------------------------- | ---------------------------- | ------------------------------------- |
| Put the game on a website | Web                          | `release/web/index.html`              |
| Play on a Mac             | macOS                        | `release/macos/Game.app`              |
| Play on a Windows PC      | Windows · x64                | `release/win32-x64/Game.exe`          |
| Play on Linux             | Linux · x64                  | `release/linux-x64/Game`              |
| Test on an Android phone  | Android                      | `release/android` in Android Studio   |
| Test on an iPhone or iPad | iOS                          | `release/ios/Game.xcodeproj` in Xcode |
| Prepare a Steam playtest  | A desktop platform and Steam | `release/steam/launch-options.json`   |

For Windows on Arm or a Linux Arm computer, choose **ARM64** instead of **x64**. Look for the same file inside `win32-arm64` or `linux-arm64`. Build macOS apps on a Mac. For Steam, have your Steamworks numbers ready before downloading.

## Build the selected platforms

1. Choose **Download project**. Extract `veyra-platforms.zip` into a new folder. Look for `package.json`, `PORTS.md` and the `ports` folder. To see the game immediately, open the enclosed `index.html`.
2. On your computer, use [Node.js](https://nodejs.org/en/download) 22.18 or newer with npm. The ZIP includes the compiler and exporter. These steps work without `npm install`.
3. Open a terminal **inside the extracted folder**. On Windows, open that folder in File Explorer, type `cmd` in the address bar and press Enter. On macOS or Linux, type `cd` followed by a space in Terminal, drag the folder into the window and press Enter.
4. Type `dir` on Windows or `ls` on macOS and Linux. If the list shows another folder and no `package.json`, move inside the folder that contains `PORTS.md`.

Run these commands one at a time. Stop if a command reports an error.

```shell
npm test
npm run ports:doctor
```

The first command checks the game rules. **No recording was supplied** is normal if you exported before playing. The second command lists the tools on this computer. Look at the platforms you selected. A phone marked `project` means Studio can create the files for the phone’s development tools.

```shell
npm run build:ports
npm run check:ports
```

The build prints the files it created in `release`. Check for `"verified": true` before opening the files in another program. This verifies the contents of the folder. Play the game on each target device to check controls, sound and performance.

## Publish a website

Choose **Web**, build the project and open `release/web/index.html`. Upload the **contents of the web folder together** to a static host. Keep `sw.js`, `game.webmanifest` and both icons beside `index.html`.

Visit the HTTPS address in a browser. Load the game once, reload it, then disconnect and try opening it again. [Browsers that support installation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) can offer to add it to the home screen. Double-clicking a local file tests play only.

## Build a desktop app

- **Mac.** Install Apple’s developer tools on a Mac. Open `Game.app` in Finder. The default build matches the Mac that built it. For both Apple silicon and Intel, see the [desktop guide](desktop.md). A local signature is suitable for testing. Review [Apple’s distribution requirements](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) before sharing outside your team.
- **Windows.** Use a GNU-compatible C compiler available as `cc` on a matching Windows computer. Double-click `Game.exe`. To build from a different operating system or processor, install Zig on the build computer.
- **Linux.** Use `cc` on a matching Linux computer or Zig for a different target. Install the SDL2 runtime on the computer that will display the window. Run `./Game` in the target folder.

For example, if `zig version` works in your terminal, you can build for Windows and Linux from the extracted project even if you only chose Web earlier.

```shell
node ports/cli.mjs build . --target win32-x64,linux-x64 --zig zig --out pc
node ports/cli.mjs check pc
```

Look in `pc` instead of `release` for these two builds.

## Try it on a phone

If you want to play over a link, open the website on your phone. To install a test app, choose **Android** or **iOS** and build the project on your computer. The default app plays the bundled game offline and supports animated imported models.

Choose **Native mobile player** for the C version with local checkpoints. It uses fixed storage and holds imported animated models in one pose. A scene with live model animation can make that option unavailable.

### Android

1. In Android Studio, choose **Open** and select `release/android`, the folder containing `settings.gradle`. Wait for the project to sync.
2. In **SDK Manager**, check Android SDK 36, Build Tools 36.0.0 and Platform Tools. Use JDK 17 and Gradle 9.4.1. The project includes no Gradle wrapper. Native mode also needs NDK 28.2.13676358 and CMake 3.22.1.
3. Select **app** and a test phone or [virtual device](https://developer.android.com/studio/run/managing-avds). Choose [Run](https://developer.android.com/studio/run). Android 8 or later is required. Native mode supports 64-bit Arm and x86 devices.
4. For a debug package, run `gradle :app:assembleDebug` in the Android folder with those tools installed. Look for `app/build/outputs/apk/debug/app-debug.apk`. For Google Play, prepare a [signed release bundle](https://developer.android.com/studio/publish/app-signing) and test it through [Play Console](https://developer.android.com/studio/publish/upload-bundle).

### iPhone and iPad

1. On a Mac, open `release/ios/Game.xcodeproj`. In Xcode, choose **Game**, select an [iPhone or iPad simulator](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) and press **Run**. The project targets iOS 15 and later.
2. For a device, select your development team and a unique bundle identifier under **Signing & Capabilities**. Select the connected device and run again.
3. For the App Store, archive a distribution build, [upload it to App Store Connect](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) and [submit it for review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/).

On both phones, rotate the screen while holding an action, switch away and come back. Movement should stop when your finger leaves the control. Try a short tap and two fingers together. Check that the navigation bar leaves the bottom buttons reachable.

If you plan to release updates, give the game a permanent identifier. By default it depends on the game title. Use your own identifier in place of `game.example.orchard` before sharing a build. This command creates both phone projects in `phones` using the default player.

```shell
node ports/cli.mjs build . --target android,ios --app-id game.example.orchard --out phones
node ports/cli.mjs check phones
```

### Fit a Stage to a changing screen

The native iOS and Android hosts call `vgp_viewport(game, width, height)` when the available content area changes. Supply pixel dimensions after reserving space for controls and insets. For example, a portrait Stage can use a taller camera image in the same allocation as its landscape export. Read `vgp_size(game)` again after a successful change. Use the new image dimensions both for presentation and for mapping a tap through the displayed content rectangle.

On a Stage the maximum pixel count is the original width times height. The longest side is capped at 4,096 pixels. A single zero dimension is invalid, and inputs over 32,768 on either axis exceed the limit. Passing `(0, 0)` restores the original dimensions. A fixed board keeps its authored logical layout. Resizing invalidates the image without resetting simulation time or moving its state. A Vulkan capture surface opened at a fixed size should be recreated if the output dimensions change.

The local test set includes three iOS Simulator sizes, six native games and six WebView projects. The Android checks exercise the Activity on a host JVM and verify the contents and signatures of debug APKs. Android system rendering, physical touch, rotation on a device and a store build still require device tests. The native replay command verifies the simulation and canonical image separately from the host viewport.

## Prepare a Steam playtest

A Steam depot holds the files for one version of your game. Start with a desktop build that you have played on the intended operating system.

1. In **Choose platforms**, select at least one desktop target. **Steam** becomes available. Select it.
2. Enter the **Steam App ID** and one **Depot ID** per selected desktop target. Use the numbers assigned in Steamworks. Keep account credentials out of the project.
3. Download a fresh project, extract it and run the four commands under **Build the selected platforms**. From that same folder, run the local Steam check.

```shell
node ports/cli.mjs steam-check release/steam --json
```

A successful local check reports `"uploaded":false`. Open `release/steam/launch-options.json`. Test each `localBinary` from the Steam folder. Enter the corresponding installation-relative `executable` path in Steamworks. Check [depot assignments](https://partner.steamgames.com/doc/store/application/depots), especially if you are shipping two 64-bit processor types.

The export stops on your computer. Follow [Valve’s SteamPipe guide](https://partner.steamgames.com/doc/sdk/uploading) to preview the file mappings. The upload template can send files to Steam. Keep it separate from preview checks. Test installation on a [private branch](https://partner.steamgames.com/doc/store/application/branches) before choosing a public build.

## Fix a failed build

| What you see                                    | What to do                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm cannot find the project or the build script | Reopen the folder that contains `PORTS.md` and `package.json`. Check that you extracted the platform ZIP.                                         |
| A compiler is missing                           | Run `npm run ports:doctor`. Choose Web to test the game while you set up the tool for the other target.                                           |
| A recording fails after an edit                 | Compare the first changed move with the original rules. Restore the intended behaviour or record a new expected result after checking the change. |
| The inventory check fails                       | Check a fresh build before opening Android Studio or Xcode. These tools can write extra files into the project.                                   |
| The game still shows the old version            | The original `index.html` is a snapshot. Play the file inside the new output folder after building.                                               |

An existing `release` folder is preserved. To make another web build after editing `rules.vey`, run the following in the extracted project. The dot means the current folder, and `--out` names the new one.

```shell
node ports/cli.mjs build . --target web --out release-02
node ports/cli.mjs check release-02
```

Open `release-02/web/index.html`. For your original platform selection, copy the second build command in `PORTS.md` and use a fresh folder name.

## Check a phone build with an agent

> Build an Android project from my Studio ZIP. Keep the imported character animation. Show me which folder to open in Android Studio and tell me what still needs testing on a phone.

## Try a recorded game from source

This optional example starts in a fresh [Engine checkout](https://github.com/veyra-lang/engine). Use it to compare a browser game with the same game running as C. You can skip this section if you downloaded a Studio ZIP.

```sh
npm ci
npm run build:studio
node tools/ports-fixtures.mjs my-games
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs build my-games/sparks.json --target web,source --out my-first-game
node --import ./tools/ports-source.mjs packages/studio/ports/cli.mjs check my-first-game
```

Open `my-first-game/web/index.html`, choose **Play** and light the five studs. To replay the recorded win on Linux or macOS with Make and a C11 compiler, run the following in the same checkout.

```sh
make -C my-first-game/source
./my-first-game/source/replay
```

A win looks like `"tick":145`, `"result":1` and `"values":[5,5]`. The game finished on step 145 with five lights out of five.

To reuse the game in an existing project, choose **Unreal Engine** for a plugin or **Game ABI** for a library you can call from C or C++. The [integration and verification reference](https://github.com/veyra-lang/engine/blob/main/tools/ports-checks.md) covers both, plus the test commands for Veyra maintainers. See the [native](verified-native-ports.json) and [browser-based mobile](verified-ports.json) test reports for the systems and recordings already checked.

## Graphics backends and exported games

For a JavaScript 3D scene choose the WebGL 2 renderer or the optional WebGPU renderer in [Rendering](rendering.md). The operating system and browser decide how to run the graphics API. An exported Stage can also render through a separate native Vulkan library. There is no native Direct3D 12 target here. The desktop and phone project exporters above target the game player. They do not translate arbitrary 3D JavaScript, HTML overlays or shader graphs to native code. An export path by itself says nothing about performance on a specific device.

## Capture a native Stage with Vulkan

Export a Game ABI project from Studio. For Stage projects the resulting abi directory also contains an optional Vulkan 1.0 implementation, GLSL and compiled SPIR-V. Existing Web builds, 2D boards and the default C11 build keep their current rendering paths. With a Vulkan SDK installed run these commands in the generated abi directory.

```sh
cmake -S . -B build -DVEYRA_VULKAN=ON
cmake --build build --config Release
ctest --test-dir build -C Release
cd build
./veyra_vulkan first.ppm 0
```

Use a fresh output filename. A tick greater than zero needs a recorded game. The program looks for art.bin in the current directory. Multi-configuration generators put the program in a subfolder such as Release.

The renderer reads the exported vertex stream, material data, current pose and camera. It submits the shadow map, background and opaque geometry, with an extra pass for translucency. It waits on a fence before returning a top-down RGBA8 buffer. Displaying this in a window is the host's job. On macOS the Vulkan path needs an appropriate implementation such as MoltenVK. The existing macOS app also has its own Metal player.

Call `vgp_vk_open` once, then `vgp_vk_draw` after the desired simulation ticks. The game state remains on the game handle. A failed draw can fall back to `vgp_copy` on that same handle. Use `vgp_viewport` to reframe the game, with a limit set by the original pixel capacity. The renderer frees the previous screen attachments before allocating the new set. Explicit Vulkan allocation sizes, peak and call counts are available through `vgp_vk_stats`. Release the renderer with `vgp_vk_close`.

The offscreen image is suitable for captures and hosts that accept pixels in memory. Edges, blends and shadow sampling can differ from software results. Test the target driver and surfaces before choosing a distribution path.
