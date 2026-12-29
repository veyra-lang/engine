import * as R from '@veyra-lang/engine/render'
import { TAU, clamp } from './kit.mjs'

// Tableware is thrown from cross sections. Every piece has a foot, rounded
// lip and an inner wall where the camera can look down into it.
const serving = {
  jar: [
    [0, 0.012],
    [0.312, 0.012],
    [0.371, 0.018],
    [0.406, 0.041],
    [0.414, 0.086],
    [0.419, 0.614],
    [0.407, 0.687],
    [0.369, 0.726],
    [0.336, 0.747],
    [0.327, 0.879],
    [0.346, 0.907],
    [0.303, 0.916],
    [0.289, 0.871],
    [0.298, 0.746],
    [0.38, 0.651],
    [0.377, 0.108],
    [0.329, 0.078],
    [0, 0.078],
  ],
  tea: [
    [0, 0.012],
    [0.195, 0.012],
    [0.201, 0.05],
    [0.292, 0.093],
    [0.389, 0.182],
    [0.459, 0.323],
    [0.492, 0.531],
    [0.509, 0.613],
    [0.503, 0.64],
    [0.48, 0.65],
    [0.467, 0.637],
    [0.451, 0.51],
    [0.423, 0.347],
    [0.375, 0.235],
    [0.306, 0.172],
    [0.186, 0.123],
    [0, 0.123],
  ],
  pot: [
    [0, 0],
    [0.386, 0],
    [0.459, 0.021],
    [0.484, 0.053],
    [0.498, 0.159],
    [0.5, 0.524],
    [0.516, 0.574],
    [0.509, 0.59],
    [0.477, 0.59],
    [0.459, 0.524],
    [0.459, 0.123],
    [0.4, 0.067],
    [0, 0.067],
  ],
  jug: [
    [0, 0],
    [0.26, 0],
    [0.275, 0.037],
    [0.298, 0.087],
    [0.411, 0.22],
    [0.461, 0.369],
    [0.447, 0.491],
    [0.362, 0.639],
    [0.303, 0.71],
    [0.276, 0.838],
    [0.267, 0.912],
    [0.308, 0.968],
    [0.332, 0.996],
    [0.307, 1.027],
    [0.279, 1.01],
    [0.23, 0.938],
    [0.223, 0.762],
    [0.387, 0.433],
    [0.21, 0.076],
    [0, 0.076],
  ],
  bell: [
    [0, 0.056],
    [0.422, 0.056],
    [0.453, 0.079],
    [0.438, 0.101],
    [0.352, 0.183],
    [0.286, 0.328],
    [0.245, 0.581],
    [0.191, 0.659],
    [0.107, 0.694],
    [0.081, 0.738],
    [0, 0.752],
  ],
  tin: [
    [0, 0],
    [0.357, 0],
    [0.42, 0.022],
    [0.428, 0.041],
    [0.428, 0.081],
    [0.405, 0.093],
    [0.405, 0.807],
    [0.428, 0.828],
    [0.428, 0.843],
    [0.416, 0.871],
    [0, 0.871],
  ],
  potLid: [
    [0, 0],
    [0.446, 0],
    [0.481, 0.027],
    [0.496, 0.059],
    [0.488, 0.085],
    [0.419, 0.118],
    [0.366, 0.169],
    [0.257, 0.209],
    [0.148, 0.226],
    [0, 0.235],
  ],
  flask: [
    [0, 0.035],
    [0.198, 0.035],
    [0.273, 0.071],
    [0.36, 0.147],
    [0.433, 0.283],
    [0.448, 0.362],
    [0.403, 0.521],
    [0.339, 0.587],
    [0.278, 0.623],
    [0.268, 0.658],
    [0.268, 0.69],
    [0.226, 0.694],
    [0.214, 0.663],
    [0.214, 0.612],
    [0.353, 0.483],
    [0.389, 0.32],
    [0.312, 0.157],
    [0, 0.104],
  ],
  tray: [
    [0, 0],
    [0.278, 0],
    [0.306, 0.013],
    [0.361, 0.042],
    [0.404, 0.091],
    [0.485, 0.137],
    [0.501, 0.156],
    [0.493, 0.174],
    [0.441, 0.165],
    [0.364, 0.114],
    [0.29, 0.061],
    [0, 0.058],
  ],
  goblet: [
    [0, 0],
    [0.322, 0],
    [0.402, 0.021],
    [0.424, 0.1],
    [0.431, 0.53],
    [0.454, 0.59],
    [0.471, 0.593],
    [0.474, 0.631],
    [0.405, 0.653],
    [0.334, 0.672],
    [0.241, 0.771],
    [0.191, 0.949],
    [0.199, 0.976],
    [0.211, 1.012],
    [0.189, 1.034],
    [0.154, 1.028],
    [0.14, 0.962],
    [0.146, 0.693],
    [0.289, 0.505],
    [0.292, 0.13],
    [0, 0.114],
  ],
  balloon: [
    [0, 0.063],
    [0.104, 0.063],
    [0.119, 0.135],
    [0.245, 0.269],
    [0.357, 0.418],
    [0.448, 0.596],
    [0.485, 0.743],
    [0.462, 0.916],
    [0.383, 1.049],
    [0.278, 1.119],
    [0.131, 1.178],
    [0, 1.194],
  ],
}

