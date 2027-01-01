export const width = 512
export function fixture(n) {
  const side = Math.ceil(Math.sqrt(n))
  const centre = i => [4 * (i % side) - 2 * side, 0, 4 * Math.floor(i / side) - 2 * side]
  const bodies = Array.from({ length: n }, (_, i) => {
    const angle = i * 0.435
    const q = [Math.sin(angle) * 0.15, Math.cos(angle) * 0.5, Math.sin(3 * angle) * 0.25, 1]
    const length = Math.hypot(...q)
    return { kind: i % 3, position: centre(i), rotation: q.map(x => x / length) }
  })
  const lines = []
  const packed = new Float32Array(width * 6)
  for (let i = 0; i < width; i++) {
    const id = (i * 4051 + 23) % n
    const [x, , z] = centre(id)
    const miss = i % 4 === 0
    const direction = [0.08 * Math.sin(11 * i), -1, 0.07 * Math.cos(13 * i)]
    const origin = [
      x + (miss ? 1.65 : Math.sin(i) * 0.105) - direction[0] * 6,
      6,
      z + 0.083 * Math.cos(i) - direction[2] * 6,
    ]
    const length = Math.hypot(...direction)
    packed.set([...origin, ...direction.map(v => v / length)], 6 * i)
    lines.push({
      origin: [...packed.subarray(6 * i, 6 * i + 3)],
      direction: [...packed.subarray(6 * i + 3, 6 * i + 6)],
      id: miss ? -1 : id + 1,
    })
  }
  return { bodies, lines, packed }
}
export function fill(w, bodies) {
  for (const [i, { kind, position, rotation }] of bodies.entries()) {
    const o = { position, rotation, mass: 0 }
    const id =
      kind === 0
        ? w.sphere({ ...o, radius: 0.5 })
        : kind === 1
          ? w.capsule({ ...o, radius: 0.4, height: 1.6 })
          : w.box({ ...o, size: [1, 0.9, 1.1] })
    if (id !== i + 1) throw Error('Unexpected body id.')
  }
}
export function singles(w, lines) {
  const out = new Float32Array(9 * width)
  return () => {
    for (let i = 0, k = 0; i < width; i++, k += 9) {
      const { origin, direction } = lines[i]
      const h = w.ray(origin, direction)
      if (!h) {
        out[k] = out[k + 1] = -1
        continue
      }
      out[k] = h.body
      out[k + 1] = h.part ?? -1
      out[k + 2] = h.distance
      out[k + 3] = h.point[0]
      out[k + 4] = h.point[1]
      out[k + 5] = h.point[2]
      out[k + 6] = h.normal[0]
      out[k + 7] = h.normal[1]
      out[k + 8] = h.normal[2]
    }
    return out
  }
}
