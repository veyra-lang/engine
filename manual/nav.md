# Find a way and lead a crowd

`@veyra-lang/engine/nav` finds paths on a grid. A single walker gets a short list of points. A crowd shares one flow field, whatever its size. The search is a Veyra program and gives the same path on every machine.

The grid lies on the ground. Points are `[x, z]` in world units.

## Find a path

`createNav` is ready to use and needs no compiler. Save this as `way.mjs` in a game folder and run it with `node way.mjs`.

```js
import { createNav } from '@veyra-lang/engine/nav'

const nav = createNav()
nav.draw([
  '..........',
  '.####.###.',
  '.#..3333#.',
  '.#..3333#.',
  '.########.',
  '..........',
])
const path = nav.path([0.5, 0.5], [2.5, 3.5])
console.log('length', path.length.toFixed(2), 'cost', path.cost.toFixed(2))
for (const [x, z] of path.points) console.log(x.toFixed(1), z.toFixed(1))
console.log(nav.path([0.5, 0.5], [90, 90]))
```

```text
length 10.16 cost 14.41
0.5 0.5
5.5 0.5
5.5 2.5
2.5 3.5
null
```

`#` is a wall. A digit is slower ground: a cell of weight 3 costs three times as much. Weights go from 1 to 64. Use `set(cell, weight)` and `weigh({ position, size, weight })` to change them later.

The search returns the cheapest way over the grid. Then it pulls the path tight, so that walkers do not zigzag. It never cuts through a wall or across ground that costs more.

| Option of `createNav` | Meaning |
| --- | --- |
| `width`, `depth`, `size` | Cells along X and Z, and the edge of a cell |
| `x`, `z` | World position of the lowest corner |
| `diagonal` | `never`, `open` past two free corners, `one` past a wall, or `always` |
| `smooth` | `false` keeps every turn of the grid |

`path` returns `null` if there is no way. `approach` leads to the closest place that can be reached. `see(from, to)` tests a straight line.

## Build the ground from your level

`build` takes the boxes that you also give to the [3D physics](physics3.md). The top of a box becomes ground.

```js
import { createNav } from '@veyra-lang/engine/nav'

const nav = createNav({ width: 40, depth: 24, size: 0.5 })
const boxes = [
  { position: [5, -0.5, 6], size: [10, 1, 12] },
  { position: [11, -0.35, 6], size: [2, 1.3, 12] },
  { position: [16, -0.2, 6], size: [8, 1.6, 12] },
  { position: [5, 1.5, 6], size: [0.5, 3, 8] },
]
const open = nav.build({ boxes, climb: 0.35, radius: 0.4, keep: [2, 2] })
const path = nav.path([2, 6], [18, 6])
console.log(open, 'cells are open')
console.log(path.points.map(p => p.map(v => v.toFixed(1)).join(',')).join('  '))
```

```text
764 cells are open
2.0,6.0  3.8,10.8  5.8,10.8  18.0,6.0
```

- `climb` is the highest step between two cells. Higher edges are walls or ledges.
- `radius` keeps walkers away from walls, ledges and holes.
- `headroom` leaves the way open below a box that hangs high enough.
- `keep` closes everything that cannot be reached from a place, such as the tops of walls.
- `heights` takes one height for each cell, for a landscape. `null` is a hole.

## Lead a crowd

A flow field stores the way to the nearest goal for every cell. One search serves all walkers.

```js
import { createNav } from '@veyra-lang/engine/nav'

const nav = createNav({ width: 24, depth: 12 })
nav.flow(0, [[22.5, 6], [22.5, 2]])
const wall = nav.block({ position: [12, 5], size: [1, 9] })
nav.refresh(0)

const crowd = Array.from({ length: 200 }, (_, i) => [1 + (i % 10) * 0.5, 1 + Math.floor(i / 10) * 0.5])
let ticks = 0
while (crowd.some(p => nav.steer(0, p).left > 1)) {
  for (const p of crowd) {
    const { direction } = nav.steer(0, p)
    p[0] += direction[0] * 0.05
    p[1] += direction[1] * 0.05
  }
  if (++ticks === 60) nav.unblock(wall)
  nav.refresh(0)
}
console.log('all home after', ticks, 'ticks')
```