function surface(nx, ny, sample, closed = false) {
  const positions = [],
    indices = [],
    colors = [],
    uv = []
  const w = nx + 1
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const k = i + j * w,
        u = i / nx,
        v = j / ny
      const [x, y, z, shade = 1, r = 1, g = 1, b = 1] = sample(u, v)
      positions.push(x, y, z)
      uv.push(u, v)
      colors.push(shade * r, shade * g, shade * b)
      if (i < nx && j < ny) indices.push(k, k + 1, k + w, k + w, k + 1, k + w + 1)
    }
  const shape = new R.Geometry({ positions, indices, colors, uv })
  shape.computeVertexNormals()
  if (closed) {
    const normal = shape.attributes.normal.array
    for (let j = 0; j <= ny; j++)
      for (let k = 0; k < 3; k++) {
        const p = j * w * 3 + k,
          q = p + nx * 3
        normal[p] = normal[q] = (normal[p] + normal[q]) * 0.5
      }
  }
  return shape
}
function fruit(kind, small = false) {
  return surface(
    small ? 12 : 26,
    small ? 8 : 19,
    (u, v) => {
      const p = v * Math.PI,
        a = u * TAU
      const pear = kind === 'pear',
        citrus = kind === 'orange'
      const lobe = Math.sin(a * 5 + p * 0.29) * 0.022 + Math.cos(3 * a + 0.26) * 0.013
      const radius =
        0.496 * Math.sin(p) * (1 + Math.cos(p) * (pear ? 0.328 : citrus ? 0 : -0.119) + lobe)
      const top = clamp(v * 4 - 3, 0, 1)
      let h = 0.49 - 0.48 * Math.cos(p)
      if (!citrus) h -= top ** 4 * (pear ? 0.021 : 0.116)
      h += lobe * Math.sin(p) * 0.96 * (pear ? 0.33 : 1)
      const c = 0.686 + 0.211 * v + 0.122 * Math.sin(2 * a + 0.13) + lobe
      return [
        Math.sin(a) * radius + (pear ? 0.107 * v * v : 0),
        h,
        Math.cos(a) * radius,
        c,
        1.108,
        0.88 + 0.37 * v,
        0.77 + 0.28 * v,
      ]
    },
    true,
  )
}
function stem() {
  return surface(
    8,
    10,
    (u, t) => {
      const a = TAU * u,
        r = 0.5 - t * 0.216 + 0.082 * Math.cos(3.1 * t)
      return [r * Math.sin(a) + t * t * 0.98, t, r * Math.cos(a) - t * 0.326, 0.73 + 0.27 * t]
    },
    true,
  )
}
function raspberry() {
  return surface(
    28,
    18,
    (u, v) => {
      const a = TAU * u,
        t = v * Math.PI
      const row = (v * 7.31) % 1,
        x = (u * 12 + 0.47 * Math.sin(22.93 * v)) % 1
      const d = Math.min(1, Math.hypot((x - 0.5) * 2, (row - 0.5) * 2))
      const mound = Math.sqrt(Math.max(0.0, 1.0 - d * d))
      const r =
        (0.431 + 0.08 * mound) *
        Math.pow(Math.max(0.0001, Math.sin(t)), 0.73) *
        (1 - 0.172 * Math.cos(t))
      const h = 0.483 - 0.49 * Math.cos(t)
      return [r * Math.sin(a), h, r * Math.cos(a), 0.613 + 0.411 * mound, 1, 0.91, 0.89]
    },
    true,
  )
}
function towel() {
  return surface(21, 27, (u, t) => {
    const fold = 0.013 * Math.sin(17.86 * u + 0.45 * Math.sin(t * 7.93)) + 0.007 * Math.sin(u * 32)
    const drop = Math.max(0, t - 0.454) / 0.546
    const turn = Math.min(1, drop * 8.14)
    const x = (u - 0.5) * (1 + 0.051 * drop),
      y = 0.017 + fold - 0.928 * drop + 0.057 * Math.sin(turn * 1.56)
    const z =
      -0.553 + Math.min(t, 0.454) * 1.116 + 0.089 * Math.sin(turn * 1.57) + drop * 0.046 + fold
    return [x, y, z, 1]
  })
}
function petal(fold = 0.085, droop = 0.03, fan = 1) {
  return surface(5, 6, (u, t) => {
    const a = u * 2 - 1,
      span = Math.pow(Math.max(0.0001, Math.sin(t * Math.PI)), 0.831) * 0.498
    const blade = span * fan * (0.771 + t * 0.361) * (1 + 0.026 * Math.sin(52 * t))
    const y = 0.18 * Math.sin(t * 3.1) + fold * Math.abs(a) * Math.sin(t * 2.7) - t * t * droop
    return [
      a * blade,
      y,
      -t,
      (0.738 + 0.31 * t + 0.28 * Math.exp(-32 * Math.abs(a))) *
        (1 - 0.078 * Math.sin((t - 0.186 * Math.abs(a)) * 37)),
    ]
  })
}
function cap() {
  return surface(
    48,
    6,
    (u, v) => {
      const a = TAU * u,
        bend = 0.027 * Math.sin(a * 12) + 0.018 * Math.cos(9 * a)
      const r = 0.445 - v * 0.088 + bend * (1 - v)
      return [
        r * Math.sin(a),
        v * 0.175 + bend * 0.42 * (1 - v),
        r * Math.cos(a),
        0.918 + 0.069 * Math.sin(a * 12),
      ]
    },
    true,
  )
}
function loaf() {
  return surface(
    42,
    24,
    (u, t) => {
      const a = u * TAU,
        z = t - 0.5
      const width = Math.pow(Math.max(0.000001, Math.sin(t * Math.PI)), 0.361)
      const side = Math.sin(a) * 0.5 * width
      const high = Math.cos(a)
      const notch = Math.pow(Math.max(0, Math.sin(31 * t + side * 2.9)), 7) * Math.max(0, high) ** 3
      const crust = (0.89 + 0.084 * high) * (0.98 + 0.029 * Math.sin(16 * a + 7 * t))
      const h = (0.394 + high * 0.412) * width - 0.053 * notch
      return [
        side,
        Math.max(h, 0.007),
        z,
        crust,
        1.12 - 0.255 * notch,
        0.91 - 0.35 * notch,
        0.85 - 0.34 * notch,
      ]
    },
    true,
  )
}

