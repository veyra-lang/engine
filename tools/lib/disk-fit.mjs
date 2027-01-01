const pi = Math.PI
// This is the projected circular aperture integral, independent of the
// direction. Substitute x=cos(a) to avoid singularities at the rim.
function mean(w) {
  let s = 0
  for (let i = 0; i < 54; i++) {
    const a = (pi * (i + 0.5)) / 54
    s += 2 * Math.sin(a) ** 2 * Math.cos(w * Math.cos(a))
  }
  return s / 54
}
// Fit the complex response of the point set to a circular aperture.
// Momentum descent on a weighted mix of quadratic and quartic error,
// then project onto a centred unit disk with second moment 1/2.
// The search grid is deliberately distinct from the evaluation grid.
export function fit(q) {
  const steps = 75
  const n = q.length
  const dx = new Float64Array(n),
    dy = new Float64Array(n)
  const x = Float64Array.from(q, o => o.x),
    y = Float64Array.from(q, o => o.y)
  const ax = new Float64Array(n),
    ay = new Float64Array(n)
  const co = new Float64Array(n),
    si = new Float64Array(n)
  const count = 1769
  const grid = Array.from({ length: count }, (_, i) => {
    const a = pi * ((i * 0.61803398875 + 0.51) % 1)
    const f = 0.02 + (6.2 * (i + 0.5)) / count
    const w = 2 * pi * f
    return [w * Math.cos(a), w * Math.sin(a), mean(w), Math.pow(1 + f * f, -1.8)]
  })
  const velocity = 0.045 / Math.sqrt(n)
  for (let iter = 0; iter < steps; iter++) {
    dx.fill(0)
    dy.fill(0)
    for (const [u, v, a, wt] of grid) {
      let real = 0,
        imag = 0
      for (let i = 0; i < n; i++) {
        const t = x[i] * u + y[i] * v
        real += co[i] = Math.cos(t)
        imag += si[i] = Math.sin(t)
      }
      real = real / n - a
      imag /= n
      const value = (real * real + imag * imag) * n
      const weight = wt * (value + 2)
      for (let i = 0; i < n; i++) {
        const d = (imag * co[i] - real * si[i]) * weight
        dx[i] += u * d
        dy[i] += v * d
      }
    }
    let norm = 0
    for (let i = 0; i < n; i++) norm += dx[i] * dx[i] + dy[i] * dy[i]
    let mx = 0,
      my = 0
    const scale = velocity * Math.sqrt(n / norm) * Math.pow(1 - iter / steps, 1.5)
    for (let i = 0; i < n; i++) {
      ax[i] = (ax[i] - dx[i] * scale) * 0.75
      ay[i] = (ay[i] - dy[i] * scale) * 0.75
      x[i] += ax[i]
      y[i] += ay[i]
      const r = Math.max(Math.hypot(x[i], y[i]), 1)
      x[i] /= r
      y[i] /= r
    }
    for (let repeat = 0; repeat < (iter === steps - 1 ? 24 : 3); repeat++) {
      mx = 0
      my = 0
      let sum = 0
      for (let i = 0; i < n; i++) {
        mx += x[i]
        my += y[i]
      }
      for (let i = 0; i < n; i++) {
        x[i] -= mx / n
        y[i] -= my / n
        sum += x[i] * x[i] + y[i] * y[i]
      }
      const gain = Math.sqrt((n * 0.5) / sum)
      for (let i = 0; i < n; i++) {
        const v = Math.min(gain, 1 / Math.hypot(x[i], y[i]))
        x[i] *= v
        y[i] *= v
      }
    }
  }
  for (let i = 0; i < n; i++) {
    q[i].x = x[i]
    q[i].y = y[i]
  }
}
