// Optional sensor test. All engines receive the same positions and query
// schedule. No contacts with non-sensor bodies. Test live state every tick.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as current from '@veyra-lang/engine/physics3'
const args = process.argv.slice(2)
const opt = (key, d) => (args.includes(key) ? args[args.indexOf(key) + 1] : d)
const previous = await import(
  pathToFileURL(resolve(opt('--base', '.tmp/scale/base'), 'packages/engine/physics3/index.mjs'))
)
const { default: R } = await import(
  pathToFileURL(
    resolve(
      opt('--reference', '.tmp/scale/reference'),
      'node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs',
    ),
  )
)
await R.init()
const rounds = +opt('--rounds', 21)
assert.ok(Number.isSafeInteger(rounds) && rounds >= 3 && rounds <= 100)
const report = {
  runtime: process.version,
  cpu: cpus()[0].model,
  rapier: R.version(),
  rounds,
  unit: 'ms per 256 checks',
  samples: [],
}
const location = (i, near) => [3 * (i % 16) + (near ? 0.45 : 1.25), 0, 3 * Math.floor(i / 16)]
function veyra(engine, name) {
  const w = engine.createWorld3({ gravity: [0, 0, 0] })
  const probes = [],
    objects = []
  for (let i = 0; i < 256; i++) {
    probes.push(
      w.sphere({
        radius: 0.45,
        sensor: true,
        mass: 0,
        position: [3 * (i % 16), 0, 3 * Math.floor(i / 16)],
      }),
    )
    objects.push(w.sphere({ radius: 0.45, position: location(i, i % 2 === 0) }))
  }
  w.step()
  return {
    name,
    step() {
      w.step()
    },
    move(i, p) {
      w.place(objects[i], p)
    },
    query(i) {
      return w.touching(probes[i], objects[i])
    },
    release() {
      assert.equal(w.stats.overflow, false)
    },
  }
}
function rapier() {
  const w = new R.World({ x: 0, y: 0, z: 0 })
  w.timestep = 1 / 60
  const probes = [],
    objects = [],
    bodies = []
  for (let i = 0; i < 256; i++) {
    probes.push(
      w.createCollider(
        R.ColliderDesc.ball(0.45)
          .setTranslation(3 * (i % 16), 0, 3 * Math.floor(i / 16))
          .setSensor(true),
      ),
    )
    const b = w.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(...location(i, i % 2 === 0)),
    )
    bodies.push(b)
    objects.push(w.createCollider(R.ColliderDesc.ball(0.45), b))
  }
  w.step()
  return {
    name: 'Rapier',
    step() {
      w.step()
    },
    move(i, p) {
      bodies[i].setTranslation({ x: p[0], y: p[1], z: p[2] }, true)
    },
    query(i) {
      return w.intersectionPair(probes[i], objects[i])
    },
    release() {
      w.free()
    },
  }
}
const q = (a, p) => [...a].sort((a, b) => a - b)[Math.ceil(a.length * p) - 1]
const positions = [0, 1].map(n => Array.from({ length: 256 }, (_, i) => location(i, i % 2 === n)))
for (const mode of ['query', 'moving']) {
  const engines = [veyra(previous, 'Before'), veyra(current, 'Veyra'), rapier()]
  const data = {}
  for (const engine of engines) {
    let phase = 0
    const work = reps => {
      let total = 0
      const t = performance.now()
      for (let k = 0; k < reps; k++) {
        if (mode === 'moving') {
          phase = 1 - phase
          const coords = positions[phase]
          for (let i = 0; i < 256; i++) engine.move(i, coords[i])
          engine.step()
        }
        for (let i = 0; i < 256; i++) total += engine.query(i)
      }
      const dt = performance.now() - t
      assert.equal(total, 128 * reps)
      return dt / reps
    }
    const verify = () => {
      for (let i = 0; i < 256; i++)
        assert.equal(engine.query(i), i % 2 === phase, engine.name + ' at ' + i)
    }
    verify()
    work(8)
    verify()
    const repeats = mode === 'moving' ? 8 : Math.max(2, 2 * Math.ceil(2 / Math.max(0.001, work(8))))
    engine.measure = () => {
      const value = work(repeats)
      verify()
      data[engine.name].times.push(value)
    }
    data[engine.name] = { times: [], repeats }
  }
  for (let i = 0; i < rounds; i++)
    for (let j = 0; j < engines.length; j++) engines[(i + j) % engines.length].measure()
  for (const engine of engines) engine.release()
  for (const [name, row] of Object.entries(data)) {
    row.median = q(row.times, 0.5)
    row.p95 = q(row.times, 0.95)
    console.log(mode, name, row.repeats, row.median, row.p95)
  }
  report.samples.push({ mode, data })
}
if (args.includes('--out')) writeFileSync(opt('--out'), JSON.stringify(report, null, 2) + '\n')