```text
all home after 441 ticks
```

`block` adds a box or a circle that moves, such as a crate or a closed door. Obstacles may overlap. Call `move` each tick. It changes the grid only after a quarter of a cell. `refresh` renews the field only if the grid changed.

The field knows the ground, not the other walkers. Give walkers a body in the physics world, or push them apart yourself.

## Use it from Veyra rules

Name the library in `game.json`. Its functions start with `nv`.

```json
"libraries": { "nav": { "cells": 1600, "fields": 1 } }
```

```veyra
fn start() {
    nvReset(40, 40, -20.0, -20.0, 1.0)
    nvFieldGoal(0, 0.5, 0.5)
    nvFieldFlood(0)
}
fn walk(i: int) {
    if nvSteer(0, walker[i].x, walker[i].z) {
        walker[i].x += nvToX * 2.0 * PLAY_DT
        walker[i].z += nvToZ * 2.0 * PLAY_DT
    }
}
```

`nvPath(x0, z0, x1, z1)` returns the number of points and writes them to `nvPoint`. `nvBox`, `nvBuild` and `nvKeep` build the ground. `nvBlockBox`, `nvMove` and `nvUnblock` handle obstacles, `nvFieldOld` tells when to flood again.

The game in [examples/hedgehog](../examples/hedgehog/README.md) leads its beetles this way, around crates that the player pushes.

## Try it with an agent

> Add six snails that walk from the pond to the lettuce on a flow field. Let me drag two logs, and make the snails walk around them. Grass is slow, the path is fast. Add a rule test that every snail arrives, and show me a picture with the logs in the way.

## Know the limits

Milliseconds on maps with 25 % scattered walls. A path connects two random places.

| Map | Path, median | Path, slowest 5 % | Flow field | 1000 walkers steer |
| --- | --- | --- | --- | --- |
| 64 × 64 | 0.15 | 0.6 | 1.1 | 0.4 |
| 128 × 128 | 0.5 | 2 | 5 | 0.5 |
| 256 × 256 | 1.8 | 6 | 20 | 0.5 |
| 512 × 512 | 6 | 22 | 90 | 0.5 |

Measured on one shared core of a 2.1 GHz Xeon server with Node 22. Repeat it with `node tools/nav-bench.mjs`. Renew a large field when the grid changes, not in every tick.

- The cost of a path is the exact optimum of the grid. Tests compare it with a plain Dijkstra search. After smoothing, paths were 2 % longer on average than the best path at any angle, on small maps full of scattered walls.
- `createNav` holds 16,384 cells, 4 fields and 256 obstacles. `navSource` goes up to 262,144 cells.
- A grid holds one floor. The separate triangle mesh below supports overlapping floors.
- All walkers of a grid share one radius.

## Keep a frame responsive during a flood

Use `planFlow` to split the same calculation over several updates. Pass new targets to replace the goals. Omit targets to refresh the existing field. Keep using the previous complete field, or hold walkers still when a door may have closed. Combine movement with collision checks. An old field cannot know the route around a new wall.

```js
import { createNav } from '@veyra-lang/engine/nav'

const nav = createNav({ width: 100, depth: 100 })
const task = nav.planFlow(0, [[98.5, 98.5]])
while (task.status === 'pending') task.step(2048)
console.log(task.status, task.visited)
```

```text
done 10000
```

In a game, call `task.step(2048)` once per update. The budget counts seed cells and settled cells. The final step also publishes the whole grid in one linear pass. Point validation and sorting happen when the task is created. Measure the longest step as well as total time. Smaller budgets spread more work across updates and increase the time until the new route is available.

Each grid has one search heap. Another search, a map change or a restore invalidates unfinished work. If the status is `stale`, start a new task with the latest targets. Use `task.cancel()` to abandon a pending search. Neither case publishes a partial field. A snapshot includes the simulation scratch state. A JavaScript task handle cannot be resumed after a restore. After writing raw weight or height cells, call `nav.changed()`. Do not modify the kernel's goal or search arrays during a task.

## Avoid nearby walkers

