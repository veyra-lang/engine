# Build a game from a Veyra program

The `Game` runtime advances a Veyra program one recorded input at a time. The program can describe a boat, a board, a machine or any other fixed-size simulation. A project describes its controls, score readouts, objects, drawing layers and effects. The renderer gets a frame of numbers and shapes. It needs no knowledge of the rules.

## Replay a course without a browser with an agent

> Run Tidepost with its built-in inputs. Save the replay and its Veyra test. Move reef1 to (280, 90), replay the same commands and report the first tick where position, hull or mail changes. Keep both versions.

## Try a complete game

The Tidepost boat carries letters between reefs. Steer with WASD, arrows or by holding a point on the water. Use Space to boost through red patrols. Each letter shortens the cooldown. Every fourth letter repairs one point of hull damage. Reach the mail target and stay afloat until the countdown ends.

```js
import { writeFile } from 'node:fs/promises'
import { Game, arenaProject, arenaRun } from '@veyra-lang/engine/play'

const game = new Game(arenaProject())
for (const command of arenaRun()) {
  if (!game.step(command)) break
}
console.log(game.state.won, game.tick, game.state.mail)
await writeFile('run.json', JSON.stringify(game.replay()))
await writeFile('run.vey', game.testSource())
game.dispose()
```

The example supplies ordinary pointer and boost inputs for one minute. Its unchanged course finishes on tick 7,200. The JSON recording includes the editable project, commands and final observations. The Veyra file contains the simulation, a function that replays those inputs, and assertions. Run `npx veyra test run.vey --both` to check the recording in two builds.

Try moving a reef in the same project. Its position changes both the visible obstacle and the area the boat must avoid. Compare two routes by feeding each version the same commands.

```js
import { Game, arenaProject, arenaRun } from '@veyra-lang/engine/play'
import { compareRuns } from '@veyra-lang/engine/compare'

const original = arenaProject()
const edited = arenaProject()
const reef = edited.objects.find(o => o.id === 'reef1')
reef.x = 280
reef.y = 90

const diff = compareRuns(
  arenaRun(),
  () => new Game(original),
  () => new Game(edited),
  { fields: ['boatX', 'boatY', 'hearts', 'mail'] },
)
console.log(
  diff.first,
  diff.tracks.map(t => [t.key, t.first]),
)
```

A comparison samples only the requested values. A difference in a field that the project does not expose can remain invisible.

## Start with one action

This small game asks for three separate presses. Holding the button counts once. The JavaScript sets up the document and supplies input. The Veyra functions decide when a press counts and when the game ends.

```js
import { Game, encodeInput, readGame } from '@veyra-lang/engine/play'

const project = readGame({
  format: 'veyra.game.1',
  name: 'Third bell',
  width: 320,
  height: 180,
  hz: 60,
  actions: [{ id: 'ring', label: 'Ring', keys: ['Space'] }],
  values: [{ id: 'bells', label: 'Bells' }],
  outcome: { read: 'finished' },
  graphics: [
    {
      id: 'clapper',
      kind: 'disc',
      x: { read: 'bells', scale: 72, offset: 48 },
      y: 90,
      radius: 21,
      color: '#ffc34a',
    },
  ],
  events: [{ id: 'strike', effect: 'ring', color: '#ffdd60' }],
  source: `
state bells = 0
state held = false
state finished = false

fn start() {
    bells = 0
    held = false
    finished = false
}

fn advance(command: int) {
    let ringing = playHeld(command, ACT_ring)
    if ringing && !held {
        bells += 1
        playEmit(EVT_strike, 48.0 + real(bells) * 72.0, 90.0)
    }
    held = ringing
    finished = bells == 3
}
`,
})

const game = new Game(project)
const press = encodeInput(project, { actions: ['ring'] })
for (const command of [press, press, 0, press, 0, press]) game.step(command)
console.log(game.result, game.frame().graphics[0].x) // won 264
game.seek(3)
game.step(0) // Branch here, before the second press.
console.log(game.state.bells, game.loop.latest) // 1 4
game.dispose()
```

