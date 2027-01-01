// Contrast real wall crossings with paths separated by a known supporting
// plane. Only high-speed linear sweeps against boxes are evaluated here.
import { load } from '@veyra-lang/veyra'
import { bindPhysics3, physics3Source } from '@veyra-lang/engine/physics3'
export function study(seed = 31415, cases = 4000, api = { bindPhysics3, physics3Source }) {
  const w = api.bindPhysics3(
    load(api.physics3Source('', { bodies: 8, pairs: 16, joints: 1, events: 16 }), { simd: false }),
  )
  const results = { seed, cases, straight: [], oriented: [], paths: [] }
  const shapeArgs = s => (s === 'box' ? { size: [0.2, 0.3, 0.2] } : { radius: 0.1 })
  const reset = (substeps = 4) => {
    w.reset()
    w.configure({ gravity: [0, 0, 0], substeps })
  }
  for (const shape of ['sphere', 'box', 'capsule'])
    for (const speed of [50, 200, 800, 1500]) {
      reset()
      const wall = w.box({ position: [5, 0, 0], size: [0.05, 4, 4], mass: 0 })
      const obj = w[shape]({ ...shapeArgs(shape), velocity: [speed, 0, 0] })
      let first = null,
        peak = -Infinity
      const path = []
      for (let t = 1; t <= 12; t++) {
        w.step()
        const x = w.position(obj)[0]
        peak = Math.max(peak, x)
        if (w.touching(wall, obj)) first ??= t
        path.push(x)
      }
      results.paths.push({ shape, speed, first, peak, path })
    }
  for (const shape of ['box', 'capsule']) {
    const stats = { shape, count: 0, missed: 0, crossed: 0 }
    for (const side of [1, -1])
      for (const swap of [false, true])
        for (const gap of [0, 0.001, 0.009, 0.025, 0.04, 0.6, 4, 8])
          for (const speed of [50, 500, 1500])
            for (const angle of [0, 0.09, 0.515, 1.35, 2.4])
              for (const substeps of [1, 4, 8]) {
                const h =
                  shape === 'box'
                    ? 0.12 * Math.abs(Math.cos(angle)) + 0.18 * Math.abs(Math.sin(angle))
                    : 0.1 + 0.25 * Math.abs(Math.sin(angle))
                reset(substeps)
                const wall = () => w.box({ position: [0, 0, 0], size: [0.04, 8, 8], mass: 0 })
                const shot = () =>
                  w[shape]({
                    rotation: [0, 0, Math.sin(angle / 2), Math.cos(angle / 2)],
                    position: [-side * (gap + 0.02 + h), 0, 0],
                    velocity: [side * speed, 0, 0],
                    ...(shape === 'box'
                      ? { size: [0.24, 0.36, 0.22] }
                      : { radius: 0.1, height: 0.7 }),
                  })
                let a, b
                if (swap) {
                  b = wall()
                  a = shot()
                } else {
                  a = shot()
                  b = wall()
                }
                let peak = -Infinity,
                  touch = false
                for (let j = 0; j < 16; j++) {
                  w.step()
                  peak = Math.max(peak, w.position(a)[0] * side)
                  if (w.touching(a, b)) touch = true
                }
                if (!Number.isFinite(peak) || w.stats.overflow)
                  throw Error('Invalid straight trial')
                stats.count++
                if (peak > 0) stats.crossed++
                if (!touch) stats.missed++
              }
    results.straight.push(stats)
  }
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const q = () => {
    const v = [rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() - 0.5],
      len = Math.hypot(...v)
    return v.map(k => k / len)
  }
  const axes = ([x, y, z, w]) => [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ]
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)

  for (const shape of ['box', 'capsule']) {
    const failures = { hit: 0, early: 0, passed: 0, nan: 0, ghost: 0, late: 0 }
    let energy = 0
    for (let i = 0; i < cases; i++) {
      const rotation = q(),
        [n, u, v] = axes(rotation),
        attitude = q(),
        extent = axes(attitude).map(a => Math.abs(dot(a, n)))
      const half = [0.01 + rand() * 0.22, 0.01 + rand() * 0.43, 0.01 + rand() * 0.19]
      const height = 2 * (half[0] + half[1]),
        d = 0.003 + rand() * 0.067,
        reach = shape === 'box' ? dot(extent, half) : half[0] + extent[1] * half[1]
      const speed = 80 + rand() * 1170,
        gap = (speed * (i % 3 === 0 ? 0.0005 : 0.95) * rand()) / 60,
        slope = (rand() - 0.5) * 0.4
      const origin = [rand() * 3, rand() * 5, rand() * 7],
        wallSpeed = i % 4 === 0 ? 14 * (rand() - 0.5) : 0
      const position = origin.map((p, k) => p - n[k] * (d + reach + gap))
      const velocity = n.map((x, j) => (speed + wallSpeed) * x + u[j] * slope * speed)
      const spin = i % 4 === 0 ? v.map(x => x * (rand() - 0.5) * 2) : [0, 0, 0]
      const wall = {
        size: [d * 2, 200, 200],
        position: origin,
        rotation,
        ...(wallSpeed ? { kinematic: true, velocity: n.map(x => wallSpeed * x) } : { mass: 0 }),
      }
      const shot = {
        rotation: attitude,
        position,
        velocity,
        spin,
        ...(shape === 'box' ? { size: half.map(x => 2 * x) } : { radius: half[0], height }),
      }
      const substeps = [1, 2, 4, 8, 16][i % 5]
      w.reset()
      w.configure({ gravity: [0, 0, 0], substeps })
      let a, b
      if (i % 2) {
        a = w[shape](shot)
        b = w.box(wall)
      } else {
        b = w.box(wall)
        a = w[shape](shot)
      }

      const fail = which => {
        failures[which]++
      }
      const initial = w.energy
      let hit = false
      for (let j = 0; j < 8; j++) {
        w.step()
        const dist = dot(
          n,
          w.position(a).map((x, i) => x - w.position(b)[i]),
        )
        if (!Number.isFinite(dist)) {
          fail('nan')
          break
        }
        if (w.touching(a, b)) hit = true
        if (!hit && j === 0) fail('late')
        if (dist > 0) {
          fail(j === 0 ? 'early' : 'passed')
          break
        }
        if (!wallSpeed) energy = Math.max(energy, w.energy / initial)
      }
      if (!hit) fail('hit')
      // diagonal high speed miss. The separating plane at the box's top left
      // corner is above the wall and the moving support radius at all times.
      const m = 0.05 + rand() * 1.8
      const cX = 0.02 + half[0]
      const slopeY =
        shape === 'box' ? m * cX + half[1] : m * 0.02 + half[1] + half[0] * Math.sqrt(1 + m * m)
      const startX = i % 2 === 0 ? -cX - 0.001 : -2
      const y = 1 + slopeY + 0.002
      w.reset()
      w.configure({ gravity: [0, 0, 0], substeps })
      const blocker = w.box({ size: [0.04, 2, 2], mass: 0 })
      const target = w[shape]({
        position: [startX, y + m * startX, 0],
        velocity: [420, m * 420, 0],
        ...(shape === 'box' ? { size: half.map(x => 2 * x) } : { radius: half[0], height }),
      })
      w.step()

      if (w.touching(blocker, target) || Math.abs(w.velocity(target)[0] - 420) > 0.0005)
        fail('ghost')
      if (w.stats.overflow) throw Error('Overflow in diagonal trial')
    }
    results.oriented.push({ shape, count: cases, failures, peakEnergyRatio: energy })
  }
  return results
}