```js
import { createCrowd } from '@veyra-lang/engine/crowd'

const crowd = createCrowd({ width: 20, depth: 12 })
crowd.nav.flow(0, [[18.5, 5.5]])
crowd.nav.flow(1, [[1.5, 5.5]])
const east = crowd.add([2.5, 5.5], { field: 0, speed: 2 })
const west = crowd.add([17.5, 5.5], { field: 1, speed: 2 })
for (let i = 0; i < 600; i++) crowd.step()
console.log(crowd.position(east)[0] > 16, crowd.position(west)[0] < 4)
```

```text
true true
```

Each tick advances 1/60 second. All walkers predict close encounters from the same starting positions, then move in stable ID order. `crowd.pairs` counts candidate neighbours. `crowd.route(id, field, speed)` changes the destination field and optional speed. A speed of zero gives a stationary obstacle. Remove agents with `remove(id)`. A later spawn can reuse that ID.

Use the grid's `snapshot` and `restore` for the entire crowd. After editing a grid, refresh affected fields and ensure no walker is inside a newly closed cell before stepping. Clear agents before resetting the grid. The solver checks the path of each centre. Build the grid with enough wall clearance for the largest walker. Radii range from 0.01 to 0.35 cell widths. Speed is limited to twelve radii per second. Local avoidance cannot promise progress through a blocked corridor or fit unlimited agents at a single goal.

The ready module holds 2,048 agents. For Veyra game rules use `"libraries": { "crowd": { "cells": 4096, "fields": 2, "agents": 256 } }`. This already includes navigation. See [the crowd kernel](../packages/engine/nav/crowd.vey) for `crClear`, `crAdd`, `crRoute` and `crStep`.

## Follow a bridge above another route

Use `@veyra-lang/engine/navmesh` for several storeys, sloped walkways and irregular boundaries. Pass an authored walkable surface in world coordinates. The input is an XYZ triangle list or indexed triangles. The engine joins shared edges, rejects non-manifold overlap and excludes slopes beyond 50 degrees by default. Vertices with identical XYZ coordinates are welded unless `weld: false`. A floor and a bridge sharing XZ do not connect across an elevation gap.

```js
import { createNavMesh } from '@veyra-lang/engine/navmesh'

const mesh = createNavMesh({
  positions: [0, 0, 0, 0, 0, 3, 3, 1, 0, 3, 1, 3],
  indices: [0, 1, 2, 2, 1, 3],
})
const from = [0.3, 0.1, 0.5]
const to = [2.4, 0.8, 1.9]
const route = mesh.path(from, to)
console.log(route.points, route.length)
mesh.setCost(1, 0)
console.log(mesh.path(from, to))
mesh.reset()
```

`locate([x,y,z])` projects vertically to the closest open face within `snap` world units, 0.5 by default. Either endpoint outside that distance or an unreachable goal returns null. A route records the ordered faces, visited count, mesh revision, world-space points and length. The method first tries a straight walk across adjacent open edges for uniform costs. It keeps intermediate height changes. A detour or a custom weight uses the Veyra A* kernel on triangle centres, then shortens the route through its sequence of portals. A degenerate corridor can fall back to edge midpoints. The reported cost belongs to the chosen centre route. It is separate from the length of the final path. Set `straight: false` to always search the centre graph.

Costs range from 1 through 64, with zero for a closed face. Use `setCost` to close a doorway or price difficult ground. A route from an older revision may need recalculation. Pass `minWidth` to reject short portal edges. Prepare the surface for your agent's clearance and headroom first. Width alone cannot guarantee clearance from corners. The builder expects a walking surface, without automatic obstacle subtraction, jumps or a voxel bake from scenery. Grid crowds keep using their original flow fields.

The ready modules support up to 262,144 triangles. `navMeshSource('', { faces: 4096 })` embeds a custom-sized graph search in another Veyra program. Use `bindNavMesh(vm, options)` to supply the validated network to that program. A native host can fill the same centre and directed edge arrays and call `nmFind`. The host handles projection and portal smoothing. See `tests/navmesh.test.mjs` for exact costs, narrow gates and multiple elevations.

## Behavior trees

Use `@veyra-lang/engine/behavior` to turn facts into one current action per agent. The tree compiles into the game, so a replay can restore the decision together with the position, the blocked cells and an unfinished wait. The [Night Post example](../examples/dispatch/README.md) combines it with the navigation grid and ECS.

