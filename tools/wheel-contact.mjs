// Compare the motor with an independent, geometrically sampled wheel.
// This fixture runs on a private VM. The course definitions and controller
// inputs in the shipping game are never changed.
import assert from 'node:assert/strict'
import * as R from '@veyra-lang/engine/render'
import { machine } from '../web/wheel/runtime.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { perform, tour } from './wheel-routes.mjs'

const vm = machine(compileWheel({ tests: true }))
for (const proof of ['tableProof', 'bakeryProof', 'brakeProof', 'recoveryProof']) {
  assert.equal(vm.e[proof](), 0, proof)
}

// Use real renderer basis vectors. Each cross-section ring intersects a
// finite end in zero, one or two points. Test the polar maximum on the
// uncut arc and each available boundary. This reference neither invokes
// the game's footprint helper nor searches over supporting plane normals.
vm.start(1)
const radius = vm.s.wheelRadius
const halfWidth = vm.s.halfWidth
const core = (halfWidth * 0.224) / 0.286
const face = (radius * 0.62) / 0.682
const rings = []
for (let j = 0; j <= 96; j++) rings.push([-core + (2 * core * j) / 96, radius])
for (let j = 1; j <= 128; j++) {
  const a = (Math.PI * 0.5 * j) / 128
  const w = core + (halfWidth - core) * Math.sin(a)
  const r = face + (radius - face) * Math.cos(a)
  rings.push([w, r], [-w, r])
}

function reference(angle, heading, pitch, bank, lo, hi) {
  const basis = new R.Mat4().makeRotationFromEuler(
    new R.Euler(0, Math.PI - heading, angle, 'YXZ'),
  ).elements
  const x = bank * basis[0] - basis[1] - pitch * basis[2]
  const y = bank * basis[4] - basis[5] - pitch * basis[6]
  const z = bank * basis[8] - basis[9] - pitch * basis[10]
  const d = Math.hypot(y, z)
  const forwardX = -basis[2],
    forwardY = -basis[6],
    forwardZ = -basis[10]
  const scale = Math.hypot(forwardY, forwardZ)
  const along = (y * forwardY + z * forwardZ) / scale
  const normal = Math.abs(y * forwardZ - z * forwardY) / scale
  let best = -Infinity
  for (const [w, r] of rings) {
    const shift = forwardX * w
    const cap = shift + (r * (y * forwardY + z * forwardZ)) / d
    if (cap >= lo && cap <= hi) {
      best = Math.max(best, x * w + d * r)
    } else {
      const a = ((cap < lo ? lo : hi) - shift) / scale
      if (Math.abs(a) <= r)
        best = Math.max(best, x * w + a * along + Math.sqrt(Math.max(0, r * r - a * a)) * normal)
    }
  }
  return best
}

const planes = { cases: 0, worst: 0, maxContactError: 0, maxPressureError: 0 }
const edges = { cases: 0, worst: 0, maxContactError: 0, maxPressureError: 0 }
const fixture = machine(compileWheel())
fixture.start(1)
const {
  e,
  s,
  a: { deck },
} = fixture
const centre = -40
function slope(pitch, bank, lo, hi) {
  // The analytical patch is deliberately outside every game course.
  for (const [key, value] of Object.entries({
    a: centre + lo,
    b: centre + hi,
    x0: 0,
    x1: 0,
    y0: pitch * lo,
    y1: pitch * hi,
    w0: 11,
    w1: 11,
    tilt: bank,
    x: 0,
    y: 0,
    dip: 0,
    curve: 0,
    rate: 0,
  }))
    deck[key][0] = value
}

