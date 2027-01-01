# Linked components in Studio

A component saves an object, all its children and their event rules. You can place a row of islands, change the trees on every island and keep one unusually tall tree. Each copy remains playable while you work.

Components are available in the **2D and 3D scene editor**. Stop play, open **Scene** and choose **Components** below the object list. On a keyboard, press **G** outside a text field. A green stripe in the list marks a linked branch. The thicker stripe marks its root, the object that moves the whole copy.

## Update a row of linked hills with an agent

> Turn Beacon hill into a linked component and place three copies to its right. Make the second maple 5.4 metres tall. Share the third maple’s teal colour across all copies and confirm the taller tree keeps its height.

## Extend Orchard run

1. Open **Orchard run** in the scene editor. In **Scene**, select **Beacon hill**. On a phone the inspector opens when you select an object. Switch back to **Scene** for the **Components** button.
2. Choose **Create component**. The hill you selected becomes the first copy. It includes a platform, two trees, a light and the goal.
3. Choose **Place copies**. Set **Copies** to 3. Leave the parent at **Scene root**. Use **13.5, 1.35, 0** for the first copy and **5.6, 0, 0** for the offset. The platform is 5.6 metres wide, so the four hills will meet edge to edge.
4. Choose **Preview**. Compare **Before** with **After** and pick one copy from the list to inspect it. **Back** lets you change the numbers. Choose **Place copies** to accept.
5. Search for **Red maple** in the object list. Set the **second** maple's height to 5.4. Choose the **third** maple and change its colour. A teal such as `#2e8291` stands out against the other leaves.
6. With the third maple selected, open **Components → Update all**. Three other hills will receive the new colour. Expand **Local edits kept** to check that the taller maple keeps its height. Choose **Apply changes**. Undo and redo the update to see exactly what changed.
7. Press **Play**. Run right, hold jump near the edge of the first island and keep moving right across the spring. Collect all six lights to finish with 800 points. Save a replay from the finish panel.

The test at the end of this guide repeats this route using the editor controls and checks the downloaded replay. The project still uses the original scene rules.

## Choose which changes to share

| Control                           | Effect                                                                                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Place copies**                  | Uses the current component defaults. Local edits stay on the selected copy. Positions are in metres relative to the chosen parent.                              |
| **Update all**                    | Uses the selected copy as the new default, increases the component version and updates other linked copies. The preview lists changes and retained local edits. |
| **Restore**                       | Resets one copy to the component defaults, including its parts and rules. Keeps its placement and bindings. Review the proposed removals before accepting.      |
| **Save variant**                  | Makes the selected copy the first of a new, independent component. Future updates stay within each family.                                                      |
| **Unlink this copy**              | Keeps the objects and their current behaviour in the scene. The copy leaves its family.                                                                         |
| **Remove** in the project library | Removes the definition and unlinks its copies. The objects stay in the scene.                                                                                   |
| **Keep group** in the inspector   | Saves an independent group in this browser for later use. Choose **Components** when the copies should receive future updates.                                  |

Each edited field becomes a local override when it differs from the component default. The height of a tree and its colour can change independently. A motion path is one edit. An artwork choice and its fitting angles are another. An object's event rules are kept together so changing one event locally preserves the set for that object. Moving the root, including changing its parent, positions just that copy. Moving a child can update all copies.

You can add a child by setting its parent to a part of the copy. A deleted child stays absent from that copy until you restore it. A rule that needs the absent child is omitted there. Updates stop if they would erase another copy's own edit, leave an attached child without its parent or break a reference from outside. Resolve the reference, save a variant or unlink that copy before trying again. A linked branch cannot contain the player or another linked branch.

## Connect switches and event rules

A switch and its gates communicate on a channel numbered 0 through 15. **Separate per copy** assigns free channels to each new copy. A switch on the first island can then open its gate without opening the second island's gate. **Shared** reuses the component's channel numbers, including any gates already using them elsewhere in the scene. **Choose channels** maps each component channel to a distinct scene channel. Use **Edit bindings** to reconnect a placed copy.

