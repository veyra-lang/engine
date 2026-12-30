# Veyra and JavaScript

The rules of a game are in Veyra. The program around them, which talks to the browser, is in JavaScript. There is much more JavaScript than Veyra in this repository, and this page says why.

<!-- node tools/languages.mjs -->
| Part | Veyra lines | JavaScript lines | Veyra share |
| --- | --- | --- | --- |
| Engine | 12,000 | 27,600 | 30 % |
| Mimo & the Moonwheel | 10,500 | 21,000 | 33 % |
| Studio | 100 | 22,000 | 1 % |
| Other games and pages | 1,900 | 13,200 | 13 % |
| Tools and tests | 0 | 34,200 | 0 % |
| Together | 24,500 | 117,900 | 17 % |
<!-- end -->

The table counts written code and skips empty lines. It leaves out files that a tool wrote, the compiler in `vendor/`, style sheets, type declarations and the native code of the ports. Shader text inside a JavaScript file counts as JavaScript. `node tools/languages.mjs` counts again and a test fails when the table is out of date.

GitHub does not know the Veyra language. The language bar on GitHub leaves out every `.vey` file, so it shows a larger share of JavaScript than this table.

## What is in Veyra

- The rules of every game: movement, contacts, timing, scores, wind, waves and the camera.
- The [3D physics](physics3.md), the [path search and crowds](nav.md) and the gamepad filters.
- The choice of what to draw: the engine moves whole scenes, tests them against the view and lowers the resolution when a display falls behind.
- Shapes of the renderer, light fields and the triangles of a baked scene.
- Most of what Mimo's page builds when it loads: the cheese and its garnish, the costumes, paws, fur, food, plants, clouds, road decks and sparks.

These parts are arithmetic over arrays. The same input gives the same result in a browser, in Node.js and in a native game, and a recording can prove it.

## What is in JavaScript

- **Calls to the browser.** WebGL, sound output, the page itself, keyboard and touch events, files and storage. A Veyra program cannot call the browser. It works on its own arrays, and JavaScript reads them.
- **The renderer around those calls.** In a profile of Mimo's ride, nearly all of its time went into WebGL calls and their preparation. Much of its text is shader code.
- **Studio.** An editor is menus, panels, text fields and drag gestures.
- **Files and formats.** Reading GLB, PNG and project files, checking them and writing error messages. This is work on text, names and objects of many shapes.
- **Catalogues.** Lists that say which lamp stands on which island. They hold hardly any calculation.
- **Tools and tests.** They run in Node.js, start browsers and compare files.

## What stays in JavaScript although it is arithmetic

A calculation moves to Veyra only if the result is the same and the player gets a page that is neither slower nor larger. A compiled Veyra program travels inside the page as text, so a short JavaScript loop is often the smaller of the two. These were tried and taken back:

| Calculation | In Veyra | Why it stays |
| --- | --- | --- |
| Vertex normals and animated GLB models | Twice as fast | An exported player grew by 5 KB |
| Built-in sound effects | Three times as fast, 2 ms saved once | A page with sound grew by more than 1 KB |
| Checksums of a rollback snapshot | The same speed | Nothing gained |

Mimo's page is the exception for size. It already carries a large Veyra program and packs it like a ZIP file, so new code there costs little.

## Add a calculation

Write a `.vey` file next to the JavaScript that uses it, with its tests inside. [The triangles of a baked scene](../packages/engine/mesh/pack.vey) are a short example. Add its name to `tools/render-program.mjs` and run `node tools/render-program.mjs`. Compare the old and the new result, the time of a call and the size of the page before you delete the JavaScript.
