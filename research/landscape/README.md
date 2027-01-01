# Engine survey

The snapshot covers 123 projects including Veyra. It includes general engines, creative platforms, graphics and gameplay libraries, focused tools and physics or navigation modules. It is a deliberately broad sample. Internal engines at game studios and undocumented console SDKs cannot be audited from public pages.

Run `node research/landscape/catalog.mjs .tmp` to generate two UTF-8 CSV files. The first has a row for every test and a column per project. The second keeps the source, qualification and status for each assessed cell. `node research/landscape/report.mjs ..` builds the Russian interactive report beside the engine checkout using the same facts and saved measurements. Build the stand-alone player with `node tools/beacon.mjs ../Veyra-Beacon.html`.

## Open the interactive version

Run `node tools/showcase.mjs` from the repository root to build all of the example files and `.tmp/showcase/Veyra-Engine.html`. Pick a use case in the comparison tab or select individual requirements. The ordering first counts directly supported requirements. Partial support and missing evidence remain visible. The project catalogue includes both full engines and libraries that solve one particular problem. Scores cannot be interpreted as a universal ranking. Export the chosen set as CSV to keep it with a design decision.

The first report tab includes a local timing panel. It reads the precompiled reference and current physics kernels from the same file. Each run checks both results, stays on this machine and exposes the individual sample times in a JSON download. No test starts without an explicit button press. The source archive retains compressed copies of the two reference files with hashes checked at build time. A processor-specific timing cannot be extrapolated to every device.

[checks.mjs](checks.mjs) maps selected cells to an actual test or experiment. The detailed CSV adds the test path, one captured result when present, and the corresponding report section. These are deliberately distinct from the primary reference. A reproducible subset is useful even when a platform feature, such as device deployment, remains conditional. The command-line guide describes the optional third-party dependencies. Browser observations are based on local builds and exact versions in the timing JSON.

## Read the evidence

Each line of `criteria.txt` names a capability and a practical acceptance check. A citation establishes the documented capability. It does not mean that the acceptance check ran in that product. Some sources describe optional packages or target devices with their own requirements. Consult the linked documentation for applicable versions, licenses and build requirements.

In `engines.json`, a source applies to the listed tags. A plain tag denotes documented support, a tilde marks a partial path, an integration or a condition, a minus indicates a documented limit, and an asterisk indicates work added here. Missing evidence stays unknown. A library for one task will have many unreviewed cells. A total of positive cells would mostly measure documentation coverage and scope. No overall score is computed.

The Veyra column combines the public interfaces of this worktree with its manual and tests. The original reference revision is `f068e70f545b33e67a5d64c3ee269010c63578bd`. Local paths refer to that repository with these changes. Review notes and test recipes describe which subsets were exercised. Production deployment, the behavior of a real phone and approval to ship on any store or console are separate questions.

[Measurement procedure and raw data](../scale/README.md) include cold preparation, repeated work and counterexamples. Only the named implementations in each result were executed.