Rules triggered by an object in the branch travel with the component. Internal targets follow the matching parts of each copy. An action that affects an object outside the branch needs an explicit target of the same kind. Select one during placement, even if a matching name exists. If you add an external target while updating a component, you can explicitly share it across the copies or keep the change in a variant. Global rules remain in the scene.

The component does not rewrite your Veyra source. If custom code addresses an object by its numeric position, recheck those positions after adding, reparenting or removing objects. The preview warns when an update changes object order in a scene with custom rules.

## Move a component or project

- To reuse one definition, choose **Export JSON** in the project library. Open another scene and use **Components → Import component**. The file contains the definition and the PNG or GLB artwork it uses. Existing artwork with identical bytes can be shared. A conflicting file ID is reassigned. Import leaves the layout unchanged until you place a copy.
- To continue editing, use **Export → Project with components**. The download is `studio-project.json`. **Ctrl+S** or **Command+S** saves this form when the project has components. With unapplied source text the shortcut opens the export menu. To keep that draft too, choose **Working copy with draft**. Open either file from Studio's project chooser or the scene editor.
- **Plain scene** saves `scene.json` with ordinary objects and event rules. The game, HTML download and replay use this same layout. Editing the plain scene treats the copies as independent objects.
- The full source archive includes both `scene.json` and the editable `studio-project.json` when you use components. Keep the latter for reopening in Studio. Changes to `rules.vey` or `scene.json` made separately in the archive do not update this saved project.

Local saves include the library, bindings and unapplied source draft. Saving a file is the portable way to move between browsers. Undo history is local to the current editing session.

## Use the engine API

The same operations run in Node or a browser without a renderer. Keep the return value of each operation. The original project stays unchanged.

```js
import { sampleScene } from '@veyra-lang/engine/templates'
import {
  apply,
  bakeLevel,
  capture,
  inspect,
  preview,
  reconcile,
} from '@veyra-lang/engine/prefabs'

let project = capture(sampleScene('orchard'), 'tower', 'Beacon hill')
const { template } = inspect(project, 'maple')
const layout = preview(project, {
  kind: 'place',
  template: template.id,
  count: 3,
  at: { x: 13.5, y: 1.35 },
  step: { x: 5.6 },
})
project = apply(project, layout)

const edited = bakeLevel(project)
const maples = edited.nodes.filter(n => n.name === 'Red maple')
maples[1].height = 5.4
maples[2].color = '#2e8291'
project = reconcile(project, edited)

const update = preview(project, { kind: 'publish', root: maples[2].id })
console.log(update.changed, update.kept) // 3, 1
project = apply(project, update)
const scene = bakeLevel(project) // veyra.scene.1 with 46 objects
```

`readProject` accepts a plain scene or a linked `veyra.scene-project.1` document. `inspect` accepts the ID of any part. A copy maps stable component keys to scene IDs. A deleted part has a null link, so a later object reusing that ID cannot take its place. `reconcile` records edits made through normal scene fields.

`preview` accepts a place, publish, bind or revert command. It returns a detached candidate level, changes for each copy and the local edits being kept. Pass the original report back to `apply` in the same process. A cloned report or a changed project requires a fresh preview. For direct operations use `place`, `publish`, `bind` and `revert`. The library also exposes `fork`, `detach`, `forget`, `exportPrefab`, `readPrefab` and `importPrefab`.

One placement can add up to 64 copies. The scene still allows 4,096 objects in total, 128 event rules and 16 channels. The project library allows 48 definitions, 2,048 definition parts, 4,096 part links and 1 MiB of linking data. Individual component files use the format `veyra.prefab.1` and are limited to 6 MiB. A linked project file can be up to 8 MiB. Existing limits for artwork and motion also apply.

## Verify the workflow

Run the engine tests from the repository root. Build Studio with `node web/studio/build.mjs`. In a separate terminal run `node tools/serve.mjs 42173` for the browser checks. Each browser writes images, the project and the replay under `.tmp/studio-prefabs/`. Run the Chromium check first so the WebKit check can import the files it downloaded.

