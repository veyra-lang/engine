# Kite Post

[Fly the Stamp Rally](https://veyra-lang.github.io/veyra/games/kite-post/) · [Air routes](https://veyra-lang.github.io/veyra/games/kite-post/?book=1) · [Pilot’s guide](../../manual/character.md) · [Project ZIP](https://veyra-lang.github.io/veyra/games/kite-post/project.zip)

## Edit a delivery

The 50 campaign flights have three legs each. In [circuit.mjs](./circuit.mjs), look for the second trip.

```js
['Pencil sketch', 'p5= o3= p4=', 0]
```

The first and last hoops require a postmark. The middle hoop is optional. In `p4=`, `p` selects Stamp, `4` puts the destination in the centre lane and `=` centres the seal. Change just the last sign to `+` to move the final seal right. Rebuild and fly **Pencil sketch** again. The last number outside the pattern controls the crosswind.

| Source                                                                | Try here                                                              |
| --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [air.vey](./air.vey)                                                  | Check which hoops require a seal and which moves count.               |
| [routes.mjs](./routes.mjs)                                            | Rebuild a route and replay recorded controls before accepting a time. |
| [book.mjs](./book.mjs)                                                | Compare a fast flight with a full stamp and choose a district.        |
| [districts.mjs](./districts.mjs) and [landmarks.mjs](./landmarks.mjs) | Find the scenery and flight markers.                                  |
| [Pilot controller](../../packages/engine/character/README.md)         | Reuse the movement and camera in a different scene.                   |

## Run the checks

From the project ZIP, open `docs/character/index.html` for offline play. Use `npm ci`, `npm test`, then `npm run build` from the extracted root to rebuild it.

In the full engine checkout with dependencies installed, run the following commands.

```sh
node web/character/build.mjs
node --test tests/character-rally.test.mjs
node tests/character-rally.browser.mjs
```

The first test file flies every delivery. The browser check needs Playwright Chromium with WebGL 2. It sends keyboard and touch events and checks the result after a miss, a retry and a return to the book.

## Open the right mode

- `?campaign=1` continues at the next open delivery. The Stamp Rally book lets you revisit earlier flights.
- `?book=1` offers four independent air routes. Choose one even on a fresh save.
- `?lesson=camera` shows how the camera moves when the pilot backs into a wall.
- `?tab=code` opens the movement editor. Choose **Run rules** to apply your changes.
