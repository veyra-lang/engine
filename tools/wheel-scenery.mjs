// Run from the checkout with node tools/wheel-scenery.mjs [--json].
// Every geometry check evaluates the actual meshes before camera culling.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as R from '@veyra-lang/engine/render'
import { compileWheel, units } from '../web/wheel/compile.mjs'
import { machine } from '../web/wheel/runtime.mjs'
import { library, batch } from '../web/wheel/kit.mjs'
import { habitat } from '../web/wheel/habitat.mjs'
import { scenicArt } from '../web/wheel/scenic-art.mjs'
import { scenicShapes, scenicFinishes, submitScenery } from '../web/wheel/scenery.mjs'
import { tour, perform } from './wheel-routes.mjs'

const source = readFileSync(new URL('../web/wheel/scenery.vey', import.meta.url), 'utf8')
const align = (labels, prefix) =>
  labels.forEach((name, index) => {
    const key = name === 'steam' ? 'VAPOR' : name.toUpperCase()
    assert.match(
      source,
      new RegExp('^const ' + prefix + key + ' = ' + index + '$', 'm'),
      'Incorrect ' + name + ' slot',
    )
  })
const fixedBounds = new WeakMap()
const corridor = { halfWidth: 8.5, minY: -1.89, maxY: 9, front: 6, back: 6 }

