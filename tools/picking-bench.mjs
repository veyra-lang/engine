// Compare a pinned, unmodified checkout with this one. No dependency on an
// external renderer in the game or in CI. See research/scale/README.md.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { load } from '@veyra-lang/veyra'
import { bindIsland, islandSource } from '../packages/engine/island/index.mjs'
import * as R from '../packages/engine/render/index.mjs'
import { terrain, geometrySet, Instances } from '../web/island/shapes.mjs'

const args = process.argv.slice(2)
const opt = (name, d) => (args.includes(name) ? args[args.indexOf(name) + 1] : d)
const base = opt('--base', '.tmp/scale/base')
const reference = opt('--reference', '.tmp/scale/reference')
const earlier = await import(pathToFileURL(resolve(base, 'packages/engine/render/index.mjs')))
const reps = Number(opt('--rounds', 15))
assert(Number.isInteger(reps) && reps >= 3 && reps <= 100)
const report = {
  runtime: process.version,
  cpu: cpus()[0].model,
  system: [process.platform, process.arch],
  unit: 'ms per ray, all hits',
  rounds: reps,
  samples: [],
}
let three
if (args.includes('--three')) {
  const module = path => import(pathToFileURL(resolve(reference, 'node_modules', path)))
  const T = await module('three/build/three.module.js')
  const { MeshBVH, acceleratedRaycast } = await module('three-mesh-bvh/build/index.module.js')
  const version = name =>
    JSON.parse(readFileSync(resolve(reference, 'node_modules', name, 'package.json'))).version
  report.packages = { three: version('three'), bvh: version('three-mesh-bvh') }
  three = (positions, indices, uv, tree) => {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(positions, 3))
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
    geo.setIndex(new T.BufferAttribute(indices, 1))
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    const root = new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }))
    const ray = new T.Raycaster()
    return {
      name: tree ? 'Three + BVH' : 'Three',
      build: tree
        ? () => {
            geo.boundsTree = new MeshBVH(geo, { indirect: true })
            root.raycast = acceleratedRaycast
          }
        : null,
      cast(x, y, z, dx, dy, dz) {
        root.updateWorldMatrix(true, false)
        ray.ray.origin.set(x, y, z)
        ray.ray.direction.set(dx, dy, dz)
        return ray.intersectObject(root, false)
      },
    }
  }
}

