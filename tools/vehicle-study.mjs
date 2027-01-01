import { createVehicleWorld } from '@veyra-lang/engine/vehicle'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

const chassis = { mass: 1000, size: [1.74, 0.5, 3.5], position: [0, 0.75, 0] }
const report = {
  chassis,
  radius: 0.31,
  rest: 0.46,
  spring: 26000,
  engine: 7200,
  brakes: 14000,
  stopSpeed: 0.05,
  initialSpeed: 10,
  samples: [],
}
for (const hz of [20, 60, 120]) {
  for (const friction of [1, 0.5, 0.12, 0]) {
    const w = createVehicleWorld({ hz })
    w.plane({ friction })
    const id = w.box(chassis)
    w.attachVehicle(id)
    w.step(4 * hz)
    const height = w.position(id)[1],
      weight = w.wheels(id).reduce((s, r) => s + r.load, 0)
    const baseline = w.snapshot()
    w.controlVehicle(id, { throttle: 1 })
    w.step(hz * 2)
    const speed = w.velocity(id)[2]
    const hash = w.hash
    w.restore(baseline)
    w.controlVehicle(id, { throttle: 1 })
    w.step(hz * 2)
    assert.equal(w.hash, hash)
    w.restore(baseline)
    w.setVelocity(id, [0, 0, 10])
    w.controlVehicle(id, { brake: 1 })
    let ticks = 0
    const times = []
    while (ticks < hz * 10 && w.velocity(id)[2] > report.stopSpeed) {
      if (ticks % Math.max(1, hz / 10) === 0)
        times.push([ticks, w.position(id)[2], w.velocity(id)[2]])
      w.step()
      ticks++
    }
    const stopped = w.velocity(id)[2] <= report.stopSpeed
    const distance = stopped ? w.position(id)[2] : null
    assert.equal(stopped, friction > 0)
    assert.ok(Math.abs(weight - 9810) < 0.5)
    assert.ok(Math.abs(height - (0.77 - 9810 / 104000)) < 0.001)
    assert.ok(!w.stats.overflow)
    report.samples.push({
      hz,
      friction,
      weight,
      height,
      speed,
      ticks,
      stopped,
      distance,
      hash,
      times,
    })
    console.log(hz, friction, speed, distance)
  }
}
if (process.argv.includes('--out'))
  writeFileSync(
    process.argv[process.argv.indexOf('--out') + 1],
    JSON.stringify(report, null, 2) + '\n',
  )
