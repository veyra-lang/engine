# Lantern Circuit

Run `node tools/rooms.mjs .tmp/match.html` and open `.tmp/match.html` for a local practice run. The second player and match authority run in a worker. To try two human players run `node examples/rooms/server.mjs 0`, open the printed address twice and join the queue in each window. Stop the local server with Ctrl+C.

Press Up or W to switch orbits. Use Space for a dash. Catch the other moth during a dash to take a spark. The screen also offers touch controls. An authoritative match takes 1,200 steps at 60 Hz. After the finish, download the confirmed recording from either window.

`prepareGame` compiles the rules in [lantern.vey](../../web/studio/rollback/lantern.vey). The queue pairs connections and the authority owns the clock, player assignment and final record. Clients may predict up to 36 frames ahead. The two-bit input mask admits only switching and dashing. The local sample has no account service or public listener. Use a real identity service before hosting a shared public match.

Run `node --test tests/rooms.test.mjs` for match state, order, late inputs and cleanup. `node tools/rooms-browser.mjs` plays the browser version in both practice and connected modes. See the [engine runtime guide](../../manual/game-runtime.md) for integration.