for (const pitch of [-0.79, -0.41, -0.19, -0.043, 0, 0.043, 0.19, 0.41, 0.79]) {
  for (const bank of [-0.32, -0.17, -0.03, 0, 0.03, 0.17, 0.32]) {
    for (const [lo, hi] of [
      [-2, 2],
      [0.125, 2],
      [0.3125, 2],
      [0.5, 2],
      [-2, -0.125],
      [-2, -0.3125],
      [-2, -0.5],
    ]) {
      const samples = lo === -2 && hi === 2 ? planes : edges
      slope(pitch, bank, lo, hi)
      for (const heading of [-0.62, -0.329, -0.083, 0, 0.083, 0.329, 0.62]) {
        for (const tilt of [
          -1.12, -0.78, -0.392, -0.21, -0.063, -0.012, 0, 0.012, 0.063, 0.21, 0.392, 0.78, 1.12,
        ]) {
          const hit = e.contact(0, centre, tilt, heading, 1.46)
          assert.equal(hit, 0)
          const expected = reference(tilt, heading, pitch, bank, lo, hi)
          const deviation = Math.abs(expected - s.contactY)
          assert.ok(Number.isFinite(deviation))
          samples.worst = Math.max(samples.worst, deviation)
          samples.cases++
          function residualAt(x, station) {
            const at = station - centre
            assert.ok(at >= lo - 1e-5 && at <= hi + 1e-5)
            const vertical = s.contactY - e.heightAt(0, x, station)
            const lateral = x * Math.cos(heading) - at * Math.sin(heading)
            const t = x * Math.sin(heading) + at * Math.cos(heading)
            const shaft = Math.abs(-lateral * Math.cos(tilt) - vertical * Math.sin(tilt))
            const radial = Math.hypot(lateral * Math.sin(tilt) - vertical * Math.cos(tilt), t)
            const a = Math.max(0, shaft - core) / (halfWidth - core)
            const b = Math.max(0, radial - face) / (radius - face)
            return Math.abs(Math.hypot(a, b) - 1) * Math.max(radius - face, halfWidth - core)
          }
          samples.maxContactError = Math.max(
            samples.maxContactError,
            residualAt(s.contactX, s.contactS),
          )
          samples.maxPressureError = Math.max(
            samples.maxPressureError,
            residualAt(s.pressureX, s.pressureS),
          )
        }
      }
    }
  }
}
assert.ok(planes.worst < 0.00015, 'Plane support drifted')
assert.ok(edges.worst < 0.00045, 'Finite edge support drifted')
assert.ok(planes.maxContactError < 0.00001, 'Plane contact missed the wheel')
assert.ok(edges.maxContactError < 0.0003, 'Clipped contact missed the wheel')
assert.ok(planes.maxPressureError < 0.002, 'Pressure marker left the contact patch')
assert.ok(edges.maxPressureError < 0.002, 'Finite pressure marker left the contact patch')
slope(0, 0, 0.875, 2)
assert.equal(e.contact(0, centre, 0.2, 0.17, 1.1), -1)
slope(0, 0, -2, 2)
assert.equal(e.contact(0, centre, 0.0, 0.0, -0.8), -1)

const rides = tour(vm)
const result = {
  planes,
  edges,
  rides: rides.length,
  frames: 0,
  grounded: 0,
  banked: 0,
  minClearance: Infinity,
}
assert.equal(new Set(rides.map(r => r.id)).size, 50)
for (const route of rides) {
  const final = perform(vm, route, ({ s, a, e }) => {
    result.frames++
    if (!s.grounded || s.phase !== 0) return
    const i = s.support
    assert.ok(i >= 0)
    assert.ok(s.contactS >= a.deck.a[i] - 0.00004 && s.contactS <= a.deck.b[i] + 0.00004)
    const clearance = s.cy - e.heightAt(i, s.contactX, s.contactS)
    assert.ok(Number.isFinite(clearance) && clearance > 0.1)
    result.grounded++
    if (Math.abs(a.deck.tilt[i]) > 0.0001) result.banked++
    result.minClearance = Math.min(result.minClearance, clearance)
  })
  assert.ok(final.won)
  assert.equal(final.ticks, route.ticks)
  assert.equal(final.awards, 7)
  assert.equal(final.shortcut, route.short)
}
console.log(JSON.stringify(result, null, 2))
