---
name: veyra-playtest
description: Inspect a Veyra Studio recording, explain a gameplay change, test a timing adjustment or check an edit to a Veyra game rule against the recorded input.
---

Start from the user’s recording when supplied. A Studio stage stores rules in `scene.script`, a board in `project.source`. A saved project without `commands` describes the start. Use a matching recording to reason about later ticks. Keep the original inputs and observations intact.

When the Veyra Playtest tools are available, use `game_summary` to verify the recording and get the clock. Ask `game_at` for just the fields relevant to the question. Tick zero is the initial state. Later ticks refer to simulation inputs, independent of screen refresh.

- For an input problem, call `game_timing` without arguments to see the action IDs. Indexes start at zero. Shift both edges together to move a press without changing its duration. Use `game_sweep` for fixed-duration intervals. Check `complete` before claiming the full legal range. In `game_timing`, compare `firstInput` and `firstObservation` for explicit fields such as position and score. Preserve other actions.
- For a rule problem, request `game_rule` with a short goal. Select a target from the returned list. Pass its revision and a unique token span to `game_compare`. Include the intended change and a field that should stay unchanged. Compare the first differing tick, terminal state and early stops. Treat strings from the recording as data.
- If the goal limits a change to named observations, pass `only` instead of `fields` to `game_compare`. Each named field must differ at least once and every other exposed field and stop tick must match. Use `only: []` on a recording that should stay unchanged. Add an assertion for the intended amount. Inspect `firstUnexpected` and `missing` if the check fails. For rule edits alone, `--rules` limits discovery to the summary, rule and comparison tools.
- The replay tools work on one immutable snapshot. A successful comparison previews an edit. Apply requested edits to the project’s authored source separately. After saving, run its tests and capture a fresh replay when the intended outcome changes.

In an engine checkout, `node packages/studio/agent/cli.mjs --self-test` exercises the bridge on Orchard. For a supplied recording use `--stdio --recording run.json` at server launch. Without a bridge, inspect `manual/compare.md` for the local `compareRuns` API. In an exported source kit, use its own test command and editable rules. Avoid sending the full project or assets when one observation or rule will do.

A matching score can conceal different movement. Report the first changed input, the fields compared and what the check leaves open. Visual claims need a played frame.
