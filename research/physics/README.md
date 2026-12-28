# Physics timings in the engine guide

[Atlas](https://github.com/veyra-lang/labs/tree/main/bench/atlas) uses the same algorithms, generated from one small common subset. Its [primary report](https://github.com/veyra-lang/labs/blob/main/results/atlas.json) includes the recording date and build flags. The site shows three selected tasks on the primary input on which Veyra led. [Explore every outcome](https://veyra-lang.github.io/veyra/benchmarks/) before drawing a conclusion about a language. The engine site omits CPython because it runs in a separate process and the chart focuses on the compiled implementations and the local V8 host.

The [subset](observations.json) keeps all samples for those rows, including Python and the previous compiler. The extraction fixes the task names and stores the full source file’s SHA-256. A new measurement needs an explicit import. The site build only reads the local file. Use the same Labs revision as the recorded study if the latest run has changed.

```sh
node tools/physics-study.mjs
node tools/physics-study.mjs --compare ../labs/results/atlas.json
```

The local checker reconstructs each per-call value from nanoseconds and batch size and verifies its median. The [full verifier](https://github.com/veyra-lang/labs/blob/main/bench/atlas/verify.py) also checks the answers, batch calibration, artifact digests and 95% intervals. The interval pairs the two measurements made in the same round. It does not account for comparing multiple tasks, other machines, frame presentation or time to load an application. Native Go has its own harness. The web run uses Node and V8. The only JavaScript result in the web chart is TypeScript after erasing types.

To update the evidence, verify the entire Atlas suite first. Then run `node tools/physics-study.mjs --import ../labs/results/atlas.json`. Review all changes to the report and its interpretation. Retain the same workloads across releases.