// A cut loaf has two different surfaces. The same profile builds both
// the scored top and the freshly exposed crumb so their edges meet.
function splitLoaf() {
  function profile(u, t) {
    const a = TAU * u
    const lobe = Math.pow(Math.max(0.000001, Math.sin(0.768 * t * Math.PI)), 0.323)
    const lane = 0.491 * Math.sin(a) * lobe,
      crest = Math.cos(a)
    const knife = Math.max(0, Math.sin((t - 0.026) * 13.17 + lane * 3.13)) ** 9
    const split = knife * Math.max(0, crest) ** 2 * 0.074
    const y = lobe * (0.442 + 0.444 * crest) - split
    return [
      lane,
      y,
      t - 0.5,
      0.676 + 0.43 * y + 0.28 * knife,
      1,
      1 - 0.142 * (1 - y),
      0.672 + 0.187 * y,
    ]
  }
  const dough = surface(32, 32, profile, true)
  const open = surface(
    32,
    7,
    (u, t) => {
      const [x, y, z] = profile(1 - u, 1)
      return [x * t, 0.349 + (y - 0.349) * t, z + 0.009 * (1 - t * t), 0.98 - 0.26 * t * t]
    },
    true,
  )
  return { dough, open }
}
function pastry() {
  return surface(
    21,
    48,
    (u, v) => {
      const a = u * TAU,
        q = (v - 0.5) * Math.PI * 1.52
      const layer = Math.abs(Math.sin(v * TAU * 5))
      const r = (0.138 + 0.052 * layer) * Math.pow(Math.max(0.0001, Math.sin(v * Math.PI)), 0.47)
      const radius = 0.317 + Math.sin(a) * r
      return [
        radius * Math.sin(q),
        0.174 + Math.cos(a) * r,
        -radius * Math.cos(q),
        0.71 + layer * 0.25,
        1.1,
        1,
        0.85,
      ]
    },
    true,
  )
}
function placemat() {
  return surface(19, 6, (u, v) => {
    const x = u - 0.5,
      z = 0.5 - v
    const h =
      0.031 * Math.sin(u * 29 + v * 1.5) * Math.cos(13.4 * v) +
      0.06 * Math.sin(u * 9) * Math.cos(v * 5.2)
    return [x, h, z, 1]
  })
}
function awning() {
  return surface(14, 8, (u, t) => {
    const r = t * Math.PI * 0.5,
      f = Math.sin(Math.PI * u)
    return [u - 0.5, 0.49 * Math.sin(r) - 0.045 * f, 0.51 * (Math.cos(r) - 1), 0.821 + t * 0.197]
  })
}
function peak() {
  return surface(
    22,
    16,
    (u, v) => {
      const a = u * TAU,
        f = Math.sin(a * 3 + v * 0.63) + 0.5 * Math.sin(8 * a + v * 1.47)
      const r = Math.pow(1.0 - v, 0.77) * 0.51 * (1 + 0.12 * f)
      const snow = clamp((v - 0.7 + 0.045 * f) * 7, 0, 1)
      return [
        r * Math.sin(a) + 0.082 * v,
        v,
        r * Math.cos(a),
        0.65 + 0.37 * v,
        1 + 0.69 * snow,
        1 + 0.591 * snow,
        1 + 0.4 * snow,
      ]
    },
    true,
  )
}
function handle() {
  return surface(
    12,
    21,
    (u, v) => {
      const a = u * TAU,
        p = v * Math.PI * 1.187 - 0.094 * Math.PI
      const size = 0.064 + 0.013 * Math.cos(p * 4)
      const reach = 0.45 + size * Math.sin(a)
      return [reach * Math.sin(p), -reach * Math.cos(p), Math.cos(a) * size]
    },
    true,
  )
}
function cloud() {
  return surface(
    20,
    12,
    (u, v) => {
      const a = u * TAU,
        p = Math.PI * (v - 0.5)
      const g =
        0.023 * Math.sin(3.1 * p + 5 * a) +
        0.011 * Math.cos(a * 8 - p * 3) +
        0.012 * Math.sin(6 * p)
      const r = Math.cos(p) * (0.48 + g)
      return [
        r * Math.sin(a),
        Math.sin(p) * 0.461 + g * Math.cos(p),
        r * Math.cos(a),
        0.72 + 0.29 * v,
      ]
    },
    true,
  )
}
function outcrop() {
  return surface(
    32,
    13,
    (u, v) => {
      const a = TAU * u,
        t = v
      const strata =
        0.029 * Math.sin(12 * a + t * 0.74) +
        0.031 * Math.cos(8 * a + Math.sin(t * 2.7)) +
        0.024 * Math.cos(5 * a)
      const terrace = 0.043 * Math.sin(6 * t + 1.12 * a) + 0.021 * Math.cos(28 * t + 4 * a)
      const r = (0.476 + strata + terrace) * Math.pow(t, 0.382)
      return [r * Math.sin(a), t - 1, r * Math.cos(a), 0.521 + 0.513 * t + strata]
    },
    true,
  )
}
function spill() {
  return surface(11, 14, (u, v) => {
    const x = (u - 0.5) * (0.87 + 0.22 * Math.sin(v * 4) + 0.153 * Math.cos(u * 6.28))
    const y = 1 - v * 0.981 + 0.012 * Math.sin(u * 19)
    const z = 0.39 * Math.sqrt(v) + 0.032 * Math.sin(13 * u + v * 3.1)
    return [x, y, z, 0.77 + 0.23 * Math.sin(u * 19 + v * 0.63)]
  })
}
export function carvedModels(low = false) {
  const all = {}
  for (const [name, path] of Object.entries(serving)) {
    const facets =
      name === 'goblet' ? 16 : name === 'tin' ? 23 : name === 'tray' || name === 'tea' ? 27 : 33
    all[name] = R.lathe(path, low ? Math.max(14, Math.floor(facets * 0.74)) : facets)
  }
  return {
    ...all,
    ...splitLoaf(),
    apple: fruit('apple'),
    pear: fruit('pear'),
    orange: fruit('orange'),
    smallApple: fruit('apple', true),
    stem: stem(),
    berry: raspberry(),
    towel: towel(),
    leaf: petal(),
    petal: petal(0.2, -0.18, 1.14),
    ruffle: cap(),
    loaf: loaf(),
    pastry: pastry(),
    cloth: placemat(),
    awning: awning(),
    peak: peak(),
    lug: handle(),
    cloud: cloud(),
    outcrop: outcrop(),
    spill: spill(),
  }
}
