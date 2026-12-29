import * as R from '@veyra-lang/engine/render'
import { TAU } from './kit.mjs'
import { rounds } from './skins.mjs'
import { stamp } from './stamps.mjs'

// A raised carving is constructed in shaft and arc coordinates. Mapping every
// vertex onto the cylinder keeps the petals, herbs and stars on the rind.
export function carveRind(vm, recipe, coarse = false) {
  if (!Number.isInteger(recipe) || !rounds[recipe]) throw RangeError('Unknown cheese')
  const positions = [],
    indices = [],
    colors = []
  const radius = vm.s.wheelRadius,
    width = vm.s.halfWidth
  // The original garnish recipes were measured on a mould with these dimensions.
  const shaft = 0.153,
    arc = 0.378
  const tint = new R.RGB()
  let base = 0,
    lastTone
  function vertex(x, y, h, tone, shade = 1) {
    const phi = base - y / arc
    // Ease down the highest legacy petals under Mimo’s paws. A hard clamp
    // would leave a flat area on the old crescent and flowers.
    const rise = h <= 0.003 ? h : 0.003 + 0.00115 * (1 - Math.exp(-((h - 0.003) / 0.004)))
    const r = radius * (1 + rise / arc)
    positions.push((x * width) / shaft, r * Math.cos(phi), r * Math.sin(phi))
    if (tone !== lastTone) {
      tint.set(tone)
      lastTone = tone
    }
    colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
  }
  function patch(columns, rows, sample) {
    if (coarse) {
      columns = Math.max(2, Math.ceil(columns * 0.5))
      // Short polygon edges (for example a honey cell) retain every corner.
      if (rows > 6) rows = Math.max(5, Math.ceil(rows * 0.6))
    }
    const start = positions.length / 3,
      step = columns + 1
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= columns; j++) {
        const k = start + i * step + j
        sample(j / columns, i / rows)
        if (i < rows && j < columns) indices.push(k, k + 1, k + step, k + step, k + 1, k + step + 1)
      }
  }
  function lobe(x, y, width, height, angle, tone, depth = 0.009, pointed = false) {
    const sn = Math.sin(angle),
      cs = Math.cos(angle)
    patch(10, 8, (u, v) => {
      const f = u * 2 - 1,
        p = v * Math.PI
      const wave = Math.pow(Math.max(0.0001, Math.sin(p)), pointed ? 0.966 : 0.556)
      const dx = width * f * wave,
        dy = (v - 0.5) * height
      const relief = Math.pow(Math.max(0, 1 - f * f), 0.694) * wave
      vertex(
        x + cs * dx - sn * dy,
        y + sn * dx + cs * dy,
        -0.0017 + depth * relief,
        tone,
        0.781 + 0.243 * relief,
      )
    })
  }
  function twist(x, y, w, h, tone) {
    patch(8, 21, (u, v) => {
      const f = u * 2 - 1,
        t = v - 0.5
      vertex(
        x + w * 0.5 * Math.sin(2.07 * t) + 0.0027 * f,
        y + h * t,
        0.0017 + 0.0031 * (1 - f * f),
        tone,
      )
    })
  }
  function star(x, y, r, turn) {
    patch(32, 5, (u, v) => {
      const a = u * TAU + turn
      const d = r * Math.max(0.001, v) * (0.379 + 0.621 * Math.pow(Math.abs(Math.cos(a * 2)), 4.57))
      vertex(
        x + d * Math.sin(a),
        y + d * Math.cos(a),
        0.011 - 0.012 * v,
        '#ffb535',
        1.04 + 0.36 * Math.sin(4 * a),
      )
    })
  }
  for (let j = 0; j < 2; j++) {
    base = (j + 0.5) * Math.PI
    if (!recipe || recipe > 3) {
      stamp(recipe, patch, (x, y, h, tone, shade) =>
        vertex(0.096 * x, 0.115 * y, 0.00137 + 0.0021 * h, tone, shade),
      )
    } else if (recipe === 1) {
      for (let n = 0; n < 8; n++) {
        const a = (TAU * n) / 8 + 0.17
        lobe(-0.04 * Math.sin(a), 0.04 * Math.cos(a), 0.017, 0.062, a, '#fff0c1', 0.012)
      }
      lobe(0, 0, 0.019, 0.041, 0, '#e5791c', 0.015)
    } else if (recipe === 2) {
      lobe(0.013, 0.019, 0.049, 0.172, -0.397, '#92ac22', 0.012, true)
      twist(0.008, 0.015, 0.081, 0.153, '#b4c740')
      for (const side of [-1, 1]) {
        const y = side * 0.209
        twist(-0.012, y, 0.133 * side, 0.211, '#d9b752')
        for (let n = 0; n < 6; n++) {
          const f = n / 5 - 0.5
          const x = f * 0.111 + (n % 2 ? 0.021 : -0.021)
          lobe(
            x,
            y + side * f * 0.149,
            0.011,
            0.106,
            side * (n % 2 ? -0.877 : 0.256),
            '#abb63e',
            0.009,
            true,
          )
        }
      }
    } else {
      patch(11, 30, (u, v) => {
        const a = (v - 0.5) * Math.PI * 1.521
        const t = Math.max(0.001, Math.sin(v * Math.PI)),
          r = 0.064 + 0.034 * t * (1 - 2 * u)
        vertex(
          0.029 - r * Math.cos(a),
          r * Math.sin(a),
          -0.001 + 0.013 * Math.sqrt(Math.max(0, 4 * u * (1 - u) * t)),
          '#efac36',
          0.872 + 0.164 * t,
        )
      })
      star(0.019, 0.186, 0.051, 0.157)
      star(-0.052, -0.155, 0.044, 0.436)
      star(0.042, -0.247, 0.054, 0.243)
    }
  }
  // A pair of guide lines and trailing dashes make roll visible from the
  // chase camera, even in a small viewport or on an unmarked stretch of wax.
  const [, , accent] = rounds[recipe].colors
  if (recipe !== 2)
    for (const side of [-1, 1]) {
      base = 0
      patch(4, 115, (u, v) => {
        const f = 2 * u - 1
        const waviness = recipe > 3 ? 0.002 * Math.sin(v * TAU * ((recipe % 6) + 4)) : 0
        vertex(
          side * (0.111 + waviness) + f * 0.0047,
          v * TAU * arc,
          0.0011 + 0.0012 * (1 - f * f),
          !recipe ? '#af481d' : '#ffe4ad',
        )
      })
    }
  for (const turn of [0, Math.PI]) {
    base = turn
    for (const side of [-1, 1]) {
      lobe(0.039 * side, 0, 0.013, 0.106, side * 0.989, accent, 0.0056, true)
      lobe(0.032 * side, -0.055, 0.011, 0.082, side * 0.989, '#fff0b8', 0.0052, true)
    }
    for (let j = 0; j < 3; j++)
      lobe(
        0,
        0.157 + j * 0.083,
        0.024 - j * 0.005,
        0.05 - j * 0.009,
        0,
        j === 1 ? '#fff1be' : accent,
        0.0056,
      )
  }
  const mesh = new R.Geometry({ positions, indices, colors })
  mesh.computeVertexNormals()
  return mesh
}
