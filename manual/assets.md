# Use your own artwork

Start with a PNG of a character on a transparent background. Pick a small one with the feet close to its bottom edge. Open [Orchard run](https://veyra-lang.github.io/engine/studio/index.html#orchard) and stop play.

1. Select **Pip** in the scene tree. On a phone, open **Scene** first.
2. In **Inspect** choose **Use PNG, GLB, glTF or FBX**, then choose the file button with the same label. Pick a local PNG. Pip keeps the same controls, jump height and collision box.
3. Choose **Play** and run to the first light. If the feet appear above the ground, crop transparent padding from the image. Use **Artwork** and **Replace** to try the revised file.
4. Choose **Export** and **Snapshot** for a PNG of this view, or **Play offline** for the game. Open the saved HTML file with the network disconnected. The character travels with the level.
5. Choose **Editable scene** to keep building. **Restore original** in the inspector returns just the selected object to its built-in appearance.

## Replace the player artwork with an agent

> Give Pip the supplied PNG in Orchard run. Keep the collision box, controls and jump height. Replay all 366 ticks and verify three lights and 500 points. Save a frame of the jump and the editable scene.

## Try an animated hero

Open [Orchard run](https://veyra-lang.github.io/engine/studio/index.html#orchard) in the scene editor. You can try the built-in character without preparing any art.

1. Select **Pip** and choose **Use PNG, GLB, glTF or FBX**, then **Try an animated hero**. A harbour tern appears with a canvas satchel, scarf and four movements.
2. Select **Idle**, **Run** and **Air** in the preview. Use **Play** to start a paused preview. Drag the time slider to inspect a pose. **Turn** changes only the preview angle.
3. Choose **Use as hero** and press **Play** in Studio. Move right with D or the on-screen arrows. Hold jump near the first gap. The bird switches from **Lookout** to **Run** on the ground and **Glide** in the air. Its collision box and jump rules match Pip's.
4. Pause and move Studio's timeline back across the jump. The wings return to their earlier pose. Stop play, reopen **Edit animation** and try **Signal** as the default. The other movements stay assigned to running and jumping.
5. Choose **Save GLB** in the animation inspector to download the character with its skeleton and all four clips. **Export → Play offline** saves a complete browser game with the model inside.

A clip is a set of movements stored in the model. A skeleton is a group of joints that move the mesh. Each weight controls how much one joint moves a particular vertex. The tern uses 14 joints, including moving feet, wings, a head and a scarf. Its downloadable file goes through the same importer as your own work.

## Place a model

Open **Artwork** and choose **Import PNG, GLB, glTF or FBX**. You can also drop one file onto the canvas. A new item enters the scene as scenery. The player can walk through it. To give a platform a new surface, select the platform first and use **Apply to selection** on a file in **Artwork**.

Studio preserves the original proportions. It fits the unrotated model inside the object's dimensions and applies the **Scale** multiplier. A scale of 1 uses the fitted size. A larger multiplier can extend beyond the collision box. Rotation keeps that size. The inspector uses degrees, from −360° to 360°, and accepts scales from 0.05 to 12.

The position of a platform marks its top. Its artwork hangs below that surface. Other objects rest on their base. A side view uses one angle for a flat PNG. A GLB has three axes of rotation. When you select artwork on the canvas, empty pixels in a transparent sprite let you reach objects behind it. The game still resolves contact against the node's original bounds.

Pick **Animate** to move an object along a path. You can also put a model and a label in the same group, then animate their parent. A group has no appearance of its own. See [moving platforms](studio.md#draw-a-moving-platform).

## Choose a model animation

When an imported file contains clips, Studio opens a preview before adding the model. **Apply** places it with the chosen settings. **Use still** places it in its original resting shape. **Cancel** leaves the scene alone. You can also use **Edit animation** or **Enable animation** later.

| Setting                      | What changes                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default clip                 | Select the movement used whenever another player action is not assigned.                                                                                |
| Running and In the air       | Player only. Choose a clip for each state or leave it at **Use default**. The first frame always shows the default clip before the first contact check. |
| Face the direction of travel | Turn the player's local positive Z direction toward horizontal motion. At rest the model uses its authored orientation.                                 |
| Loop                         | Repeat from the beginning.                                                                                                                              |
| Out and back                 | Reverse at each end.                                                                                                                                    |
| Once                         | Play once, then keep the last frame.                                                                                                                    |
| Hold pose                    | Keep the selected frame for the whole game. A held pose works in the native build too.                                                                  |
| Speed                        | Scale playback from 0.1 to 4 times normal speed.                                                                                                        |
| Set start                    | Use the moment selected on the slider as an offset in seconds. **Reset** clears the offset.                                                             |
| Disable                      | Keep the imported artwork in its original resting shape.                                                                                                |

The editor preview has its own clock. During play each clip uses the simulation clock at 120 ticks per second. A switch between actions takes the target clip's phase at the current game time. It does not restart at every footstep. This also means a late switch to a short clip set to **Once** can show its last frame immediately. A clip changes the visual mesh. To change where a platform carries the player, give the platform a movement path.

The browser game and the editable archive preserve live animation. The Metal player uses fixed model geometry. Pause at a suitable frame and select **Export → Desktop project with fixed poses**. Studio makes a separate desktop archive with the sampled poses listed in `desktop/POSES.json`. Its models keep their authored orientation. The character still runs and jumps under the same game rules. Your original project stays animated. A full web archive for a live clip includes a native build note in `desktop/BUILD-NOTE.txt`. Choose **Hold pose** or disable motion on all imported models before running a native build directly.

## Manage shared files

| Action             | Result                                                                                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Place              | Add a new scenery object that uses the file.                                                                                                                                                                                         |
| Apply to selection | Keep the selected object's behaviour and give it this appearance.                                                                                                                                                                    |
| Duplicate          | Make an independent object with a reference to the same file.                                                                                                                                                                        |
| Replace            | Update all objects that refer to this file. The inspector retains each object's rotation and scale. Animated files reconnect uniquely named clips if their order changes. Keep anonymous or repeated clip names at the same indices. |
| Restore original   | Remove the appearance override on one object. Keep the file available.                                                                                                                                                               |
| Remove file        | After confirmation, restore every attached object to its built-in appearance and remove the file from this scene. Undo can recover the change while it remains in history.                                                           |
| Save original file | Retrieve the imported PNG or GLB bytes, including embedded metadata. Text glTF and FBX are stored as GLB. Keep the input files separately.                                                                                                                     |

A [linked component](prefabs.md) carries the artwork, clip selections and event bindings for its parts. Clip settings travel together with the artwork and fitting angles when you update another copy. A saved group carries the files its objects use. Pasting into another scene reuses matching artwork and gives unrelated files distinct IDs. Up to 20 groups fit in the list. Large groups may remain available only in the current tab. The editor warns you when a group could not be saved to browser storage. Download an editable scene before closing the tab.

Undo and redo share a limit of 90 revisions. The editor also discards distant revisions when the estimated metadata reaches 4 MiB or unique archived file strings reach 12 MiB. Moving a tree or duplicating a sign reuses the file contents. Local draft recovery depends on the browser's available storage.

## Prepare a file

For sprites, export a static, non-interlaced PNG with eight bits per channel. RGB, grayscale, indexed colours and transparency are supported. Indexed and grayscale images also accept one, two or four bits. Flatten animated PNGs to a single frame.

For models, export a self-contained glTF 2.0 file. A binary `.glb` stores its geometry and PNG textures in the binary chunk. In a text `.gltf`, embed every binary buffer and PNG image as base64 data. Studio packs that document into a GLB locally. A model referencing separate `.bin` files, external images or remote addresses is rejected.

Triangulate the geometry and include a default scene containing all the joints and animated nodes. Studio supports a subset of [Khronos glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#animations). You can animate translation, rotation, scale and morph weights using step, linear or cubic spline interpolation. Quaternion rotation follows the shortest arc for linear tracks. Each track needs strictly increasing non-negative timestamps in seconds, with bounds on the time accessor. Use up to two sets of four joint indices and weights per vertex. A vertex's positive weights must point at distinct joints and sum to one. Keep the joint order consistent with the inverse bind matrices. Sparse accessors are supported with or without a base view. Omit compression extensions.

The 3D view uses vertex colours, normals, tangents, the first two UV sets, base colour, metallic and roughness values, emission, normal and occlusion maps, alpha modes and double-sided materials. It accepts `KHR_materials_unlit` and `KHR_texture_transform`. External references, script fields and other extensions are rejected. The software view uses simpler lighting and displays a depth-tested projection. Transparent layers and surface reflections can look different there.

| Limit                                    | Amount                                                                                                                            |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Original file                            | 6 MiB                                                                                                                             |
| Files per scene                          | 16, up to 10 MiB of original data and 2 MiB after packing                                                                         |
| Plain scene                              | 6 MiB                                                                                                                             |
| Studio project with linked components    | 8 MiB                                                                                                                             |
| PNG dimensions, including model textures | 2,048 pixels per side, 4,194,304 pixels across the scene                                                                          |
| One GLB                                  | 160,000 vertices, 100,000 triangles, 256 parts and 128 materials                                                                  |
| Model metadata                           | 512 KiB after packing embedded resources. Up to 256 nodes and 32 hierarchy levels                                                 |
| Text glTF                                | Up to 32 embedded buffers and 16 PNG images                                                                                       |
| Skinning                                 | 16 skins per file, 128 joints per skin and 8 weights per vertex                                                                   |
| Morph targets                            | Up to 32 targets per mesh and 1,048,576 sparse replacements per file, within the decoded geometry budget                           |
| Animation                                | 32 clips of up to one hour, 512 channels and 65,536 keys per file                                                                 |
| Placed model clips and held poses        | 64 objects, 160,000 vertices, 100,000 triangles, 4,096 nodes and joint transforms, 4,096 active tracks and 12 MiB of pose buffers |
| All stored models                        | 300,000 vertices and 24 MiB of decoded geometry                                                                                   |
| Placed objects, counting duplicates      | 400,000 triangles and 1,024 mesh parts                                                                                            |

The **Packed into scene** meter tracks compressed bytes. A small compressed file can still exceed the pixel or triangle limit. Resize textures, simplify geometry, remove unused files or share one file between copies. The importer checks declared dimensions and storage sizes before decoding. It stops a compressed stream if it exceeds the expected output.

## Use files in code

The scene holds an optional `assets` array. The object's `asset` is a stable ID. A scene without artwork needs neither property. Each file stores its ID, original name, kind, byte count and compressed data. No path or download is required to restore the file.

```js
import { readFile } from 'node:fs/promises'
import { sampleScene, Stage } from '@veyra-lang/engine'
import { assetBytes, assetInfo, importAsset } from '@veyra-lang/engine/assets'

const level = sampleScene('empty')
const sprite = importAsset(await readFile('skipper.png'), {
  id: 'skipper',
  name: 'skipper.png',
})
level.assets = [sprite]
const player = level.nodes.find(node => node.kind === 'player')
player.asset = sprite.id
player.scale = 1.1

const game = new Stage(level)
console.log(assetInfo(sprite).width, assetBytes(sprite).length)
console.log(game.level.nodes.find(node => node.kind === 'player').asset)
game.dispose()
```

## Control clips from code

Download the tern from the example above. This example starts a game, samples its running pose and keeps a fixed copy of that pose for reuse. Animated files use zero-based clip indices. A text `.gltf` input needs its original filename in the import options so the importer can pack the embedded data.

```js
import { readFile } from 'node:fs/promises'
import { sampleScene, Stage } from '@veyra-lang/engine'
import {
  importAsset,
  assetInfo,
  decodeAsset,
  createPose,
  modelFrame,
  frozenClip,
} from '@veyra-lang/engine/assets'

const file = importAsset(await readFile('harbour-tern.glb'), {
  id: 'tern',
  name: 'harbour-tern.glb',
})
const info = assetInfo(file)
console.table(info.clips)

const level = sampleScene('orchard')
level.assets = [file]
const actor = level.nodes.find(n => n.kind === 'player')
actor.asset = file.id
actor.clip = { index: 0, moving: 1, airborne: 2, face: true }
const game = new Stage(level)
for (let i = 0; i < 30; i++) game.step(2)

const state = game.state
const frame = modelFrame(info, actor.clip, state.tick, state)
const model = decodeAsset(file)
if (model.kind === 'glb') {
  const pose = createPose(model)
  pose.seek(frame.index, frame.seconds)
  console.log(pose.parts[0].attrs.POSITION.slice(0, 3))
}
const held = frozenClip(info, actor.clip, state.tick, state)
console.log(held)
game.dispose()
```

`createPose` allocates reusable arrays for one independently playing model. A later `seek` overwrites its position, normal, tangent and triangle order arrays. Copy those arrays to preserve an earlier frame. UVs, colours and materials are shared and should be treated as read-only. `pose.rest()` restores the imported resting shape.

For a temporary change during play, call `view.setClip(actor.id, { index: 3, mode: 'pingpong' })` on a configured `StageView`. Call `view.setClip(actor.id, null)` to disable motion. Calling `view.setup(game)` again restores the scene's saved settings. These view changes leave the simulation and its recorded inputs untouched. Store a clip on the scene node before creating a new stage when it should survive a save or replay.

When you replace a file in your own tools, use `remapClip(node.clip, assetInfo(oldFile), assetInfo(newFile))` to match uniquely named movements even if their order changed at export. Keep the old scene until you have validated all its references. The editor and the downloaded project build use this check automatically.

## Rebuild with local files

In an exported project, `assets/skipper.png` is an editable copy. Keep the ID and extension when replacing a file there. The Node build reads the loose file first and falls back to the embedded copy when it is absent. Run `npm test` and `npm run build`, then open `dist/stage.json` in Studio for the merged result. A file you share may include embedded source metadata. Remove private metadata before import.

## Blend two clips in a custom view

For a decoded animated GLB, call `const pose = createPose(model)` from `@veyra-lang/engine/assets`. The call `pose.mix(0, 0.25, 1, 0.7, 0.4)` samples clip 0 at 0.25 seconds and clip 1 at 0.7 seconds. The second pose contributes 40 percent. The two clocks clamp independently. The result replaces the contents of the same position and normal arrays as `seek`.

Compute the weight from the simulation tick when a transition must survive rewind. Translations and scales interpolate locally. Rotations take the short arc before applying the parent transforms and skinning the mesh once. Unanimated channels start at rest. A weight of zero or one gives the corresponding exact sample. `pose.blend` describes the second sample while inside the transition. Existing Studio clip switching and native frozen poses keep their previous behaviour.

## Animate a mesh with morph targets

An expression can change even while a joint is rotating. The importer accepts the position, normal and tangent displacement streams of [glTF morph targets](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#reference-morph-targets). Each primitive in one mesh must use the same number and order of targets. A tangent displacement has three components and preserves the original handedness. Animation tracks contain scalar weights in target order. A node's weights override the mesh defaults, which otherwise start at zero.

Read `model.morphs` to find the node indices and rest weights in a decoded model. A model with targets can use `createPose` even without a clip. To drive the first expression by hand, use `const {node, weights} = model.morphs[0]`, then `pose.setMorph(node, weights.map((v,i) => i === 0 ? 0.7 : v))`. Supply one finite value from −1 to 1 for each target. This overrides that node's weights across seeks. Other nodes and bone tracks continue to move. Read a copy with `pose.morphWeights(node)` and resume the clip with `pose.setMorph(node, null)`. Calling `pose.rest()` clears all overrides.

The player interpolates clip weights, applies overrides and deforms vertices in local space before skinning them. Samples reuse vertex buffers. Color and UV targets are outside this subset. A sparse view saves storage in the source file. Budget for dense displacements in the decoded model, including copies of a mesh on different nodes.

## Transfer a motion between rigs

Use `rigNodes(model)` to list names, original glTF node indices, parents and joint membership. A skin without clips can receive motion. The two skeletons need compatible joint axes and hierarchy. Each retargeted player owns its pose and keeps the destination geometry, scale, rest translations and inverse bind matrices.

```js
import { createRetargetedPose, rigNodes } from '@veyra-lang/engine/assets'

console.table(rigNodes(avatar))
const pose = createRetargetedPose(actor, avatar, {
  links: [['Hip','Pelvis'], ['Upper','Arm'], ['Lower','Forearm'], ['End','Hand']],
})
pose.seek(0, 0.35)
pose.setIK([{chain:['Arm','Forearm','Hand'], target:[0.8,1.1,0.1], pole:[0,0,1]}])
console.log(pose.ikStatus)
```

Omit `links` to match unique nonempty names. In an explicit pair the source comes first. Use numeric indices to disambiguate names. Duplicate destinations, contradictory ancestry and maps with no usable motion fail at construction. Each sampled rotation is the destination rest rotation multiplied by the local change from the source rest rotation. The source clip indices and durations remain valid. The player skips unmapped nodes, scale, morph channels and non-root translations. A clip containing only skipped tracks gives the rest pose. To transfer displacement between scene roots, set `rootMotion` to a positive translation multiplier such as 1 or 0.5. It defaults to zero.

## Keep a hand or foot in place

Both `createPose` and `createRetargetedPose` accept up to eight two-bone constraints. Provide three consecutive nodes, a goal and a pole point that determines the bend plane. Positions use decoded model coordinates. Read them with `pose.nodePosition(index)`. Call `setIK` with the complete list whenever the goals change. Constraints persist through clip seeks and blends and run before skinning. Clear them with `setIK([])`. The `rest()` method clears these and manual morph overrides.

Each status is `solved`, `clamped` for a goal outside the reach interval, `degenerate` for a zero-length segment, `unsupported` for a nonuniform, mirrored or matrix-authored parent chain, or `disabled` for zero weight. A weight below one blends towards the solution, so the tip may stop short. The solver preserves segment lengths and has no joint-angle limits. It processes chains in order, so put parent chains first and drive each joint only once.

## Convert FBX in Studio

Choose **Artwork**, set the FBX animation sampling rate and open a local .fbx file. Import uses a dedicated Worker with its own fixed memory limit and a 15-second timeout. An animated model opens in the clip inspector. Scrub through the clip, choose **Save GLB** for the converted file or apply it to the scene. The downloaded game needs only the normal GLB reader. Keep the FBX separately if you plan to change the source.

```js
import { convertFBX, importFBX } from '@veyra-lang/engine/fbx'

const { glb, stats, warnings } = convertFBX(bytes, { sampleRate: 60 })
const { asset } = importFBX(bytes, { id: 'prop', name: 'arm.fbx' })
```

Use one function per import. The first returns GLB bytes for a file or external tool. The second returns a compressed scene asset. Both synchronous functions accept an ArrayBuffer or Uint8Array. Use a Worker to keep an interactive editor responsive. The file reader uses [ufbx 0.25.0](https://github.com/ufbx/ufbx/tree/v0.25.0) compiled to WebAssembly without host imports. It reads binary and ASCII FBX. Coordinates are converted to right-handed Y-up metres. Meshes are triangulated and indexed by their full attributes. Polygons can be split by material. Normals, vertex colours, primary UVs and embedded base-colour PNGs are supported. External paths are never opened.

The converter retains node transforms, linear or rigid skins, up to eight normalized influences per vertex and baked translation, rotation and scale tracks. A rigid fallback keeps unweighted vertices attached to the mesh node. Choose 30, 60 or 120 Hz to resample non-linear curves. More keys can improve motion accuracy and increase file size. Baked tracks use linear interpolation in glTF. Dual-quaternion weights and multiple skins on one mesh fail explicitly. FBX blend shapes, material animation and external images are outside this conversion. Inspect the warnings and exported poses when moving between tools. The native glTF morph support is independent.

Input can be up to 10 MiB. Studio still enforces the regular 6 MiB output and 2 MiB packed scene budgets and limits on nodes, keys and skins. The 128 MiB WebAssembly ceiling includes the source, scratch and result. The host also holds the converted geometry. Each conversion gets a clean instance. Normal users do not need Zig or a native importer.