// A rotated bounding box encloses every vertex including folded and extruded
// models. False positives are preferred to letting art hide a landing.
function bounds(geometry) {
  if (fixedBounds.has(geometry)) return fixedBounds.get(geometry)
  const p = geometry.attributes.position
  const b = []
  for (let axis = 0; axis < 3; axis++) {
    let lo = Infinity,
      hi = -Infinity
    for (let i = 0; i < p.count; i++) {
      const v = p.array[i * p.itemSize + axis]
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    assert.ok(Number.isFinite(lo + hi), 'Invalid geometry')
    b.push((lo + hi) * 0.5, (hi - lo) * 0.5)
  }
  fixedBounds.set(geometry, b)
  return b
}

function transform(extent, b, m, offset) {
  for (let j = 0; j < 3; j++) {
    const n = offset + j
    const centre = m[n] * b[0] + m[n + 4] * b[2] + m[n + 8] * b[4] + m[n + 12]
    const radius = Math.abs(m[n]) * b[1] + Math.abs(m[n + 4]) * b[3] + Math.abs(m[n + 8]) * b[5]
    assert.ok(Number.isFinite(centre + radius), 'Non-finite scenery transform')
    extent[2 * j] = centre - radius
    extent[2 * j + 1] = centre + radius
  }
}

function inspect(group, fn) {
  const box = new Float64Array(6)
  let count = 0
  for (const node of group.children) {
    const b = bounds(node.geometry)
    for (let i = 0; i < node.count; i++) {
      transform(box, b, node.instanceMatrix.array, 16 * i)
      fn(box, node, i)
      count++
    }
  }
  return count
}

function orbitGuard(world, vm) {
  // Before compaction all static instances are present in course space.
  // Reserve the entire camera circle even between the sampled screenshots.
  vm.e.fitWardrobe(0, 0.9)
  const [x, y, s, cx, , cs] = vm.a.framing.v
  const radius = Math.hypot(x - cx, s - cs)
  const a = new Float64Array(6)
  world.traverse(node => {
    if (!node.isInstancedMesh) return
    const b = bounds(node.geometry)
    for (let i = 0; i < node.count; i++) {
      transform(a, b, node.instanceMatrix.array, i * 16)
      const dx = Math.max(a[0] - cx, cx - a[1], 0)
      const dz = Math.max(a[4] + cs, -cs - a[5], 0)
      const vertical = Math.max(a[2] - y, y - a[3], 0)
      const gap = Math.hypot(vertical, Math.max(Math.hypot(dx, dz) - radius, 0))
      if (gap >= 0.15) continue
      // Rotating a large round kettle can put an empty box corner over
      // the lens. Certify the mesh against its radial separating plane.
      const m = node.instanceMatrix.array,
        j = i * 16
      const vx = m[j + 12] - cx,
        vz = m[j + 14] + cs
      const length = Math.hypot(vx, vz)
      const p = node.geometry.attributes.position.array
      for (let k = 0; k < p.length; k += 3) {
        const x = vx + p[k] * m[j] + p[k + 1] * m[j + 4] + p[k + 2] * m[j + 8]
        const z = vz + p[k] * m[j + 2] + p[k + 1] * m[j + 6] + p[k + 2] * m[j + 10]
        assert.ok(
          length > 0 && x * vx + z * vz >= (radius + 0.15) * length,
          'Obstructed shop orbit in ' + node.name,
        )
      }
    }
  })
}

function laneGuard(vm, entry) {
  const limit = -vm.s.finishS - corridor.front
  return (a, node, i) => {
    const [left, right, bottom, top, far, near] = a
    if (
      near <= limit ||
      far >= corridor.back ||
      right <= -corridor.halfWidth ||
      left >= corridor.halfWidth ||
      top <= corridor.minY
    )
      return
    if (bottom < corridor.maxY)
      throw Error(
        'Blocked course ' + vm.s.level + ' by ' + node.name + ' row ' + i + ' at ' + a.join(','),
      )
    entry.ceiling = Math.min(entry.ceiling, bottom)
  }
}

// The socket, rail and pier may touch the underside of a deck. Treat the
// projection conservatively. Height is linear in x and piecewise quadratic in s.
// The endpoints plus any stationary point cover its minimum over a box.
function deckGuard(vm, entry) {
  const {
    s,
    e,
    a: { deck: d },
  } = vm
  return (box, node, j) => {
    const [left, right, , top, far, near] = box
    if (top <= corridor.minY) return
    for (let i = 0; i < s.pieces; i++) {
      const lo = Math.max(d.a[i], -near),
        hi = Math.min(d.b[i], -far)
      if (lo > hi) continue
      const w = 0.5 * Math.max(d.w0[i], d.w1[i])
      const min = Math.min(d.x0[i], d.x1[i]) + d.x[i] + Math.min(0, d.curve[i]) - w
      const max = Math.max(d.x0[i], d.x1[i]) + d.x[i] + Math.max(0, d.curve[i]) + w
      if (right < min || left > max) continue
      const x = d.tilt[i] < 0 ? right : left
      // Height and slope come from the shipping module. Between two
      // adjacent crest knots the derivative is linear. Check both ends
      // and, if its sign changes, the interior stationary point.
      const cuts = []
      if (d.rise[i]) {
        const a = d.h0[i],
          b = d.hc[i],
          c = d.h1[i]
        for (const z of [a, (a + b) / 2, b, (b + c) / 2, c]) if (z > lo && z < hi) cuts.push(z)
      }
      cuts.push(hi)
      let at = lo,
        slope = e.grade(i, lo),
        floor = e.heightAt(i, x, lo)
      for (const z of cuts) {
        const end = e.grade(i, z)
        floor = Math.min(floor, e.heightAt(i, x, z))
        if (slope < 0 && end > 0) {
          const mid = at + (z - at) * (-slope / (end - slope))
          floor = Math.min(floor, e.heightAt(i, x, mid))
        }
        at = z
        slope = end
      }
      if (top >= floor - 0.001)
        throw Error(
          'Support reaches course ' +
            s.level +
            ', deck ' +
            i +
            ', ' +
            node.name +
            ' row ' +
            j +
            ', top ' +
            top +
            ', floor ' +
            floor +
            ', bounds ' +
            box.join(','),
        )
      entry.supportGap = Math.min(entry.supportGap, floor - top)
      entry.contactChecks++
    }
  }
}

function signature(group) {
  const hash = createHash('sha256')
  for (const node of group.children) {
    hash.update(node.name)
    hash.update(node.instanceMatrix.array.subarray(0, node.count * 16))
    hash.update(node.instanceColor.array.subarray(0, node.count * 3))
  }
  return hash.digest('hex')
}

function cover(vm, kit, id) {
  const { s, e } = vm
  vm.start(id)
  const entry = {
    id,
    theme: s.theme,
    chapter: s.chapter,
    low: kit.low,
    length: s.finishS,
    ceiling: Infinity,
    supportGap: Infinity,
    contactChecks: 0,
    staticRows: 0,
    maxMoving: 0,
    turnerSamples: 0,
    phaseSamples: 0,
    peak: 0,
  }
  const group = new R.Group()
  const banks = batch(group, kit, { name: 'Banks', fixed: true, cast: false })
  const base = batch(group, kit, { name: 'Piers', fixed: true, cast: false })
  const puppets = batch(group, kit, { name: 'Mobile art', cast: false })
  const rail = batch(group, kit, { name: 'Carriage', cast: false })
  const free = laneGuard(vm, entry),
    below = deckGuard(vm, entry)
  try {
    assert.equal(s.theme, (id - 1) % 10)
    assert.equal(s.chapter, Math.floor((id - 1) / 10))
    e.prepareScenery(s.theme, id, s.finishS, kit.low)
    for (let bay = -2; bay * 21 < s.finishS + 47; bay++) {
      submitScenery(banks, vm, e.scenerySector(bay))
    }
    banks.flush()
    submitScenery(base, vm, e.scenicSupports(false, 0, 0))
    base.flush()
    entry.staticRows = inspect(banks.group, free) + inspect(base.group, below)
    assert.ok(
      entry.staticRows > 0 && entry.staticRows <= vm.a.object.r.length,
      'Static prop budget exceeded',
    )
    entry.geometry = signature(banks.group)
    let clockSignature
    for (let i = 0; i < 97; i++) {
      const t = i * 0.731 + id * 0.197
      const focus = (s.finishS * i) / 96
      const pressure = i % 6
      for (let j = 0; j < 8; j++) e.advance(1)
      puppets.begin()
      submitScenery(puppets, vm, e.animateScenery(t, focus, pressure))
      puppets.flush()
      const moving = inspect(puppets.group, free)
      if (i === 0) clockSignature = signature(puppets.group)
      if (i === 1 && s.theme !== 0)
        assert.notEqual(signature(puppets.group), clockSignature, 'Animation did not advance')
      rail.begin()
      submitScenery(rail, vm, e.scenicSupports(true, focus, pressure))
      rail.flush()
      const struts = inspect(rail.group, below)
      if (struts > 0) entry.turnerSamples++
      entry.maxMoving = Math.max(entry.maxMoving, moving + struts)
      entry.phaseSamples++
      const lights = e.scenicLights(t, focus, pressure)
      assert.ok(lights >= 0 && lights <= 2)
      assert.equal(lights, !kit.low && [1, 2, 7, 8, 9].includes(s.theme) ? 2 : 0)
      for (let k = 0; k < lights; k++) {
        assert.ok(vm.a.scenicLamp.power[k] > 0 && vm.a.scenicLamp.reach[k] > 0)
        assert.ok(Math.abs(vm.a.scenicLamp.z[k] + focus) <= 21.001)
      }
    }
    assert.ok(!s.scenicFault)
    entry.peak = s.scenicPeak
    assert.ok(entry.peak > 0 && entry.peak < vm.a.scenic.kind.length)
    assert.ok(entry.contactChecks > 0)
    if (Array.from(vm.a.deck.kind.subarray(0, s.pieces)).includes(4))
      assert.ok(entry.turnerSamples > 0)
    if (id === 5) {
      const shape = banks.group.children[0],
        matrix = shape.instanceMatrix.array
      const saved = matrix.slice(0, 16)
      matrix.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, -7, 1])
      assert.throws(() => inspect(banks.group, free), /Blocked course/)
      matrix.set(saved)
      const pier = base.group.children[0],
        test = pier.instanceMatrix.array
      const old = test.slice(0, 16)
      test[13] = 5
      assert.throws(() => inspect(base.group, below), /Support reaches course/)
      test.set(old)
    }
    return entry
  } finally {
    for (const g of [banks, base, puppets, rail]) g.dispose()
    assert.equal(group.children.length, 0)
  }
}

