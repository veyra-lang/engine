// Independent analytic targets. The offset and support radius in these
// cases are exactly the f32 values that the native kernels receive.
export function rayAccuracy(api) {
  const far = [10, 100, 1000, 10000, 100000, 500000]
  const result = []
  for (const shape of ['sphere', 'capsule']) {
    const w = api.createWorld3()
    const id = w[shape](shape === 'sphere' ? { radius: 0.5 } : { radius: 0.5, height: 2 })
    for (const distance of far) {
      let hits = 0,
        missed = 0,
        falseHits = 0,
        inaccurate = 0,
        peakPoint = 0,
        peakNormal = 0
      for (let i = -128; i <= 128; i++) {
        const z = i / 64
        const t2 = 0.25 - z * z
        const hit = w.ray([-distance, 0, z], [7, 0, 0], { reach: distance + 1 })
        if (t2 < 0) {
          if (hit) falseHits++
          continue
        }
        hits++
        if (!hit || hit.body !== id) {
          missed++
          continue
        }
        const x = -Math.sqrt(t2)
        const position = Math.hypot(hit.point[0] - x, hit.point[1], hit.point[2] - z)
        const normal = Math.hypot(hit.normal[0] - 2 * x, hit.normal[1], hit.normal[2] - 2 * z)
        peakPoint = Math.max(peakPoint, position)
        peakNormal = Math.max(peakNormal, normal)
        if (position > 0.00001 || normal > 0.00001) inaccurate++
      }
      result.push({
        shape,
        distance,
        rays: 257,
        hits,
        missed,
        falseHits,
        inaccurate,
        peakPoint,
        peakNormal,
      })
    }
  }
  return result
}
