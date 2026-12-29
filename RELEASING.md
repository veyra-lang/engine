# Verifying Veyra Engine

Start in a clean checkout of the revision to release. Use Node.js 22.18 or newer, npm and a C11 toolchain. The build reads the pinned local compiler. Each run of `npm run verify`, including its browser and release variants, creates a new report under `.tmp/checks-*/report.json`. A check stays marked incomplete if it stops early. Verification has no publish step.

## Select a check

| Command | Coverage |
| --- | --- |
| `npm ci` | Resolve the workspaces and the exact development dependencies |
| `npm run verify` | Compiler, generated kernels, physics records, engine and editor tests, replay tools, executable guides, site, links, policy hashes and offline inventory |
| `npm run verify -- browser` | Build and serve the local site on an ephemeral loopback port. Check real rendering, example controls, editor exports, offline use and guide accessibility in Chromium and WebKit |
| `npm run verify -- release` | Run both suites, exercise native hosts, open the editor archives and check the interactive games |
| `node tools/distribution.mjs NEW_FOLDER` | Verify an existing build and make reproducible site and game archives. Unpack both to memory and compare every file |

The browser checks use the Playwright version in the lockfile. Install its browsers with `npx playwright-core install chromium webkit` and use a graphics-capable machine. The release suite also needs a C++17 compiler and the tools for the selected desktop target. Use [the export guide](manual/ports.md) for additional platform requirements.

## Continuous integration

The [verification workflow](.github/workflows/check.yml) runs on pushes and pull requests in fresh Linux, Windows and macOS checkouts. It installs the locked workspaces with lifecycle scripts disabled and runs `node tools/ci-host.mjs` followed by `npm run verify`. The host check exports the existing Orchard scene and Sparks board, verifies their inventories and executes the current platform's own desktop player against each recording. The workflow pins Node.js and the two actions. Windows also checks the downloaded Zig archive against its pinned SHA-256 digest.

The jobs need read access to repository contents. They do not publish artifacts or use signing credentials. Browser and device checks remain separate release steps.

## Inspect the downloads

The distribution folder contains `veyra-engine-VERSION.zip` (the site), `veyra-games-VERSION.zip` (five playable examples), `manifest.json` and `SHA256SUMS`. From that folder run `shasum -a 256 -c SHA256SUMS`, or compare the digests using your platform’s SHA-256 tool. Open standalone game HTML files directly. Serve the extracted site from a loopback HTTP origin or a secure host for Studio’s offline worker.

To prepare a local Pages commit, fetch the engine origin, then run `python3 tools/pages.py --compare NEW_FOLDER --prepare`. The command builds from committed files in a clean directory, compares both archives and preserves the existing Pages parent. Add `--first` only when there is no previous Pages branch. It never pushes. The `--offline` and `--cache PATH` flags support prefilled npm caches.

## Test a release

1. Use a fresh project directory for each run. Run the release suite. Check the first failing command in its report before starting the next candidate. Preserve the prior build, its source revision and the last working offline install.
2. Run `node tools/compiler.mjs --compare ../labs` and `node tools/physics-study.mjs --compare ../labs/results/atlas.json` with the matching Labs worktree. Check the compiler revision against the [native export receipts](manual/verified-native-ports.json).
3. Open an exported project without network access. Restore it from the previous release, play a known recording, change a rule and export again. Check the first changed tick, stable project IDs and the recording version. Try a failed download and a clean reinstall with [the offline test](tools/studio-offline-test.mjs).
4. Build real target binaries. Use [the platform checklist](manual/ports.md), including C, C++, JNI, device or simulator, store depot and plugin checks as applicable. Record the OS, compiler and how each build ran. Separate emulator, framework and hardware evidence. A successful export alone does not demonstrate a working game.
5. Produce two independent distributions and compare hashes. Inspect the licenses, file list, target notes and screenshots. Test the sample landing page, manual, wardrobe, mobile touch controls and the first example in the README at the deployed project prefix.
6. Tag the reviewed source. Publish the exact checked site tree on the Pages branch. Verify the served HTML, controls, offline inventory and hashes from the public origin. Verify each downloaded release asset before announcing it. Check npm availability independently in [Labs](https://github.com/veyra-lang/labs).

A platform test can be unavailable. Describe the missing evidence, keep the target labelled experimental and avoid advertising it as a tested release. A regression in a shipping path needs a fix or an explicit rollback. Never upload store credentials, user recordings, application signatures or private build logs.

## Compiler changes

The [compiler lock](vendor/veyra.lock.json) identifies the core revision and every runtime adapter. `node tools/compiler.mjs --refresh ../labs` accepts a local Labs checkout and replaces the reviewed input set. Only files in the prior lock are refreshed. New adapters need explicit review and a lock entry. Inspect removed adapters before changing that set. Keep the workspace package manifest in sync with exported subpaths. Rebuild generated kernels and the editors. Repeat the native platform checks before updating their receipts. A new compiler alone cannot justify carrying over a previous device result.

## Compatibility and recovery

Review candidate changes weekly. Use a fresh patch version for compatible fixes. Bundle changes to project storage or simulation semantics with a migration example in a new minor release. A monthly release is a target when the checks pass. Preserve the previous reader whenever a recording format changes.

For a failed deployment, publish the previous verified site tree in a new commit. Recheck the public files and the offline update flow. Keep existing project data intact. Keep released assets and tags fixed. Publish corrected binaries under a new version, document the affected targets and re-run the case that exposed the problem.