function sameSimulation(a, b) {
  const fields = vm =>
    Object.fromEntries(Object.entries(vm.s).filter(([k]) => !k.startsWith('scenic')))
  assert.deepEqual(fields(a), fields(b))
  for (const name of Object.keys(a.a)) {
    if (name === 'scenic' || name === 'scenicLamp') continue
    assert.deepEqual(a.a[name], b.a[name], name + ' diverged while emitting scenery')
  }
}

function playback(wasm, routes) {
  const plain = machine(wasm),
    dressed = machine(wasm),
    parallel = machine(wasm)
  const fields = Object.keys(plain.s).filter(k => !k.startsWith('scenic'))
  let frames = 0,
    samples = 0
  assert.equal(new Set(routes.map(r => r.id)).size, 50)
  for (const route of routes) {
    const baseline = perform(plain, route)
    assert.ok(baseline.won, 'The control run did not finish course ' + route.id)
    assert.equal(baseline.awards, 7)
    assert.equal(baseline.ticks, route.ticks)
    assert.equal(baseline.shortcut, route.short)
    parallel.start(route.id)
    const { s, e } = dressed
    let frame = 0
    const result = perform(dressed, route, (_vm, mask) => {
      parallel.e.advance(mask)
      frames++
      if (frame === 0 && route.id > 4) {
        e.prepareScenery(s.theme, route.id, s.finishS, false)
        for (let bay = -2; bay * 21 < s.finishS + 47; bay++) e.scenerySector(bay)
        e.scenicSupports(false, 0, 0)
      }
      if (frame++ % 19 === 0 && route.id > 4) {
        e.animateScenery(s.time, s.cs, frame % 6)
        e.scenicSupports(true, s.cs, frame % 6)
        e.scenicLights(s.time, s.cs, frame % 6)
        assert.equal(s.scenicFault, false)
        samples++
      }
      for (const field of fields) {
        if (!Object.is(s[field], parallel.s[field]))
          throw Error('Course ' + route.id + ', tick ' + frame + ' changed ' + field)
      }
    })
    assert.deepEqual(result, baseline)
    sameSimulation(plain, dressed)
  }
  return { runs: routes.length, frames, samples, comparedStateFields: fields.length }
}