```sh
node --test tests/prefabs*.test.mjs
node tools/studio-prefabs-test.mjs --orchard 320 1440 --audit
node tools/studio-prefabs-test.mjs --orchard 320 1440 --webkit --exchange --audit
```

Omit `--orchard` from both browser commands to exercise a second route in 2D and 3D. It builds three independent switches with gates and traps, checks an invalid import, moves a component into another project, recovers unfinished code, verifies the source archive and finishes the exported HTML game offline.

## Nest components

In **Components**, capture two ordinary branches. Choose **Nest components**, the parent, one of its parts as the attachment point, and a child. Set the local offset and create the new definition. Place copies through the usual preview. You can use the new definition in another composition. A component may occur more than once.

To change the shared detail, edit a copy of the original source and choose **Update all** there. Studio previews every affected copy, including copies of dependent definitions several levels away. Properties you have changed on an individual copy stay local. Editing an expanded group does not edit its source definitions. Use **Save variant** for a separate definition. To share the dependency tree, save the linked project. Exporting a single component creates a portable expanded component with no library dependencies.

```js
import { compose, place, publish } from '@veyra-lang/engine/prefabs'

const garden = compose(project, 'Garden', [
  { key: 'fence', template: 'component2' },
  { key: 'oak', template: 'component1', parent: 'fence',
    part: 'part1', at: { x: 2.5 } },
])
const placed = place(garden, garden.templates.at(-1).id, { count: 2, step: { x: 6 } })
// After an edit to the original linked tree
const next = publish(placed, 'tree')
```

A definition contains 2–64 members. The first is the root. Attach the others to an earlier member and optionally specify a part key in it. Omission attaches to the root part of that member. Member keys use 1–12 alphanumeric ASCII characters starting with a letter. Each key adds a prefix and an underscore to part and port IDs. The 48-character limit and normal project budgets apply to expanded definitions. Two members share matching channel numbers by default. The API accepts an explicit per-member channel map. Each external port is scoped to its member.

The editable scene keeps one owner per branch. It never puts one live instance inside another. The library resolves definitions in dependency order and verifies the expanded nodes, actions and ports when reading the project. It rejects cycles, stale data, deleting an attachment point and removing a component used by another. A failed publication leaves all levels of the library unchanged.

## Edit the same scene from two windows

Run `node examples/pair/server.mjs`, open the printed loopback address in two windows and move an object. The first window can change its colour while the second changes its width. Edits to independent properties merge. If both windows change the same property from an old revision, the second receives the current value and can choose how to proceed. Download the project to keep the result. The local room is held in memory and disappears when its process stops.

```js
import { createSceneRoom, applyScenePatch } from '@veyra-lang/engine/coedit'

const room = createSceneRoom(project, { capacity: 8, history: 32 })
const alice = room.join()
const bob = room.join()
let view = room.snapshot()
const { id, x } = view.project.level.nodes[0]
const edit = alice.commit({ base: view.revision, edits: [{ id, field: 'x', value: x + 1 }] })
if (edit.ok && edit.patch) view = applyScenePatch(view, edit.patch)
const conflict = bob.commit({ base: 0, edits: [{ id, field: 'x', value: x + 2 }] })
if (!conflict.ok) console.log(conflict.conflicts[0].current)
alice.leave()
bob.leave()
```

One authority owns the project. Assign a connection its editor when it joins. A commit checks the complete candidate project before publishing one revision. The supported fields are name, colour, position and size on existing nodes. The player's size is fixed. Submit one through 32 distinct property writes. Changes to project code and new node creation stay outside this protocol. A write that already equals the live value is a no-op.

A revision gap requires a fresh snapshot. Each participant has an independent bounded undo and redo history. Check `editor.state()` before showing the controls. `blocked` means the property belongs to a newer edit, even if another participant put back the same visible value. A blocked batch leaves the scene unchanged. Call `leave()` on disconnect. The example binds to loopback and provides no user accounts or persistent storage. A hosted application would have to supply its own transport, access policy and persistence.

Run `node --test tests/coedit.test.mjs` and `node tools/pair-browser.mjs` to exercise competing edits, history and exported projects.