const now = () => performance.now()
const q = (values, p) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
const median = xs => q(xs, 0.5)
function terrainData(n) {
  const v = (n + 1) ** 2
  const positions = new Float32Array(v * 3),
    uv = new Float32Array(v * 2),
    indices = new Uint32Array(n * n * 6)
  let k = 0
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const a = i + j * (n + 1),
        x = 20 * (i / n - 0.5),
        z = 20 * (j / n - 0.5)
      positions.set(
        [x, Math.sin(x * 2) * Math.cos(z * 1.8) * 0.27 + 0.4 * Math.cos(x * 0.7 + z), z],
        a * 3,
      )
      uv.set([i / n, j / n], a * 2)
      if (i < n && j < n) {
        indices.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], k)
        k += 6
      }
    }
  return [positions, indices, uv]
}
function village() {
  const town = bindIsland(load(islandSource()))
  town.reset()
  const count = town.api.buildVillage()
  const shore = terrain(town.a)
  shore.sync()
  const library = geometrySet(shore.lighting)
  const buildings = new Instances(new R.Scene(), library, true)
  buildings.fill(town.a.part, 0, count)
  return { count, meshes: [shore.mesh, ...buildings.pickable] }
}
function group(n) {
  const model = new R.Instances(R.box(), new R.Flat(), n * n)
  const pose = new R.Node()
  for (let i = 0; i < n * n; i++) {
    pose.position.set(((i % n) * 24) / n - 12, Math.sin(i) * 0.4, (Math.floor(i / n) * 24) / n - 12)
    pose.rotation.set(0.2, 0.3 * i, 0.12)
    pose.scale.set(15 / n, 0.3, 14 / n)
    pose.updateMatrix()
    model.setMatrixAt(i, pose.matrix)
  }
  return [model]
}
function veyra(api, name, roots) {
  const r = new api.Raycaster()
  return {
    name,
    roots,
    build: r.prepare
      ? () => {
          r.clearIndex()
          r.prepare(roots, false)
        }
      : null,
    bytes: () => r.indexBytes ?? 0,
    cast(x, y, z, dx, dy, dz) {
      r.ray.origin.set(x, y, z)
      r.ray.direction.set(dx, dy, dz)
      return r.intersectObjects(roots, false)
    },
  }
}
function matrixHit(item, roots) {
  const { point, uv, face, instanceId, distance, object, faceIndex } = item
  const geo = object.geometry
  const num = geo.index?.count ?? geo.attributes.position.count
  return [
    roots.indexOf(object),
    num,
    instanceId ?? -1,
    faceIndex,
    face.a,
    face.b,
    face.c,
    face.materialIndex,
    distance,
    ...[point, face.normal].flatMap(p => [p.x, p.y, p.z]),
    uv?.x,
    uv?.y,
  ]
}
function compareRays(work, roots, rays) {
  let hits = 0
  for (const ray of rays) {
    const standard = work[0].cast(...ray).map(h => matrixHit(h, work[0].roots))
    hits += standard.length
    for (const w of work.slice(1)) {
      const list = w.cast(...ray).map(h => matrixHit(h, roots))
      if (w.name.startsWith('Three')) {
        assert.equal(list.length, standard.length)
        for (let j = 0; j < list.length; j++) {
          const a = list[j],
            b = standard[j]
          assert.deepEqual(a.slice(1, 8), b.slice(1, 8))
          for (let k = 8; k < a.length; k++)
            assert.ok(Math.abs(a[k] - b[k]) < 1e-6, w.name + ': ' + a[k] + ' / ' + b[k])
        }
      } else assert.deepEqual(list, standard)
    }
  }
  return hits
}
// Each implementation receives its own class instances and identical input
// arrays. Passing new Vec3/Geometry objects into the baseline can perturb JIT
// type feedback. This fixture uses only unparented or identity-parent meshes.
function original(node) {
  const g = node.geometry
  const geometry = new earlier.Geometry({
    positions: g.attributes.position.array,
    indices: g.index?.array,
    uv: g.attributes.uv?.array,
  })
  const paint = new earlier.Flat({ side: node.material.side })
  const copy = node.instanceMatrix
    ? new earlier.Instances(geometry, paint, node.count)
    : new earlier.Mesh(geometry, paint)
  if (node.instanceMatrix)
    copy.instanceMatrix.array.set(node.instanceMatrix.array.subarray(0, node.count * 16))
  if (node.parent) new earlier.Scene().add(copy)
  return copy
}
function run(label, roots, rays, more = []) {
  const prev = roots.map(original)
  const work = [veyra(earlier, 'Before', prev), veyra(R, 'Veyra', roots), ...more]
  for (const root of [...prev, ...roots]) root.geometry.computeBoundingBox()
  const data = {}
  for (const w of work) {
    const line = (data[w.name] = { build: [], times: [] })
    if (w.build) {
      w.build()
      for (let i = 0; i < 7; i++) {
        const start = now()
        w.build()
        line.build.push(now() - start)
      }
    }
    if (w.bytes) line.indexBytes = w.bytes()
  }
  const hits = compareRays(work, roots, rays)
  const time = (w, iterations) => {
    let sum = 0
    const start = now()
    for (let j = 0; j < iterations; j++) for (const ray of rays) sum += w.cast(...ray).length
    const dt = now() - start
    assert.equal(sum, hits * iterations)
    return dt
  }
  for (const w of work) {
    let n = 1,
      dt
    do {
      dt = time(w, n)
      if (dt < 4) n *= 2
    } while (dt < 4 && n < 8192)
    data[w.name].repeats = n
  }
  for (let i = 0; i < reps; i++) {
    for (let k = 0; k < work.length; k++) {
      const w = work[(i + k) % work.length],
        sample = data[w.name]
      sample.times.push(time(w, sample.repeats) / (sample.repeats * rays.length))
    }
  }
  assert.equal(compareRays(work, roots, rays), hits)
  const sample = { label, rays: rays.length, hits, data }
  for (const row of Object.values(data)) {
    row.median = median(row.times)
    row.p95 = q(row.times, 0.95)
    row.buildMedian = median(row.build) ?? 0
  }
  sample.gain = data.Before.median / data.Veyra.median
  sample.gainP05 = q(
    data.Before.times.map((t, i) => t / data.Veyra.times[i]),
    0.05,
  )
  report.samples.push(sample)
  console.log(label, hits, 'hits, ×' + sample.gain.toFixed(1))
  console.table(
    Object.fromEntries(
      Object.entries(data).map(([name, t]) => [
        name,
        {
          us: +(t.median * 1000).toFixed(3),
          p95_us: +(t.p95 * 1000).toFixed(3),
          build_ms: +t.buildMedian.toFixed(3),
          bytes: t.indexBytes,
        },
      ]),
    ),
  )
}
function rays(n) {
  let seed = 7
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
  return Array.from({ length: n }, () => {
    const dir = new R.Vec3(random() * 0.52 - 0.26, -1, random() * 0.52 - 0.26).normalize()
    return [random() * 15 - 7.5, 9, random() * 15 - 7.5, dir.x, dir.y, dir.z]
  })
}
const just = opt('--only', '')
if (!just || just === 'mesh')
  for (const n of [4, 32, 128, 256]) {
    const data = terrainData(n)
    const [positions, indices, uv] = data
    const roots = [
      new R.Mesh(new R.Geometry({ positions, indices, uv }), new R.Flat({ side: 'both' })),
    ]
    run(
      'terrain-' + n * n * 2,
      roots,
      rays(n >= 128 ? 24 : 128),
      three ? [three(...data, false), three(...data, true)] : [],
    )
  }
if (!just || just === 'instances')
  for (const n of [8, 64, 160]) run('instances-' + n * n, group(n), rays(48))
if (!just || just === 'island') {
  const { count, meshes } = village()
  run('Cala Luma · ' + count, meshes, rays(64))
}
assert(report.samples.length)
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
