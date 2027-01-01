# Shared scene

For two windows on one machine, run `node tools/pair.mjs` and open `.tmp/pair.html`. Select “Второе окно” in the first window and keep it open while editing. The first window owns the room. An independently opened file creates a different room.

For two local browsers, run `node examples/pair/server.mjs 0` and open the printed address in both browsers. The server binds to loopback. A second argument can supply an existing Studio project file. Stop the server with Ctrl+C.

1. In both windows select the same object. Change its position in one and its colour in the other. Both properties should remain.
2. While editing a property, change that same property in the other window. Resolve the conflicting value before continuing.
3. Undo a local change. Another editor's later change to that property must remain protected.
4. Download the shared project, load it in Studio and save it before closing the room.

The [coediting API](../../manual/prefabs.md) validates complete projects and per-property revisions. This example keeps one in-memory room and no user accounts. `node --test tests/coedit.test.mjs` and `node tools/pair-browser.mjs` cover both successful and rejected edits.
