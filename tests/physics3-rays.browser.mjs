import { createCompoundWorld } from '@veyra-lang/engine/compound'
import { createRayIndex } from '@veyra-lang/engine/rays'
import * as physics from '@veyra-lang/engine/physics3'
import { rayAccuracy } from '../research/scale/ray-cases.mjs'

// Exercise changing broad-phase membership, moving platforms, interleaved
// procedural rays and read-only queries during a replay.
export function checkRayPackets() {
  const w = createCompoundWorld()
  w.plane({ position: [0, -6, 0], layer: 8 })
  const moving = []
  const location = id => [2 * (id % 32) - 31, 1, 2 * Math.floor(id / 32) - 31]
  for (let i = 0; i < 1024; i++) {
    const options = { position: location(i), mass: 0, layer: 1 << (i % 3), sensor: i % 29 === 0 }
    let id
    if (i % 11 === 0)
      id = w.compound({
        ...options,
        parts: [
          { shape: 'sphere', offset: [-0.4, 0, 0], radius: 0.31 },
          { shape: 'box', offset: [0.4, 0, 0], size: [0.5, 0.8, 0.7] },
        ],
      })
    else if (i % 3 === 1) id = w.sphere({ ...options, radius: 0.65 })
    else if (i % 3 === 2) id = w.capsule({ ...options, height: 1.7, radius: 0.44 })
    else id = w.box({ ...options, size: [1, 0.7, 1.2] })
    if (i % 5 === 0) moving.push([i, id])
  }
  const width = 257,
    frames = 96
  const rays = new Float32Array(width * 6),
    out = new Float32Array(width * 9)
  const raw = new Uint32Array(out.buffer)
  const ix = createRayIndex(w)
  const saved = w.snapshot()
  let hits = 0,
    parts = 0,
    hash = 2166136261
  let seed = 19642
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  for (let tick = 0; tick < frames; tick++) {
    if (tick === 48) w.restore(saved)
    for (const [n, id] of moving) {
      const [x, , z] = location(n)
      w.place(id, [x + random(), 1 + random() * 3, z + random()])
      w.turn(id, [random(), random(), random(), 1])
    }
    w.step()
    const options = { layers: [15, 3, 4, 5][tick % 4], skip: moving[tick][1], out }
    const original = tick % 24 === 0 ? w.hash : null
    ix.refresh()
    for (let i = 0; i < width; i++) {
      const [x, , z] = location((tick * width + i) % 1024)
      rays.set([x, 5, z, random() * 0.31, -1, random() * 0.31], i * 6)
    }
    ix.scan(rays, options)
    if (original && w.hash !== original) throw Error('Ray snapshot mutated the simulation.')
    for (let i = 0; i < width; i++) {
      const h = w.ray(rays.subarray(i * 6, i * 6 + 3), rays.subarray(i * 6 + 3, i * 6 + 6), options)
      if (h) {
        hits++
        if (h.part !== undefined) parts++
      }
      const vector = h
        ? [h.body, h.part ?? -1, h.distance, ...h.point, ...h.normal]
        : [-1, -1, 0, 0, 0, 0, 0, 0, 0]
      for (let j = 0; j < 9; j++) {
        const k = i * 9 + j
        if (!Object.is(out[k], vector[j]))
          throw Error('Ray mismatch at frame ' + tick + ', ray ' + i + ', lane ' + j)
        hash = Math.imul(hash ^ raw[k], 16777619)
      }
    }
  }
  const cases = rayAccuracy(physics)
  if (cases.some(r => r.falseHits + r.missed + r.inaccurate > 0))
    throw Error('Distant target regression')
  if (parts === 0 || hits === 0 || w.stats.overflow) throw Error('Incomplete ray fixture')
  return {
    frames,
    width,
    moving: moving.length,
    hits,
    parts,
    queries: frames * width,
    hash: (hash >>> 0).toString(16),
    state: w.hash,
    stats: ix.stats,
    accuracy: cases.reduce((s, r) => s + r.rays, 0),
  }
}
if (typeof window !== 'undefined') window.checkRayPackets = checkRayPackets