```js
import {createBehavior} from '@veyra-lang/engine/behavior'

const bots = createBehavior({
  agents: 32,
  tree: {selector: [
    {sequence: [{if: 'visible'}, {action: 'chase'}]},
    {sequence: [{if: 'trail'}, {wait: 2}, {action: 'search'}], memory: true},
    {action: 'patrol'},
  ]},
})
bots.step(0).action                      // patrol
bots.step(0, ['visible']).cancelled      // patrol
bots.step(0, ['trail']).action           // null during an internal wait
bots.step(0)
bots.step(0).action                      // search
bots.step(0, [], 'success').status       // success
```

A selector tries children until one succeeds or keeps running. A sequence tries children until one fails or keeps running. Both start from their first child each tick. Use `memory: true` to resume the running child and skip completed siblings. Use a reactive sequence to recheck a guard such as `{if:'visible'}`, or `{unless:'asleep'}`. In a chain of tasks that take many ticks, remember the active task to avoid restarting the first task.

The application executes the named action. The next call can supply `'running'` (the default), `'success'` or `'failure'` for that action. The `cancelled` field reports an interruption. The host should stop the previous action before starting another. A wait consumes its own ticks and takes no response. A completed root restarts on its next tick. Slots are numbered from zero. Call `reset(slot)` before assigning a slot to another agent. Use `snapshot()` and `restore(token)` on the same instance. External work such as audio needs separate cancellation.

Put the options under `libraries.behavior` in a game folder. Within Veyra, call `btStep(i, BT_IF_visible | BT_IF_trail, BT_RUNNING)` with a mask of current facts. A positive action code such as `BT_DO_chase` requests work. Other possible results are `BT_WAIT`, `BT_SUCCESS`, `BT_FAILURE` and `BT_INVALID`. Read `btAge[i]` and `btCancel[i]` after a valid step. The library stores three integers per slot. The maximum is 262,144 slots, 255 nodes, 24 levels, and 31 facts per tree. A project can impose tighter code and memory limits.

## Return every cell on a route

`grid.cellPath(start, goal)` accepts two row-major cell IDs and returns an `Int32Array` with both endpoints, or null for a blocked endpoint or unreachable goal. It keeps each tile even if the usual path would smooth several turns. The Veyra function `nvCellPath` returns the number of entries in `nvTrail`. Other searches share the heap and the same output lane. Copy the result before starting a second search.

For many queries over stable four-neighbour maps, request the optional `@veyra-lang/engine/routes` distribution.

```js
import { createRouteGrid } from '@veyra-lang/engine/routes'
const grid = createRouteGrid()
grid.draw(['......', '####..', '......'], {diagonal:'never'})
console.log(grid.prepareRoutes())    // true
console.log([...grid.cellPath(0,12)])
grid.set(4,8)
console.log(grid.routesReady)        // false
console.log(grid.cellPath(0,12))     // uses the ordinary weighted solver
```

Preparation scans a uniform-cost grid to mark connected regions and the next useful turn in each direction. It returns false for diagonal moves, varying costs or adjacent open cells separated by an impassable height step. The ready grid has 16,384 slots. Four direction tables and one region table cost 20 bytes per capacity slot. Use `routesSource` or `libraries.routes` for other capacities. This library already includes the base navigation code.

The index caches no paths. Repeated queries can choose different endpoints. On an open square a vertical move followed by a horizontal move can be reordered to horizontal then vertical, unless a wall blocks the other corner. Repeated swaps preserve length, so at least one shortest path has only forced vertical-to-horizontal turns. Column scans record those turns. Row scans stop when a column can lead to one. The destination column and destination can interrupt a run. Search uses the original heap and expands straight runs back to every tile. Equal-cost ties can therefore differ from ordinary A*. See [Jump Point Search Pathfinding in 4-connected Grids](https://arxiv.org/abs/2501.14816) for the underlying idea.

Call `prepareRoutes()` again after edits. Until then, `cellPath` falls back to ordinary search. After direct array writes, call `grid.changed()`. Snapshots include the tables. Within Veyra the calls are `rtBuild()`, `rtReady()` and `rtCellPath(start,goal)`. The ordinary world-space `path` and flow-field calls do not use the index. For a single route it may cost more to prepare the tables than to search directly.