Call `readGame` on a plain object or a JSON string. It returns fresh data with defaults. The game validates the source and checks that bindings exist. A failed edit leaves the previous game intact. Keep the validated project and VM together when drawing.

## Connect an existing game

Put the original Veyra files in `modules`, each with a distinct `name` ending in `.vey` and a `source` string. Add the controls and presentation in a short adapter. The following adapter assumes an existing kernel with `init()`, `rotate()` and `step(dt: real)`.

```js
const adapter = {
  modules: [{ name: 'machine.vey', source: originalText }],
  actions: [{ id: 'turn', label: 'Turn', keys: ['Space'] }],
  entry: { start: 'beginMachine', advance: 'driveMachine' },
  source: `
state wasTurning = false

fn beginMachine() {
    init()
    wasTurning = false
}

fn driveMachine(command: int) {
    let down = playHeld(command, ACT_turn)
    if down && !wasTurning { rotate() }
    wasTurning = down
    step(PLAY_DT)
}
`,
}
```

Without `entry`, use `fn start()` and `fn advance(command: int)`. The engine generates `bindings.vey`, then includes the modules and `rules.vey`. The two entries can call any kernel function in those files. The engine reserves the names `bindings.vey`, `rules.vey` and `recording.vey` for generated or editable content. The [Glass puzzle](https://veyra-lang.github.io/engine/studio/play.html#prism) is an example of a board whose ray simulation can be reused through an adapter.

## Choose the data

| Project property | Meaning |
| --- | --- |
| `name`, `goal`, `instructions` | Plain labels. Use a single caption for each field. Existing saved labels retain their stored data. |
| `width`, `height`, `hz` | World dimensions and simulation steps per second. The upper left is (0, 0). X increases to the right and Y downwards. |
| `parameters` | Each `id` becomes a Veyra constant. Supply `type` as `int` or `real`, `min`, `max`, `value` and an optional `step`. Restart after a parameter edit. |
| `objects` | Placements with an ID, X and Y. Each generates one row of `playObject`. Use a numeric tag to give objects a role in your program. |
| `portrait` | Use `fit` to keep the original orientation. Set `rotate` to allow a quarter turn on tall screens when it makes the playable field larger. Recorded coordinates remain in the original world. |
| `grid` | Optional snapping spacing `size` and origin `x` and `y` in world units for editing object placement. |
| `actions` | A stable ID, keyboard codes and an optional `touch` placement. Choose `left`, `right`, `up`, `down`, `button` or `none`. |
| `values` | Each `read` names a global state, defaulting to the ID. `digits` and `unit` control display. A hidden value remains available in comparisons and tests. |
| `outcome` | Name an integer or boolean state in `read`. Values `win` and `lose` default to 1 and 2. Omit the outcome for an open-ended project. |
| `graphics`, `assets` | Shapes in drawing order and optional embedded [PNG sprites](assets.md). |
| `events` | Named effects with colour, duration in seconds and particle count. |
| `background`, `surface` | A six-digit colour and the surface `plain`, `paper`, `slate` or `water`. |

IDs used in the document start with an ASCII letter or underscore, followed by letters, digits or underscores. IDs are unique inside each list. Use distinct names for generated constants and your own declarations. The observable state always contains `tick`, `won` and `lost`. Additional IDs name numeric values, including boolean states read as 0 or 1. Add `hidden: true`, `axis: 'x'` and `trace: 'boat'` to a coordinate and pair it with the corresponding Y coordinate for trajectory comparisons.

A placed object stores `tag` as an integer and `x`, `y`, `width`, `height`, `radius`, `angle`, `value` as real numbers. Read rows from zero up to `playObjects` exclusive. Width and height default to one. The other optional numbers default to zero. Positions can be edited without changing source. The program decides what an object does.

## Follow a specific object

In Five sparks, select **Stud 2**. The **In code** field shows `OBJ_lamp2`. Open **Code** and replace `pointAt(0)` in `start` with `pointAt(OBJ_lamp2)`. Use **Insert object reference** to pick the object by its visible label. Play the game and check the initial ring. Delete Stud 1 and run again. The ring still surrounds Stud 2.

You can also read a property such as `playObject[OBJ_lamp2].x` in a module or in `rules.vey`. Studio generates integer constants in `bindings.vey` for the names in use. Reordering objects or changing their labels keeps these references valid. Changing an ID means changing the code that uses it. A missing target gives error `G1001` at the original reference in both the editor and an offline project build.

Reserve the prefix `OBJ_` for these constants. For a tool generating rules, import `objectRef` and `objectRefId` from `@veyra-lang/engine/play`. The ID `post_2` maps to `OBJ_post__2`. An underscore becomes `__`. The [scene editor](studio.md) uses the same helpers and also permits a dash encoded as `_h`. The returned name identifies the object across builds. Its numeric row is valid for one build.

## Read the controls

The generated constants are `PLAY_WIDTH`, `PLAY_HEIGHT`, `PLAY_HZ` and `PLAY_DT`. The state `playTick` starts at zero and advances before each call. Every action makes a mask named `ACT_` followed by its exact ID. `playHeld(command, ACT_turn)` checks the current input. Store the previous value if your action should fire once per press.

```js
const command = encodeInput(project, {
  actions: ['dash'],
  pointer: { x: 0.75, y: 0.5, down: true },
})
```

Give the pointer normalized coordinates in the closed interval 0 to 1. In Veyra, `playPointer(command)` tests for a position and `playDown(command)` tests for contact. Read the world location with `playX(command)` and `playY(command)`. A button press can accompany the pointer.

The recording stores one signed 32-bit integer per step. Bits 0 to 9 hold the actions in declaration order. Bits 10 and 11 mark pointer presence and contact. Bits 12 to 21 hold X and bits 22 to 31 hold Y, each quantized to 0 through 1023. Reordering actions changes the meaning of recorded commands. Keep their order when testing a revision.

## Draw without coupling rules to graphics

The `graphics` list supports `disc`, `rect`, `kite`, `ring`, `line`, `sprite`, `text`, `polygon` and `path`. Use world units and angles in radians, with zero pointing right. Shapes are centred at `x`, `y`. A line connects that point to `x2`, `y2`. A path has 3 to 64 pairs of coordinates between −1 and 1, scaled by half its width and height.

A numeric property can be a literal number, a parameter or state name, a lane such as `patrol.x`, or a binding with `read`, `scale` and `offset`. A field repeats the layer for each row, optionally capped by `limit`. Parallel lanes must have equal capacity. An `active` value of zero skips a shape. Use `when: { read: 'playObject.tag', equals: 1 }` to draw a particular tag. The `playObject` field includes only placed rows, each marked with its source ID as `object` on the output shape.

Use `color` and an optional `palette` indexed by `tint`. Choose `flat`, `glass`, `enamel`, `metal`, `stone` or `glow` for the finish. Text can include `{value}`. A PNG asset ID can supply the image of a shape. A call such as `playEmit(EVT_hit, x, y, 1.0, vx, vy)` stores a timestamped effect. The final three arguments are optional. Effects are `burst`, `ring`, `spark`, `trail`, `pulse` and `label`. The last 128 events remain in simulation memory. The frame includes only effects still within their duration.

For an offline host, compile `gameSources(project)` with metadata, a 1 MiB memory limit and fuel enabled. Instantiate it, set `vm.exports.$fuel.value = 300000` before each call and call `playReset` once. Call `playStep(command)` at the project's tick rate and pass `readFrame(project, vm)` to the painter. Start from a fresh instance when restarting an imported kernel that relies on initial global values.

## Rewind, replace and verify

- `game.seek(tick)` moves inside the range from `game.loop.earliest` to `game.loop.latest`. Seeking preserves later input. The first new step after a seek discards that future and starts a branch.
- `game.replace(source)` changes the editable rules and keeps compatible state. This begins a new history at the current tick. `game.undoScript()` switches back to the preceding version if it remains available. A failed call restores the last valid tick if the state still fits the old layout. After an existing buffer grows, undo or a failed step returns the entire game to the tick where the edit was applied. `game.loop.undoInfo` describes this in advance. `game.loop.lastRollback` records what happened. Check `game.tick` before drawing the next frame. The Studio editors keep the failing text in Code as an editable draft. Use `game.reset()` to make a recording that starts with the new rules. See [live changes](studio.md#change-a-running-script) for a runnable example.
- `game.replay()` includes the project, compressed inputs and final observed state. `Game.fromReplay(record)` checks the result on a fresh instance. `expandCommands(record.commands)` returns a new signed integer array. `gameTestSource(project, inputs, state)` generates a standalone test against your saved expectations.
- `game.project`, `game.state` and `game.frame()` return copies for editing, comparison and rendering. Treat `game.vm` and `game.loop` as live internals. External writes can invalidate a recording.

To run an exported simulation by name, call `gameTestProgram(project, inputs, state)` from `@veyra-lang/engine/play`. It returns `{ source, entry }`. The generated function resets the game, applies the inputs and returns the final tick. When your own code uses `main`, the generator picks a separate function name for the replay and leaves your declaration intact. Use the actual `entry` in the host or follow the first comment in `playthrough.vey`.

## Add sound to a simulation step

The engine has nine short effects. Projects without `sounds` stay silent. A scene uses event names such as `JUMPED`. A board uses IDs from `project.events`, such as `light` in Sparks. Settings live alongside the project. Changing them preserves the Veyra simulation and the input tape.

Start with a scene and a button in a bundled browser page. A user gesture lets the browser start its audio device.

```js
import { Stage, sampleScene } from '@veyra-lang/engine'
import { connectAudio, stageSounds } from '@veyra-lang/engine/audio'

const level = sampleScene('orchard')
level.sounds = stageSounds
const game = new Stage(level)
const sound = connectAudio(game)
document.querySelector('button').onclick = async () => {
  await sound.resume()
  game.reset()
  game.step()
  game.step(16)
}
```

The first step lands the player. The next one presses Jump. Use `sound.volume = 0.4` to change the gain of future events or `sound.pause()` to mute and stop current voices. Call `sound.resume()` on the next play gesture. `game.dispose()` also releases its sound output. To swap outputs on the same game, call `sound.dispose()` before connecting another.

To set up a board, try `project.sounds = { cues: { light: 'click' } }` before constructing a `Game`. Each cue can also take an object such as `{ effect: 'land', volume: 0.3 }`. Use `effects` from the audio module for the list of names. The built-in sounds are generated locally. A scene file cannot specify a sample URL.

Both `volume` and `stereo` accept 0 through 1. Stereo width zero centres both channels. The listener is at the player for a stage and the centre of the board for a game. The emitter is the event node's current world origin or the event's board coordinates. Positive X pans right. At `distance`, the level falls by half and horizontal panning reaches the selected width. The default distance is six metres on a stage and half a board width on a board. Each effect uses the position at the end of its tick.

### Check the sound without a device

Run this example with Node. The custom output records one cue per event. Each cue has a tick and serial number, an absolute sample frame and two channel gains. The mixer returns interleaved signed 16-bit stereo at 24,000 frames per second.

```js
import { Stage, sampleScene } from '@veyra-lang/engine'
import { connectAudio, stageSounds, renderPCM, sampleRate } from '@veyra-lang/engine/audio'

const game = new Stage(sampleScene('orchard'))
const cues = []
const sound = connectAudio(game, {
  sounds: stageSounds,
  output: { play: cue => { cues.push(cue) } },
})
await sound.resume()
game.step()
game.step(16)
const first = JSON.stringify(cues)
const pcm = renderPCM(cues, sampleRate)
cues.length = 0
game.seek(0)
if (cues.length) throw Error('A seek played an event')
while (game.stepRecorded()) {}
console.log(first === JSON.stringify(cues), pcm.length)
game.dispose()
```

The output is `true 48000`. Seeking to any tick restores state silently, even when it runs intermediate steps internally. Use `stepRecorded()` to play one saved step with sound while preserving the following commands. Calling `step(input)` instead starts a new branch. Reading the same visual frame many times cannot replay an effect. An event can sound again on an intentional replay or a new branch. Validating a file with `fromReplay` is silent.

The output receives events from the current committed tick, up to the last 32 stage events or 128 board events. Sixteen voices can overlap. A new sound replaces the oldest active voice when all slots are occupied. The output may implement `clear()` to cancel scheduled voices on a seek, pause, edit or reset, plus `resume()` and `dispose()`. A failed callback disables that output and sets `sound.error`. Simulation and export remain available. A custom WebAssembly host can call `createAudio(project)`, then `sync(vm)` at reset or seek and `step(vm)` after each successful live step.

## Limits

| Resource | Limit |
| --- | --- |
| Dimensions and rate | 1 to 8,192 per axis, 1 to 240 ticks per second |
| User code | 16 modules plus editable rules, 196,608 characters combined |
| Parameters, objects and actions | 64, 128 and 10 respectively |
| Numeric observations and event types | 60 observations and 64 event types |
| Graphics | 128 layers, up to 8,192 candidate shapes and 1,024 sprite instances |
| Game memory | Fixed capacities, at most 1 MiB of simulation storage, 300,000 units of execution fuel per call |
| Default rewind | Up to 60 seconds, limited by a 6 MiB checkpoint budget |
| Recording | Up to 36,000 input steps, or five minutes at 120 Hz |

A recording that has overwritten its first input cannot be recovered by seeking back. Reset to begin a complete one. For long simulations, store representative runs before reaching the limit. Test the target platform separately if the program depends on floating-point math supplied by the host.

## Mix groups of effects

Create a mixer with `createMixer({ movement: ['JUMPED', 'LANDED'], rewards: ['COLLECTED'] })` from `@veyra-lang/engine/audio`. Use the event IDs of your game. Give the result to `connectAudio(game, { output: mixer })`. Use `mixer.setVolume('movement', 0.5)` or `mixer.mute('rewards')`. To restore the saved level, call `mixer.mute('rewards', false)`.

Changes apply when an effect starts. A sound that is already playing finishes at its existing level. Unlisted events pass through. Muted events consume no voices. For offline playback, `mixer.renderPCM(cues, frames)` applies the current levels to a sequence using the same integer rounding as live playback. A custom output can be the second argument of `createMixer`.

## Entities and components

Use `@veyra-lang/engine/ecs` when many objects share the same rules. The component description generates typed columns and numeric masks in Veyra. The world runs in one fixed-size VM. No extra runtime package is needed.

```js
import { createECS } from '@veyra-lang/engine/ecs'

const options = {
  capacity: 4096,
  components: {
    position: { x: 'real', y: 'real' },
    velocity: { x: 'real', y: 'real' },
    asleep: {},
  },
  groups: { moving: { include: ['position', 'velocity'], exclude: ['asleep'] } },
}
const world = createECS(options, `
pub fn move(dt: real) {
    for k in 0..ecSize_moving {
        let i = ecRows_moving[k]
        ec_position[i].x += ec_velocity[i].x * dt
        ec_position[i].y += ec_velocity[i].y * dt
    }
}
`)
const boat = world.spawn({position: {x: 6}, velocity: {x: 2, y: 3}})
const start = world.snapshot()
world.vm.exports.move(0.5)
console.log(world.lanes.position.x[world.indexOf(boat)]) // 7
world.update(boat, {asleep: true})
console.log(world.groups.moving()) // []
world.restore(start)
console.log(world.query(['velocity'], ['asleep'])) // [1]
```

For the command line, put the same options under `libraries.ecs` in `game.json`. Write the systems and the usual game entry points in `rules.vey`. To compose a VM yourself, prepend `ecsSource('', options)` to the rules and call `bindECS(vm, options)` with that same schema. Use a fixed memory size. A standalone snapshot belongs to its own world and includes every game field, generation, free slot and group. Use the game recording for exchange between machines.

- A handle is positive and remains valid until destruction or restoring a different point in history. Call `ecIndex(id)` for a slot and check for -1. Never store a slot across deletion. Pass component flags such as `EC_position | EC_velocity` to `ecSpawn`, `ecHas`, `ecGive` and `ecDrop`. An exhausted `ecSpawn` returns 0. The JavaScript wrapper throws instead. `ecDestroy` recycles the slot with a new generation. All detached fields reset to zero.
- The default query visits slots in ascending order. Use `ecNext(start, include, exclude)` for the next slot or -1. Process 32 slots at once with `ecWord(word, include, exclude)`. A nonempty word may be negative. Use `ctz(bits)` and clear the lowest set bit with `bits & (bits - 1)`. The host method `query` returns a new array of handles.
- Named groups support frequently repeated systems. Each group needs at least one included component. It costs eight bytes per **capacity** slot and a counter. Each change to the composition updates matching groups. Removal moves the tail into the vacant entry. Iterate the packed slots only while membership remains stable. Queue structural changes for the end of the system or walk a copy from `world.groups.moving()`.
- Choose 1–31 component kinds, up to 256 columns in all, at most 16 groups and 1–262,144 slots. A numeric column is `int`, `real` or `double`. An empty component is a tag. Budget 48 MiB for component data, handle columns and group indices, plus bitsets, alignment and game data. The default CLI memory limit is 16 MiB. Increase it in the project when necessary. Reserve names beginning with `ec_`, `ecRows_` and `EC_` for the library.

## Rewind a compiled game

In a standalone player the `Timeline` class consumes the output of `compileGame`. A browser can replay and branch without loading the compiler. Give it a fresh `Simulation` at tick zero.

```js
import {Simulation, Timeline} from '@veyra-lang/engine/app'

const sim = new Simulation(project, bytes)
const tape = new Timeline(sim, {capacity: 3600, interval: 15, maxHistory: 8 << 20})
tape.step(1)
tape.step(2)
tape.seek(1)
tape.forward()   // replay input 2
tape.seek(1)
tape.step(4)     // replace the future
console.log([...tape.commands()]) // [1, 4]
tape.dispose()
```

Step, reset and seek through the timeline while it owns the simulation. Read the simulation for rendering. The interval sets the maximum number of steps to recompute from a nearby snapshot. A command occupies four bytes in addition to the snapshot budget. The first retained tick advances as either ring wraps. Use `earliest` and `latest` for the slider, and `bytes` for the allocated numeric buffers. When `earliest` is positive the retained input is a suffix. To export a complete session, save earlier commands elsewhere before they expire. See [Night Post](../examples/dispatch/README.md) for playback, pause, input and takeover.

## Build a start menu

Use `node tools/menu.mjs .tmp/menu.html` from a source checkout and open the result offline. The visual editor uses the actual Night Post board, actor positions, camera and render path. Add pages and controls, reorder the list with drag and drop or the arrow buttons, change the panel and choose an icon. Select a button in the preview to edit it. Test mode checks navigation and reports what each action would do. Save the JSON to keep editing later. Undo retains 64 edits in memory.

The game download includes a playable copy of Night Post with that menu. Pick an example route or play with the keyboard or touchscreen. Press M or open the help dialog and choose the menu button to return. The speed control changes playback pacing between 25% and 100%. Simulation steps and recordings keep their original tick rate. Optional switches hide guidance or drone labels. Controls are remembered while returning to the menu in the same game tab. The stand-alone example keeps its original interface when the menu is absent.

For a different game, save a layout as JSON and bind named actions to your own code. The menu renderer accepts a positioned parent of any size. Place the game and the menu in separate siblings. While a blocking menu is open, suspend simulation, suppress gameplay key handlers and make the game container inert. Do not make the menu's parent inert.

```js
import { mountMenu, menuRoute } from '@veyra-lang/engine/ui'

const layout = {
  version: 1,
  theme: { align: 'left', width: 320, accent: '#efb95b' },
  pages: [{
    id: 'start', name: 'Start menu', items: [
      { id: 'tag', type: 'title', text: 'Night shift' },
      { id: 'help', type: 'switch', text: 'Show hints', value: true },
      { id: 'begin', type: 'button', text: 'Play', action: 'play',
        variant: 'primary', icon: 'play-fill' },
    ],
  }],
}
if (!menuRoute(layout, ['play'])) throw Error('The player cannot start')
const menu = mountMenu(overlay, layout, {
  trapFocus: true,
  onAction({ action, values }) {
    if (action === 'play') {
      menu.dispose()
      startLevel(values.help)
    }
  },
})
```

A layout can hold up to eight pages of up to 24 components each. `title`, `badge`, `text`, `button`, `switch`, `range` and `divider` form a responsive column with left, center or right alignment. A range uses integer percentages from 0 to 100 with optional narrower limits. Objects and fields are checked by `inspectMenu` before mounting. Component IDs are unique across all pages. Use letters, digits, underscores or hyphens, starting with a letter, at most 32 characters. Actions can be names, a `page:settings` link or `back`. The first page is the entry point. The path check finds a shortest route to an accepted action even through a cycle. Unreachable drafts can be saved as JSON but the editor refuses to build a game without a route to play or demo.

You can call `open(id)`, `back()`, `focus(id)` and `dispose()` on the returned view. Provide `values` from a previous view with the same controls to restore them. A submenu gets a Back button if none is present. Set `backLabel` to localize it. Escape returns to the previous page and restores the focus that opened it. At the root it invokes the optional `onCancel`. Passing `onSelect` changes the view to edit mode. The preview and the downloaded game use the same renderer inside a shadow root.

### Local icon catalog

The icon picker contains 80 vector symbols from [Bootstrap Icons 1.13.1](https://github.com/twbs/icons/tree/v1.13.1), curated for game menus. The file `packages/engine/ui/bootstrap-icons.json` includes the original copyright and MIT notice, which also travel with the editor and game. Use `findIcons('map')` or `findIcons('карта')` to search by English ID or Russian words. A menu stores a catalog ID for each chosen icon. It cannot introduce external markup. This is a local collection limited to menu icons. It has no commerce, user uploads or public distribution service.

To regenerate, install `bootstrap-icons@1.13.1` in a separate folder with npm and run `node tools/menu-icons.mjs path/to/node_modules/bootstrap-icons --check`. Omit `--check` to regenerate the data. No install is needed to read it.

## Translate the browser player

```js
import { createTranslator } from '@veyra-lang/engine/locale'
const language = createTranslator({
  en: { 'values.mail': 'Parcels', parcels: { one: '{count} parcel', other: '{count} parcels' } },
  ru: { 'values.mail': 'Посылки', parcels: {
    one: '{count} посылка', few: '{count} посылки', many: '{count} посылок', other: '{count} посылки'
  } },
}, { locale: 'ru-RU', fallback: 'en' })
const message = language.text('parcels', { count: 5 })
```

Pass the translator as `language` when starting the browser player. Use `app.setLocale(tag)` to refresh controls, HUD and frame text. Catalogue keys include `graphics.id`, `events.id`, `labels.id`, `values.id` and `units.id`. Choose a plural variant with a numeric count or value. Messages use plain text. Missing translations fall back through the language and configured catalogue, then the supplied original string. Language selection never changes the simulation, recording or current step. The complete two-language game is in `examples/dispatch`.

## Rebind controls while playing

Use `@veyra-lang/engine/input` to keep device preferences separate from commands in a recording. Give it an ordered list of up to 30 actions. For a board game use its original list of at most ten actions so the remaining bits still hold the pointer. Supply up to eight physical codes for each device on each action. The caller translates touch regions to short IDs.

```js
import { createInputMap } from '@veyra-lang/engine/input'

const map = createInputMap([
  { id: 'jump', keys: ['Space'], pad: ['south'], touches: ['one'] },
  { id: 'dash', keys: ['KeyX'], pad: ['west'], touches: ['two'] },
])
map.key('Space', true)
map.key('Space', false)
map.touch(9, 'two')
const first = map.read() // down 2, pressed 3, released 1
map.touch(9, null)
map.bind('jump', 'keys', 0, 'KeyX', { swap: true })
const saved = JSON.stringify(map.snapshot())
map.restore(JSON.parse(saved))
```

Pass a `PadFrame` from `@veyra-lang/engine/gamepad` to `map.gamepad(frame)`. Pass null on loss or handoff. Buttons have the same names as `Pad`. Stick directions use an axis and a sign, for example `leftX-`. The default activation threshold is 0.55 and the release threshold is 0.35. Call `read()` once per simulation tick. Use `down | pressed` to include short taps or `read(false)` for a preview that leaves edges pending. On blur call `reset()`. Pass true to suppress held controls until release.

Use `owner(device, code)` to inspect conflicts. Replacing an occupied slot requires explicit swapping. Pass null as a code to erase a slot. A validated import or binding change clears pending edges and blocks held controls. The profile format checks the action IDs in order. Applications choose the storage key, validate any reserved menu keys and handle browsers that deny access to storage.

Run `node tools/dispatch.mjs` and open `.tmp/dispatch.html`. Press K to change buttons. Escape cancels capture and the reset button restores the defaults in the draft. Changes take effect on save. The arrow and stick bindings in this game are rotated to world directions before recording.

## Locate a sound in the scene

Use `@veyra-lang/engine/spatial` for a moving mono source. The listener and source can be render nodes, plain XYZ points or objects with a position, forward and up. A camera looks along its local minus Z axis. Parent transforms affect the origin and orientation. Volume uses world distance. A cone, if supplied, uses full angles in degrees and a gain outside the outer angle.

```js
import { createSpatialAudio } from '@veyra-lang/engine/spatial'

const sound = createSpatialAudio(camera, { groups: ['machine', 'events'] })
// Inside a button handler
if (await sound.resume()) {
  sound.play('gate', gateNode, {
    group: 'events',
    referenceDistance: 3,
    cone: { inner: 80, outer: 170, outerGain: 0.25 },
  })
  sound.setVolume('machine', 0.4)
}
// After changing the camera or a source
sound.update()
// At teardown
await sound.dispose()
```

Choose the default equal-power stereo graph or set `model` to `'HRTF'` for the browser's binaural panner. Supply a fresh context with a default listener when rendering HRTF into an existing graph. The engine leaves the context listener and the lifetime of caller-owned contexts alone. Audio starts only after resume. Changes to group levels affect sources that are already playing. `smoothing` sets the time constant in seconds, zero applies changes immediately. The default limit is 16 active voices and the upper limit is 64. A new voice retires the oldest when the pool fills. A failed start keeps the existing voices.

A custom clip has `{ samples, rate }` with normalized mono Float32 samples, 8 to 96 kHz and up to 30 seconds. Use the returned voice's `rate`, `volume`, `active`, `levels` and `stop()`. For a device-free event mix, call `positionCue(cue, listener, source)` before `renderPCM`. It uses the original cue power and timing with the new pan and attenuation. `spatialLevels` exposes linear left and right levels before voice and group volumes. The PCM path places each cue once. Live movement, smoothing and binaural filters need Web Audio. The fixed-step simulation never reads back audio state.

Run `node tools/spatial-browser.mjs` for device-free tests in two browsers or `node tools/beacon.mjs` to hear a moving boat. The boat's separate noise generator is in the example. It starts muted.

## Let the player set the pace

A game may accept a destination on any tick and only move at fixed decision points. Wrap its existing `Timeline` in `createTurns` from `@veyra-lang/engine/app`. Choose an interval from 1 to 600 ticks and the first decision tick from 1 to that interval. The wrapper holds no extra simulation or command history.

```js
import { createTurns } from '@veyra-lang/engine/app'

const turns = createTurns(tape, { first: 1, every: 6 })
turns.advance(word) // inject word, then run with zero until the next decision
turns.back()        // retain recorded future
if (turns.canReplay) turns.replay()
```

The count of completed decisions is `turn`. The distance to the next one is `remaining`. An outcome can end an advance early. Each completed tick is committed through the ordinary timeline. A trap preserves the preceding successful steps. Back and replay respect partial intervals and the oldest retained checkpoint. Giving a new order after going back starts a branch.

Open `.tmp/dispatch.html#turns` after building the delivery example. The grid uses one keyboard tab stop, arrow navigation, labelled destinations and an announcement on every decision. It reads the same collision cells, parcel flags and drone positions as the 3D renderer. It can run with both graphics APIs disabled. The browser test uses keyboard events through all 48 moves and checks the final state against the recorded delivery. Automatic accessibility checks are limited to the tested states and rules.
