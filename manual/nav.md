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
- There is one floor. A bridge or the room below it can be open, not both.
- All walkers of a grid share one radius.
