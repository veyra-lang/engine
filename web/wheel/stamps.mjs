// Raised stamps are drawn in a two-dimensional work space. A curved mould
// bends them onto the rolling surface. The same dies can stamp cloth badges.
import { rounds } from './skins.mjs'

const sin = Math.sin,
  cos = Math.cos,
  pi = Math.PI,
  tau = pi * 2
const milk = '#fff4cd',
  gold = '#ffb52e',
  scarlet = '#ec372b',
  ink = '#442139'
const leaf = '#659739',
  sky = '#6bd6ec',
  coral = '#ff734d'
const path =
  (x, y, w, h, start = 0, span = tau) =>
  t => [x + w * sin(t * span + start), y + h * cos(t * span + start)]
export function stamp(id, patch, vertex) {
  const [, wax, accent] = rounds[id].colors
  let layer = 0
  // Small overlaps are intentional. The last row of one stroke tucks under
  // the next. Radial relief stays under one percent of the wheel radius.
  function bead(x, y, w, h, tone, angle = 0, point = 0.51, tip = 0) {
    const sx = sin(angle),
      cx = cos(angle),
      lift = 0.076 * layer++
    const length = Math.abs(h * cx) + Math.abs(w * sx)
    patch(w < 0.15 ? 4 : 7, Math.max(h < 0.18 ? 5 : 8, Math.ceil(length * 21)), (u, v) => {
      const t = u * 2 - 1,
        l = v * 2 - 1
      const q = Math.max(0.002, 1 - l * l) ** point
      const a = w * t * q * (1 + l * tip),
        b = h * l
      const r = (1 - t * t) * q
      vertex(x + cx * a + sx * b, y - sx * a + cx * b, lift + 0.049 * r, tone, 0.8 + 0.26 * r)
    })
  }
  const dot = (x, y, w, tone) => bead(x, y, w, w, tone)
  function sweep(tone, width, n, sample, taper = 0) {
    const lift = 0.076 * layer++
    patch(4, n, (u, t) => {
      const [x, y] = sample(t),
        [a, b] = sample(t - 0.0001),
        [c, d] = sample(t + 0.0001)
      const l = u * 2 - 1,
        q = 1 - taper + taper * Math.sin(pi * t)
      const dxy = (l * width * q) / Math.max(0.0000001, Math.hypot(a - c, b - d))
      vertex(
        x + dxy * (d - b),
        y + dxy * (a - c),
        lift + 0.049 * q * (1 - l * l),
        tone,
        1.02 - 0.2 * l * l,
      )
    })
  }
  const line = (x, y, a, b, w, c) => sweep(c, w, 4, t => [x + (a - x) * t, y + (b - y) * t])
  const ring = (x, y, r, w, color) => sweep(color, w, 20, path(x, y, r, r))
  function petals(x, y, count, r, w, h, a, b, offset = 0) {
    for (let i = 0; i < count; i++) {
      const f = (i * tau) / count + offset
      bead(x + r * sin(f), y + r * cos(f), w, h, i % 2 ? a : b, f, 0.81, -0.12)
    }
  }
  function star(x, y, size, c) {
    petals(x, y, 5, size * 0.39, size * 0.28, size * 0.63, c, c)
    dot(x, y, size * 0.31, c)
  }
  function mint(x, y, a) {
    bead(x, y, 0.185, 0.36, leaf, a, 0.93)
    bead(x, y, 0.035, 0.335, '#bddc48', a)
  }
  function sprinkles(x, y, r, count, size, c, offset = 0) {
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count + offset
      dot(x + r * sin(a), y + r * cos(a), size, c)
    }
  }
  switch (id) {
    case 0:
      petals(0, 0, 10, 0.63, 0.125, 0.32, '#cf3923', accent)
      dot(0, 0, 0.54, accent)
      dot(0, 0, 0.423, milk)
      dot(0, 0, 0.276, '#f37216')
      dot(-0.084, 0.081, 0.074, milk)
      break
    case 4:
      bead(0, -0.11, 0.595, 0.76, '#ff6151', 0.09, 0.61, 0.44)
      for (let i = -1; i < 2; i++) {
        bead(0.29 * i, 0.57 + 0.062 * Math.abs(i), 0.167, 0.334, '#95ce50', 0.91 * i, 0.88)
        bead(0.285 * i, 0.094, 0.046, 0.105, accent, 0.18 * i)
      }
      for (const x of [-0.14, 0.14]) bead(x, -0.29, 0.046, 0.106, accent, x)
      break
    case 5:
      bead(0.02, 0, 0.428, 1.03, '#7eca3b', 0.563, 0.83)
      bead(0.027, 0, 0.33, 0.78, '#35522a', 0.58)
      for (let i = -1; i < 2; i++) dot(i * 0.262, i * 0.381, 0.195, accent)
      mint(0.492, 0.613, 1.42)
      break
    case 6:
      petals(0, 0, 7, 0.51, 0.28, 0.425, '#f97996', accent)
      sweep(milk, 0.07, 32, t => path(0, 0, 0.056 + 0.494 * t, 0.056 + 0.494 * t, 0, 3.2 * pi)(t))
      dot(0, 0, 0.122, gold)
      break
    case 7:
      sweep(accent, 0.076, 22, path(0, -0.497, 0.815, 0.315))
      sweep(milk, 0.06, 16, path(0, -0.441, 0.48, 0.171))
      bead(0, 0.32, 0.36, 0.63, accent, 0, 0.63, -0.65)
      bead(-0.18, 0.273, 0.062, 0.183, milk, 0.183)
      break
    case 8:
      for (const [x, y] of [
        [-0.381, -0.2],
        [0.381, -0.2],
        [0, 0.476],
      ]) {
        sweep(accent, 0.071, 6, path(x, y, 0.439, 0.439))
        dot(x, y, 0.203, '#f87313')
        dot(x - 0.061, y + 0.082, 0.071, milk)
      }
      break
    case 9:
      for (const [x, y, w, lean] of [
        [-0.34, 0.06, 0.65, -0.3],
        [0.42, -0.3, 0.419, 0.27],
      ]) {
        bead(x - lean * 0.35, y - 0.27, w * 0.334, w * 0.769, milk, lean)
        bead(x, y + 0.177, w, w * 0.725, accent, lean, 0.62, -0.36)
        for (let i = -1; i <= 1; i++)
          dot(x + w * i * 0.564, y + 0.24 - w * i * lean * 0.54, w * 0.138, milk)
      }
      break
    case 10:
      ring(0, 0.636, 0.208, 0.082, gold)
      line(0, 0.46, 0, -0.713, 0.097, accent)
      line(-0.48, 0.216, 0.48, 0.216, 0.083, accent)
      sweep(accent, 0.092, 14, path(0, 0.01, 0.842, 0.723, 1.808, 2.67))
      for (const x of [-1, 1]) bead(x * 0.74, -0.228, 0.19, 0.228, accent, x * 0.58, 0.92)
      break
    case 11:
      ring(0, 0, 0.62, 0.262, milk)
      for (let i = 0; i < 4; i++)
        sweep(accent, 0.274, 5, path(0, 0, 0.624, 0.624, -0.255 + (i * pi) / 2, 0.61))
      ring(0, 0, 0.852, 0.044, gold)
      break
    case 12:
      for (const i of [-1, 1])
        bead(i * 0.52, 0.345, 0.136, 0.525, accent, (i * pi) / 2, 0.11, 0.725)
      line(0, -0.714, 0, 0.3, 0.252, milk)
      line(-0.27, -0.309, 0.27, -0.111, 0.133, scarlet)
      dot(0, 0.377, 0.255, accent)
      bead(0, 0.735, 0.37, 0.231, coral, 0, 0.823, -0.571)
      line(-0.551, -0.72, 0.57, -0.72, 0.092, sky)
      break
    case 13:
      bead(-0.115, 0.09, 0.466, 0.772, accent, -0.588, 0.6, 0.39)
      for (const a of [-0.17, 1.339]) bead(0.48, -0.549, 0.196, 0.371, gold, -a, 0.86)
      bead(-0.096, 0.333, 0.328, 0.25, milk)
      dot(-0.287, 0.429, 0.107, ink)
      break
    case 14:
      for (const x of [-1, 0, 1]) dot(x * 0.5, x ? 0.233 : 0.445, x ? 0.377 : 0.479, milk)
      line(0.18, 0.211, -0.183, -0.373, 0.129, accent)
      line(-0.263, -0.293, 0.278, -0.293, 0.107, accent)
      line(0.216, -0.229, -0.159, -0.863, 0.128, accent)
      break
    case 15:
      line(0, 0.889, 0, -0.949, 0.056, accent)
      dot(0, 0.027, 0.683, scarlet)
      for (const i of [-1, 0, 1]) bead(i * 0.323, 0.01, 0.091, i ? 0.529 : 0.656, accent)
      for (const i of [-1, 1]) line(-0.34, i * 0.605, 0.34, i * 0.605, 0.076, gold)
      break
    case 16:
      ring(0, 0, 0.763, 0.124, accent)
      for (let i = 0; i < 4; i++) {
        const a = (pi * i) / 4
        line(-0.71 * sin(a), -0.71 * cos(a), 0.71 * sin(a), 0.71 * cos(a), 0.071, gold)
      }
      dot(0, 0, 0.26, milk)
      dot(0, 0, 0.159, coral)
      break
    case 17:
      for (const i of [-1, 1])
        bead(i * 0.642, i * -0.236, 0.366, 0.327, accent, i * 1.953, 0.214, 0.871)
      dot(0, 0, 0.53, '#f26aa2')
      for (const i of [-1, 0, 1]) bead(i * 0.254, i * -0.07, 0.092, i ? 0.387 : 0.51, accent, 0.43)
      break
    case 18:
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          const x = 0.4 * i,
            y = 0.4 * j
          bead(x, y, 0.36, 0.36, accent, 0, 0.106)
          bead(x, y - 0.031, 0.286, 0.257, '#7a382d', 0, 0.11)
          bead(x - 0.018, y - 0.024, 0.193, 0.179, '#a25633', 0, 0.136)
        }
      break
    case 19:
      dot(0, 0, 0.899, milk)
      for (let i = 0; i < 7; i++)
        sweep(
          i % 2 ? wax : scarlet,
          0.117,
          11,
          t => path(0, 0, t * 0.84, t * 0.84, (i * tau) / 7, 0.876)(t),
          0.375,
        )
      dot(0, 0, 0.153, milk)
      break
    case 20:
      bead(0, -0.41, 0.353, 0.549, gold, 0, 0.368, 0.686)
      for (const i of [-1, 1]) dot(i * 0.266, 0.253, 0.331, accent)
      dot(0, 0.49, 0.393, '#ff9b82')
      dot(0, 0.826, 0.159, scarlet)
      break
    case 21:
      line(-0.815, -0.212, 0.79, -0.212, 0.239, accent)
      line(-0.512, 0, -0.512, 0.497, 0.243, scarlet)
      line(-0.84, 0.526, -0.18, 0.526, 0.085, accent)
      line(0.48, -0.08, 0.48, 0.365, 0.118, scarlet)
      for (const x of [-0.51, 0, 0.51]) dot(x, -0.513, 0.207, milk)
      dot(0.48, 0.649, 0.157, milk)
      break
    case 22:
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.31
        bead(
          0.55 * sin(a),
          -0.53 + 0.55 * cos(a),
          0.174,
          0.761,
          i % 2 ? '#f4947b' : accent,
          a,
          0.563,
          0.51,
        )
      }
      dot(0, -0.56, 0.28, milk)
      break
    case 23:
      sweep(accent, 0.166, 25, t =>
        path(0.09, 0.079, 0.145 + 0.677 * t, 0.103 + 0.646 * t, -0.53, tau * 1.05)(t),
      )
      for (const i of [-1, 0, 1]) dot(i * 0.491, -0.68, 0.196, milk)
      dot(-0.628, 0.5, 0.127, milk)
      break
    case 24:
      star(0, 0, 0.947, accent)
      sprinkles(0, 0, 0.509, 5, 0.074, milk)
      dot(0, 0, 0.158, gold)
      break
    case 25:
      dot(0, 0, 0.844, gold)
      dot(0, 0, 0.638, ink)
      dot(0, 0, 0.53, accent)
      sprinkles(0, 0, 0.749, 10, 0.066, milk)
      bead(-0.201, 0.16, 0.063, 0.224, milk, 0.57)
      break
    case 26:
      for (let i = -1; i <= 1; i++)
        sweep(i ? accent : milk, 0.077, 9, t => [
          0.374 * i + 0.098 * sin(7 * t),
          0.03 - t * (i ? 0.717 : 0.947),
        ])
      bead(0, 0.348, 0.767, 0.558, accent, 0, 0.547, -0.354)
      dot(-0.356, 0.513, 0.125, milk)
      break
    case 27:
      for (const i of [-1, 1]) {
        sweep(accent, 0.113, 9, t => [i * (0.071 + 0.54 * t), -0.789 + 0.938 * t * t])
        line(i * 0.58, 0.014, i * 0.58, 0.524, 0.106, accent)
        dot(i * 0.58, 0.525, 0.135, milk)
      }
      line(0, -0.86, 0, 0.76, 0.13, accent)
      line(-0.344, 0.434, 0.05, -0.13, 0.086, accent)
      dot(0, 0.765, 0.149, milk)
      break
    case 28:
      for (let i = 0; i < 4; i++) {
        const a = (pi * i) / 2
        bead(
          0.471 * sin(a),
          0.471 * cos(a),
          0.269,
          0.492,
          i % 2 ? accent : milk,
          a + 0.443,
          0.739,
          0.483,
        )
      }
      dot(0, 0, 0.182, gold)
      break
    case 29:
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.349
        bead(
          0.538 * sin(a),
          -0.49 + 0.54 * cos(a),
          0.177,
          0.726,
          i % 2 ? gold : accent,
          a,
          0.15,
          0.899,
        )
      }
      dot(0, -0.491, 0.171, milk)
      break
    case 30:
      for (const i of [-1, 1]) bead(0.469 * i, 0.19, 0.227, 0.707, accent, 0.74 * i, 0.981)
      line(0, -0.412, -0.312, 0.674, 0.104, milk)
      bead(-0.527, 0.622, 0.124, 0.315, gold, 1.19, 0.772)
      bead(0.14, -0.412, 0.266, 0.546, milk, 1.218, 0.947)
      break
    case 31:
      sweep(coral, 0.053, 11, t => [0.229 * sin(t * 4.7), -0.35 - 0.601 * t])
      bead(0.01, 0.226, 0.608, 0.734, accent, -0.224, 1.5)
      line(-0.551, 0.127, 0.577, 0.351, 0.05, scarlet)
      line(-0.118, 0.855, 0.121, -0.398, 0.048, scarlet)
      break
    case 32:
      line(-0.602, 0, 0.602, 0, 0.552, accent)
      for (const i of [-1, 1]) {
        line(-0.686, i * 0.471, 0.686, i * 0.471, 0.092, gold)
        line(i * 0.561, 0.771, i * 0.249, 0.546, 0.059, milk)
        line(i * 0.455, -0.43, 0, 0.434, 0.063, milk)
      }
      break
    case 33:
      sweep(accent, 0.18, 19, t => [0.422 * Math.sin(6.6 * t), 0.617 - 1.44 * t])
      for (const i of [-1, 1]) {
        line(0.191 * i, 0.551, 0.409 * i, 0.933, 0.092, coral)
        bead(i * 0.38, 0.103, 0.091, 0.518, milk, i * 0.517)
      }
      bead(0, 0.412, 0.481, 0.409, accent)
      for (const i of [-1, 1]) dot(0.184 * i, 0.456, 0.072, ink)
      break
    case 34:
      for (const i of [-1, 1]) line(0.561 * i, -0.771, 0, 0.217, 0.075, gold)
      line(-0.737, -0.156, 0.667, 0.553, 0.151, accent)
      bead(0.651, 0.506, 0.191, 0.392, sky, -0.498, 0.249)
      star(-0.586, 0.627, 0.279, milk)
      break
    case 35:
      dot(0, 0, 0.623, accent)
      sweep(gold, 0.114, 22, t => [sin(t * tau), 0.32 * sin(t * tau) + 0.216 * cos(t * tau)])
      dot(0.661, 0.653, 0.138, milk)
      break
    case 36:
      bead(0.078, 0.142, 0.335, 0.808, milk, 0.58, 0.728)
      bead(0.369, 0.607, 0.207, 0.333, accent, 0.58, 0.824)
      dot(0.082, 0.162, 0.153, sky)
      for (const i of [-1, 1])
        bead(-0.227 + i * 0.291, -0.211 - i * 0.203, 0.139, 0.329, accent, 0.585 - i * 0.59)
      bead(-0.406, -0.571, 0.117, 0.394, gold, 0.57, 0.81)
      break
    case 37:
      for (const i of [-1, 0, 1])
        sweep(
          i ? coral : gold,
          0.073,
          11,
          t => [
            0.266 - 0.956 * t + 0.136 * i,
            0.25 - 0.939 * Math.sqrt(Math.max(0, t)) - 0.112 * i,
          ],
          0.219,
        )
      star(0.256, 0.219, 0.706, accent)
      break
    case 38:
      dot(0, 0, 0.795, accent)
      dot(0.126, 0.163, 0.708, ink)
      ring(0.092, 0.124, 0.718, 0.045, milk)
      star(-0.532, 0.477, 0.339, milk)
      break
    case 39:
      petals(0, 0, 12, 0.633, 0.138, 0.391, accent, sky)
      dot(0, 0, 0.559, gold)
      dot(0, 0, 0.413, accent)
      star(0, 0, 0.369, milk)
      break
    default:
      throw RangeError('This round uses a hand-carved garnish')
  }
}