export function verifyScenery(bytes = compileWheel()) {
  assert.ok(units.includes('scenery'), 'Include scenery.vey in compile.mjs')
  align(scenicShapes, 'SC_')
  align(scenicFinishes, 'SM_')
  const wasm = new WebAssembly.Module(bytes),
    vm = machine(wasm)
  const buffer = vm.e.memory.buffer,
    report = []
  const payload = [...Object.values(vm.a.scenic), ...Object.values(vm.a.scenicLamp)].reduce(
    (n, a) => n + a.byteLength,
    0,
  )
  assert.ok(payload <= 120 * 1024)
  for (const low of [false, true]) {
    const kit = library(vm, { low }),
      world = new R.Scene()
    const camera = new R.Perspective(49, 0.462, 0.05, 182)
    camera.position.set(1, 3, 5)
    camera.lookAt(0, 1, -1)
    camera.updateMatrixWorld()
    try {
      scenicArt(kit)
      const seen = new Set()
      for (let id = 1; id <= 50; id++) {
        if (id > 4) {
          const record = cover(vm, kit, id)
          report.push(record)
          assert.ok(!seen.has(record.geometry), 'Repeated chamber ' + id)
          seen.add(record.geometry)
        }
        vm.start(id)
        const room = habitat(world, kit, vm)
        orbitGuard(world, vm)
        for (const pressure of [0, 2, 5])
          room.draw(2.731, camera, { shadows: 'off', pressure, height: 844 })
        room.dispose()
        assert.equal(world.children.length, 0)
        assert.equal(vm.e.memory.buffer, buffer)
      }
      assert.equal(
        cover(vm, kit, 5).geometry,
        report.find(r => r.id === 5 && r.low === low).geometry,
      )
    } finally {
      kit.dispose()
    }
  }
  const route = playback(wasm, tour(machine(wasm)))
  return {
    schema: 1,
    wasmSHA256: createHash('sha256').update(bytes).digest('hex'),
    linearMemoryBytes: buffer.byteLength,
    sceneryFieldBytes: payload,
    capacity: vm.a.scenic.kind.length,
    corridor,
    route,
    report,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = verifyScenery()
  if (process.argv.includes('--json')) console.log(JSON.stringify(result, null, 2))
  else
    console.log(
      '50 courses, ' +
        result.report.length +
        ' scenery checks, ' +
        result.route.runs +
        ' completed control runs, ' +
        result.route.frames +
        ' input ticks, ' +
        result.sceneryFieldBytes +
        ' bytes of scenery fields.',
    )
}
