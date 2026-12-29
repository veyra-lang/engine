# Change one rule and replay the game

In [Orchard](https://veyra-lang.github.io/engine/studio/index.html#orchard), collect a light. Give each light 250 points. The last gate and the jump should still behave the same. A recorded run lets you check that change without playing the level a second time.

## Test a scoring rule with an agent

> In Orchard, give each light 250 points. Replay the original inputs and show the first score change. Check that the player follows the same path and still reaches the gate.

Open the engine folder in your coding assistant. Use [the playtest skill](https://github.com/veyra-lang/engine/tree/main/skills/veyra-playtest) if your assistant loads skills. In a terminal agent, select the recording at launch. In an editor, open the Veyra rules beside the replay report. Both use the same local tools and test data.

## Start with a known recording

From the engine checkout, run these commands with Node.js 22.18 or newer.

```sh
npm ci
node packages/studio/agent/cli.mjs --self-test
```

The self-test compares a 366-tick run. The first light changes the score from 100 to 250 at tick 45. Three lights are worth 450 extra points. Both versions win, with final scores of 500 and 950. This command checks a proposed edit in memory. It leaves the original game untouched.

## Connect your editor

Add a local Model Context Protocol server in the editor or terminal client you use. Choose standard input and output. Set the command to `node`. Supply each argument separately and replace the example path with your checkout. The client launches this command and exchanges structured messages over the two streams.

```json
{
  "mcpServers": {
    "veyra-playtest": {
      "command": "node",
      "args": [
        "/path/to/engine/packages/studio/agent/cli.mjs",
        "--stdio",
        "--sample",
        "orchard"
      ]
    }
  }
}
```

The surrounding configuration format depends on the client. If the editor has separate command and argument fields, paste the values into those fields. For a Studio recording, replace the last two arguments with `--recording` and the absolute path to the exported recording. Restart the binding after changing the file. The server reads a regular file of up to 16 MiB once. It has no tool for choosing another path, writing files or contacting a network. An assistant can still send returned observations or source to its own model provider. Use the sample before attaching a private project.

## Read the smallest useful result

| Tool | Example input | What comes back |
| --- | --- | --- |
| `game_summary` | `{}` | Clock, object count and final state verified by replay |
| `game_at` | `{"tick":45,"fields":["score","jumps"]}` | Input word and those two observations |
| `game_rule` | `{"target":"onEvent","goal":"Change the light reward"}` | Function, relevant declarations and a revision identifier |
| `game_compare` | Use the edit below with the returned revision | Original checks, first changed tick, both endings and early stops |
| `game_timing` | `{"action":"jump","pressBy":-30,"releaseBy":-30}` | The same jump moved 30 ticks earlier and its effect on the run |
| `game_sweep` | `{"action":"jump"}` | Every range of consecutive wins and misses at the original hold length |

For Orchard, the 100-tick hold succeeds with a press at ticks **59 through 132**, inclusive. The corresponding release ticks are 159 through 232. The original press is at tick 90. At 120 ticks per second the player can press 31 ticks earlier or 42 ticks later and still win. The tool tested all 267 positions and found 74 wins. The two neighbouring attempts are still in play when the recording ends.

Use `game_timing` for one attempt. In a successful early jump the input and the height change while the number of falls can remain the same. `firstInput` reports the first different command. `firstObservation` reports the first difference in the listed fields. It is null if they never change. Select `fields` explicitly when you need particular observations.

A sweep is limited to 600 ticks either side of the press, adjacent actions and the replay step budget. Select a smaller range with `first` and `last` for a long tape. Check `complete` before describing the result as the full legal range.

To find the names of the rules, call `game_rule` with just a goal. To discover actions, call `game_timing` without arguments. The first press of an action has index zero. Tick zero is the initial state before any button is pressed.

```json
{
  "target": "onEvent",
  "revision": "replace with the revision from game_rule",
  "find": "score += 100",
  "replacement": "score += 250",
  "fields": ["score", "playerY", "won"]
}
```

A stale revision, an ambiguous search or a failed assertion stops the comparison. A zero test count means that the recorded comparison carries the evidence for this edit. Add a dedicated rule test when the behaviour must apply to future levels.

## Check that only the score changes

A score can be correct even if the player moves for one tick and returns. Run `node packages/studio/agent/cli.mjs --rules --self-test` to check all 18 observations in Orchard. Only the score should change. Ask for the exact set of observations that should change. Use `only` in place of `fields` in the previous request.

```json
{ "only": ["score"] }
```

This checks all exposed observations at tick zero and after every recorded input. The score must change at least once, everything else must match, and both runs must stop at the same tick. The result gives the first change, both values, the number of differing ticks and the final values. On failure, check `missing`, `firstUnexpected` and `stoppedAt`.

Run a second recording where the new reward should have no effect. Pass `"only": []` there. To inspect selected observations without requiring a change, use `fields`. Its default selects the first sixteen fields. The two options cannot be combined.

A rule check covers the scalar state exposed by the recording. It cannot verify an unexposed buffer, an image or an unplayed branch. Assert the intended reward in a test. A different amount can change the same field. Long recordings with many observations may require several passes within the existing worker deadline.

For a rule-only session, launch the bridge with three tools.

```sh
node packages/studio/agent/cli.mjs --stdio --rules --recording run.json
```

This profile offers `game_summary`, `game_rule` and `game_compare`. Omit `--rules` to inspect individual ticks, move an input or sweep a timing window. The recording remains read-only in either profile. The editable file is `rules.vey`. Additional board modules participate in compilation and revision checks but cannot be selected as the edit target.

## Make the edit permanent

Use the approved change in Studio’s code pane or in the source kit. Keep the original recording as a comparison. Save a separate run and check a miss as well as a win. If the change affects art, collisions or camera movement, inspect the scene at the first differing tick.

For a deeper investigation, use [input timing](playtesting.md), [two-run comparisons](compare.md) or the [language tools](https://veyra-lang.github.io/veyra/guide/mcp.html) for individual Veyra files. The game bridge runs up to two disposable workers at once and stops a worker after 15 seconds. Select up to sixteen fields per request. A long run or a heavy scene may need a shorter recording.
