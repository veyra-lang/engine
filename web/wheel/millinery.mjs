import { bakers, rounds } from './skins.mjs'
import { stamp } from './stamps.mjs'
import { sewingKit, cotton, enamel, brass, stitch } from './stitch.mjs'

const sin = Math.sin,
  cos = Math.cos,
  pi = Math.PI,
  tau = pi * 2
const gold = '#ffb536',
  cream = '#fff2ca',
  pink = '#ff849c',
  leaf = '#70bb4b'
const scarlet = '#ec3c35',
  ink = '#342038',
  pool = '#72dfea',
  teal = '#168576'
const sides = [-1, 1]
const cuts = [
  0, 1, 2, 3, 1, 0, 3, 2, 0, 1, 0, 2, 1, 3, 1, 2, 1, 3, 0, 2, 1, 0, 3, 1, 2, 0, 3, 1, 0, 3, 1, 2, 3,
  0, 2, 1, 0, 3, 1, 0,
]
// Each costume fits one of the original four sleeve and scarf patterns.
export const coatPattern = id => cuts[id]

function crown(R, id, small) {
  const [a, b, c] = bakers[id].colors
  const form = sewingKit(R, small)
  const { puff, lathe, pin, disk, pipe, arc, panel } = form
  let moving = null,
    origin,
    motion
  function hinge(x, y, z, type = 'flutter') {
    origin = [x, y, z]
    motion = type
    moving = sewingKit(R, small, origin)
    return moving
  }
  function brim(r, y, tone, half = 8, extra = 1) {
    lathe(
      0,
      y,
      0,
      [
        [88, -half],
        [r - 6, -half],
        [r, 0],
        [r - 6, half],
        [87, half],
      ],
      tone,
      cotton,
      0,
      extra,
    )
  }
  function band(tone, line = c, r = 147, y = -6) {
    lathe(
      0,
      y,
      0,
      [
        [108, -19],
        [r - 5, -14],
        [r, -11],
        [r + 1, 13],
        [r - 2, 21],
        [128, 23],
      ],
      tone,
      cotton,
      0,
      0.976,
    )
    lathe(
      0,
      y,
      0,
      [
        [r - 1, -11],
        [r + 2, -9],
        [r + 2, -3],
        [r - 1, -1],
      ],
      line,
      stitch,
      0,
      0.976,
    )
  }
  function beret(tone, edge, height = 66, r = 154) {
    puff(0, height * 0.72, 0, r, height, 139, tone, 0, cotton, 0.866, 0.02, 0, small ? 0 : 8)
    band(edge, c, r * 0.912)
  }
  function finial(x, y, z, r, shade = c) {
    disk(x, y, z, r, 11, gold, brass)
    disk(x, y, z + 8, r * 0.686, 8, shade)
    if (!small) pin(x - r * 0.238, y + r * 0.25, z + 15, r * 0.145, cream)
  }
  function star(f, x, y, z, r, tone, material = brass) {
    for (let i = 0; i < 5; i++) {
      const q = (tau * i) / 5
      f.puff(
        x + 0.402 * r * sin(q),
        y + 0.402 * r * cos(q),
        z,
        0.274 * r,
        0.615 * r,
        0.238 * r,
        tone,
        q,
        material,
        0.96,
        -0.587,
      )
    }
    f.disk(x, y, z, r * 0.398, r * 0.346, tone, material)
  }
  function gem(tone = c, radius = 18) {
    finial(0, 7, 145, radius, tone)
  }
  switch (id) {
    case 4: {
      // Heart-shaped strawberry with stitched pips and a five-leaf calyx.
      lathe(
        0,
        0,
        0,
        [
          [98, -27],
          [130, -16],
          [156, 18],
          [161, 51],
          [155, 95],
          [134, 132],
          [112, 156],
          [79, 175],
          [35, 183],
          [0, 183],
        ],
        a,
        cotton,
        0,
        0.94,
        0,
        7,
      )
      for (let j = 0; j < 3; j++) {
        const count = [11, 10, 7][j],
          r = [158, 153, 124][j]
        for (let i = 0; i < count; i++) {
          const q = (tau * (i + 0.48 * j)) / count
          puff(r * sin(q), 32 + 49 * j, r * 0.94 * cos(q), 5, 12, 6, c, sin(q) * 0.235, stitch)
        }
      }
      for (let i = 0; i < 5; i++) {
        const q = (i * tau) / 5
        puff(
          74 * sin(q),
          161,
          68 * cos(q),
          32,
          82,
          33,
          i % 2 ? leaf : b,
          q === 0 ? 0.146 : q,
          cotton,
          0.967,
          0.337,
          1.14 * cos(q),
        )
      }
      pipe(
        [
          [0, 161, 0],
          [0, 204, -5],
          [22, 219, -8],
          [43, 217, -1],
        ],
        12,
        b,
        cotton,
        0.44,
      )
      band(b, c, 139, -9)
      break
    }
    case 5: {
      lathe(
        0,
        0,
        0,
        [
          [108, -22],
          [128, -7],
          [149, 106],
          [108, 114],
        ],
        a,
        cotton,
      )
      brim(162, 100, '#e57445', 14)
      band(b, c, 133)
      puff(0, 109, 0, 133, 18, 133, '#703528')
      const sprig = hinge(0, 112, 0)
      for (const d of sides) {
        sprig.puff(d * 65, 169, 0, 42, 99, 21, d > 0 ? c : b, d * 0.981, cotton, 1, 0.287)
        sprig.pipe(
          [
            [0, 112, 14],
            [d * 49, 163, 19],
            [d * 117, 193, 9],
          ],
          5,
          cream,
          stitch,
          0.687,
        )
      }
      finial(0, 53, 137, 28, c)
      break
    }
    case 6: {
      beret(b, a, 45)
      for (let i = 0; i < 9; i++) {
        const q = (i * tau) / 9
        puff(
          91 * sin(q),
          99 + 62 * cos(q),
          38 - 52 * cos(q),
          51,
          76,
          45,
          i % 2 ? a : '#ffabc4',
          q + 0.087,
          cotton,
          0.929,
          0.311,
          -0.503 * cos(q),
        )
      }
      puff(0, 103, 102, 77, 69, 59, c, 0, cotton, 0.885, 0, 0, 9)
      for (let i = 0; i < 7; i++)
        pin(45 * sin((i * tau) / 7), 103 + 39 * cos((i * tau) / 7), 149, 8, gold, stitch)
      for (const d of sides)
        puff(57 * d, 77, -58, 51, 122, 24, leaf, 1.118 * d, cotton, 0.96, -0.423)
      break
    }
    case 7: {
      puff(0, 51, -19, 171, 98, 159, a, 0, cotton, 0.779)
      brim(184, -5, b, 9, 1.038)
      pipe(
        [
          [111, 35, 15],
          [171, 49, 21],
          [224, 116, 29],
          [233, 145, 34],
        ],
        24,
        a,
        enamel,
        0.336,
      )
      puff(234, 146, 34, 37, 18, 39, c, 0.421, brass)
      arc(-113, 95, 6, 99, 81, 16, b, pi * 0.74, pi * 1.447, enamel)
      lathe(
        0,
        0,
        -13,
        [
          [81, 122],
          [85, 143],
          [62, 156],
          [0, 157],
        ],
        b,
        enamel,
      )
      pin(0, 164, -10, 22, c, brass)
      puff(0, 61, 147, 32, 49, 12, c, 0, enamel, 1, -0.485)
      puff(-11, 61, 157, 6, 15, 4, cream, 0.184, stitch)
      break
    }
    case 8: {
      puff(0, 33, 0, 163, 113, 139, a)
      lathe(
        0,
        0,
        0,
        [
          [163, 22],
          [165, 33],
          [162, 58],
          [160, 63],
        ],
        b,
        cotton,
        0,
        0.86,
      )
      lathe(
        0,
        0,
        0,
        [
          [139, 95],
          [129, 108],
          [107, 120],
          [96, 120],
        ],
        b,
        cotton,
        0,
        0.86,
      )
      band(b, c)
      const feeler = hinge(0, 104, 0)
      for (const d of sides) {
        feeler.pipe(
          [
            [58 * d, 102, 0],
            [84 * d, 158, 5],
            [131 * d, 189, 4],
          ],
          7,
          b,
        )
        feeler.pin(135 * d, 190, 4, 24, b)
        feeler.pin(134 * d, 197, 25, 7, c)
        puff(112 * d, 97, -68, 37, 96, 23, c, d * 0.913, cotton, 0.913, 0.319)
      }
      break
    }
    case 9:
      puff(0, 19, 0, 142, 58, 136, cream, 0, cotton, 0.82, 0.127, 0, 10)
      lathe(
        0,
        28,
        0,
        [
          [0, -9],
          [165, -6],
          [186, 4],
          [195, 18],
          [193, 37],
          [154, 96],
          [128, 119],
          [73, 142],
          [0, 149],
        ],
        a,
        cotton,
        0,
        0.944,
      )
      for (let i = 0; i < 8; i++) {
        const q = (i * tau) / 8
        pin(150 * sin(q), 112 + (i % 2 ? 10 : -7), 141 * cos(q), i % 2 ? 18 : 26, c, cotton)
      }
      puff(0, 172, 0, 52, 15, 51, c)
      band(b, c, 139, -2)
      break
    case 10:
      puff(0, 74, 0, 178, 78, 158, b, 0, cotton, 0.674, 0.19)
      band(a, c, 151, 1)
      puff(0, 4, 126, 150, 12, 93, a, 0, enamel, 0.871, 0, -0.106)
      arc(0, 71, 145, 116, 39, 7, gold, pi * 0.558, pi * 0.884, brass)
      disk(0, 88, 157, 43, 9, a)
      arc(0, 102, 170, 11, 11, 4, gold)
      pipe(
        [
          [0, 93, 170],
          [0, 61, 170],
        ],
        5,
        gold,
        brass,
      )
      arc(0, 82, 169, 28, 25, 5, gold, 1.96, 2.351)
      break
    case 11:
      beret(a, b, 78)
      puff(0, 144, 0, 49, 53, 43, c, 0, cotton, 0.88, 0, 0, 8)
      arc(0, 53, 154, 42, 42, 14, c, 0, tau, enamel)
      for (let t = 0; t < 4; t++)
        arc(0, 53, 154, 42, 42, 15, scarlet, (t * pi) / 2 - 0.224, 0.448, enamel)
      break
    case 12:
      beret(b, a, 37, 148)
      lathe(
        0,
        36,
        0,
        [
          [102, 0],
          [94, 21],
          [62, 119],
          [54, 126],
        ],
        c,
      )
      lathe(
        0,
        36,
        0,
        [
          [94, 28],
          [85, 61],
          [81, 65],
        ],
        a,
      )
      lathe(
        0,
        152,
        0,
        [
          [64, -7],
          [79, 0],
          [77, 11],
          [55, 13],
        ],
        b,
      )
      puff(0, 181, 0, 57, 38, 57, gold, 0, brass, 0.411)
      lathe(
        0,
        207,
        0,
        [
          [68, 0],
          [78, 8],
          [41, 26],
          [0, 38],
        ],
        a,
      )
      pin(0, 248, 0, 10, c, brass)
      finial(0, 121, 73, 15, b)
      break
    case 13:
      puff(-27, 49, 21, 153, 91, 138, a, -0.148, enamel, 0.992, -0.09, 0, 6)
      band(b, cream, 142)
      for (const d of sides) {
        puff(149, 66 + d * 41, -14, 31, 76, 34, d < 0 ? c : a, d * 1.034, cotton, 0.947, 0.37)
        puff(d * 88, 66, -92, 42, 104, 26, c, d * 0.359, cotton, 0.896, 0.321)
      }
      puff(-69, 82, 131, 44, 52, 22, c)
      disk(-73, 88, 153, 17, 8, ink)
      pin(-78, 95, 161, 6, cream)
      pipe(
        [
          [13, 23, 151],
          [31, 55, 151],
          [39, 84, 133],
          [51, 125, 69],
        ],
        13,
        c,
        cotton,
      )
      break
    case 14: {
      beret(b, a, 39, 139)
      const umbrella = hinge(0, 42, 0)
      umbrella.pipe(
        [
          [0, 29, 0],
          [0, 178, 0],
        ],
        10,
        c,
        brass,
      )
      umbrella.lathe(
        0,
        62,
        0,
        [
          [0, 14],
          [177, 2],
          [199, 10],
          [155, 57],
          [91, 89],
          [0, 109],
        ],
        a,
        cotton,
        0,
        1,
        0,
        8,
      )
      for (let i = 0; i < 8; i++) {
        const q = (i * tau) / 8
        umbrella.pipe(
          [
            [0, 176, 0],
            [87 * sin(q), 151, 87 * cos(q)],
            [154 * sin(q), 119, 154 * cos(q)],
            [202 * sin(q), 73, 202 * cos(q)],
          ],
          4,
          c,
        )
        umbrella.pin(202 * sin(q), 73, 202 * cos(q), 10, c)
      }
      umbrella.pin(0, 176, 0, 19, c, brass)
      break
    }
    case 15: {
      band(b, c)
      puff(0, 78, 0, 147, 112, 143, a, 0, cotton, 0.85, 0, 0, 12)
      for (let i = 0; i < 9; i++) {
        const q = (tau * i) / 9
        pipe(
          [
            [-72 * sin(q), -7, 72 * cos(q)],
            [-141 * sin(q), 26, 141 * cos(q)],
            [-154 * sin(q), 83, 154 * cos(q)],
            [-133 * sin(q), 148, 133 * cos(q)],
            [-63 * sin(q), 179, 63 * cos(q)],
          ],
          5,
          c,
          stitch,
        )
      }
      brim(102, 177, c)
      pin(0, 199, 0, 24, b)
      const tassel = hinge(102, 171, 46, 'sway')
      tassel.pipe(
        [
          [102, 177, 49],
          [159, 154, 59],
          [177, 91, 74],
        ],
        5,
        c,
        brass,
      )
      tassel.puff(177, 64, 76, 19, 37, 21, c, 0, stitch, 0.86, -0.468)
      break
    }
    case 16:
      lathe(
        0,
        0,
        0,
        [
          [105, -7],
          [149, 11],
          [166, 96],
          [170, 108],
          [163, 121],
          [135, 126],
          [0, 126],
        ],
        a,
        cotton,
        0,
        0.962,
      )
      band(b, c, 154)
      puff(0, -5, 119, 164, 14, 92, b, 0, enamel, 0.735, 0, 0.084)
      pipe(
        [
          [-129, 27, 84],
          [-91, 19, 137],
          [0, 16, 167],
          [91, 19, 137],
          [129, 27, 84],
        ],
        7,
        c,
        brass,
      )
      for (const d of sides) pin(129 * d, 29, 84, 12, c, brass)
      lathe(
        0,
        0,
        0,
        [
          [166, 101],
          [173, 104],
          [173, 112],
          [166, 114],
        ],
        c,
        stitch,
        0,
        0.963,
      )
      finial(0, 68, 158, 29, b)
      star(form, 0, 69, 178, 18, c)
      break
    case 17:
      beret(b, a, 36, 142)
      puff(0, 77, 0, 144, 99, 118, a, 0, enamel, 0.814)
      for (const d of sides) {
        puff(d * 175, 95, 27, 64, 69, 54, c, d * 1.223, cotton, 0.714, 0.544, 0, 7)
        puff(d * 137, 85, 21, 15, 58, 51, b, -d * 0.284, stitch)
        pipe(
          [
            [153 * d, 89, 61],
            [188 * d, 103, 78],
            [227 * d, 129, 73],
          ],
          6,
          a,
        )
      }
      for (const d of [-1, 0, 1]) puff(53 * d, 77, 112 - Math.abs(d) * 9, 13, 87, 15, c, 0.417)
      break
    case 18:
      brim(187, -2, b, 12)
      lathe(
        0,
        0,
        0,
        [
          [111, 0],
          [129, 36],
          [135, 151],
          [143, 168],
          [131, 178],
          [0, 178],
        ],
        a,
      )
      band(c, cream, 136, 22)
      puff(0, 173, 0, 148, 19, 149, b, 0, enamel, 0.588)
      for (let i = 0; i < 8; i++) {
        const q = (i * tau) / 8,
          h = [46, 32, 55][i % 3]
        puff(
          131 * sin(q),
          170 - h * 0.5,
          131 * cos(q),
          17,
          h * 0.736,
          16,
          b,
          0,
          enamel,
          0.889,
          -0.321,
        )
      }
      for (let i = 0; i < 3; i++)
        puff(i * 52 - 51, 196, -i * 14, 22, 12, 24, c, 0.177, enamel, 0.369)
      break
    case 19: {
      beret(a, b, 64)
      const cane = hinge(-21, 99, 0)
      cane.pipe(
        [
          [-25, 97, 5],
          [-25, 178, 5],
        ],
        24,
        c,
        enamel,
      )
      cane.arc(17, 176, 5, 42, 42, 24, c, -pi * 0.5, pi, enamel)
      for (let i = 0; i < 3; i++)
        cane.puff(-25, 117 + i * 27, 5, 26, 8, 26, scarlet, -0.317, enamel, 0.503)
      for (let i = 0; i < 4; i++)
        cane.arc(17, 176, 5, 42, 42, 25, scarlet, -1.288 + 0.823 * i, 0.365, enamel)
      gem(scarlet, 21)
      break
    }
    case 20:
      band(b, c, 139)
      puff(-44, 66, -7, 120, 105, 126, a, 0, cotton, 0.907, 0, 0, 8)
      puff(79, 66, 2, 91, 92, 111, cream, 0, cotton, 0.886, 0, 0, 9)
      lathe(
        41,
        122,
        6,
        [
          [0, 0],
          [74, 0],
          [78, 14],
          [0, 139],
        ],
        c,
        cotton,
        0.403,
        1,
        0,
        8,
      )
      for (let i = 0; i < 3; i++)
        lathe(
          41,
          122,
          6,
          [
            [71 - i * 14, 24 + i * 24],
            [71 - i * 14, 29 + i * 24],
            [65 - i * 14, 34 + i * 24],
          ],
          '#b7692d',
          stitch,
          0.403,
        )
      for (let i = 0; i < 5; i++)
        puff(i * 36 - 101, 93 + 27 * sin(i * 1.21), 114, 5, 14, 7, i % 2 ? c : b, 0.791 * i, stitch)
      pin(-92, 167, 48, 30, scarlet)
      pipe(
        [
          [-92, 172, 54],
          [-96, 214, 44],
          [-115, 219, 38],
        ],
        5,
        leaf,
      )
      break
    case 21: {
      beret(b, a, 44, 143)
      puff(0, 86, 0, 122, 55, 98, a, 0, enamel, 0.319)
      puff(-64, 158, -15, 54, 49, 61, b, 0, cotton, 0.276)
      puff(-64, 158, 44, 37, 29, 7, pool, 0, enamel, 0.369)
      puff(-64, 208, -15, 66, 11, 71, ink, 0, enamel, 0.453)
      lathe(
        64,
        118,
        0,
        [
          [29, 0],
          [32, 50],
          [49, 67],
          [46, 77],
          [0, 77],
        ],
        ink,
        enamel,
      )
      finial(31, 83, 98, 28, c)
      for (const d of sides) finial(d * 74, 45, 103, 27, b)
      const steam = hinge(66, 193, 0, 'steam')
      for (const [x, y, r] of [
        [61, 206, 23],
        [94, 226, 28],
        [128, 245, 21],
      ])
        steam.pin(x, y, 0, r, cream, cotton)
      break
    }
    case 22:
      beret(b, a, 48)
      for (let i = -4; i <= 4; i++) {
        const q = i * 0.259
        puff(
          97 * sin(q),
          25 + 82 * cos(q),
          -12 + 37 * cos(q),
          31,
          105,
          35,
          i % 2 ? a : '#ffb797',
          q,
          cotton,
          0.915,
          0.45,
        )
      }
      pin(0, 66, 110, 59, c)
      pin(-18, 83, 161, 10, '#ffffff')
      arc(0, 70, 119, 66, 66, 8, gold, pi * 0.422, pi * 1.156)
      break
    case 23:
      puff(0, 36, 0, 164, 97, 157, a)
      band(b, c)
      puff(-12, 140, 0, 68, 85, 32, b, -0.571, cotton, 0.861, -0.633)
      for (const d of sides) {
        puff(d * 142, 64, 0, 39, 92, 27, a, d * 1.273, cotton, 0.921, -0.441)
        disk(d * 83, 64, 131, 19, 12, ink)
        pin(d * 83 - 4, 69, 141, 6, cream)
      }
      pipe(
        [
          [-67, 34, 136],
          [-31, 18, 151],
          [0, 17, 157],
          [31, 18, 151],
          [67, 34, 136],
        ],
        7,
        c,
      )
      break
    case 24:
      beret(b, a, 47)
      for (let i = 0; i < 5; i++) {
        const q = (i * tau) / 5
        puff(87 * sin(q), 94 + 69 * cos(q), 79, 58, 107, 48, a, q, cotton, 0.915, -0.528)
        for (let j = 0; j < 3; j++) {
          const r = 73 + 42 * j
          pin(r * sin(q), 94 + r * cos(q), 125 - j * 8, 12 - 2 * j, c)
        }
      }
      finial(0, 93, 135, 31, gold)
      break
    case 25:
      puff(0, 55, 0, 166, 130, 148, a, 0, brass, 0.948)
      band(b, c, 154)
      disk(0, 71, 147, 78, 25, b)
      arc(0, 71, 163, 72, 72, 12, gold)
      disk(0, 71, 163, 58, 12, c)
      arc(0, 71, 175, 38, 38, 6, cream, -1.233, 1.58, enamel)
      for (let i = 0; i < 8; i++)
        pin(72 * sin((i * tau) / 8), 71 + 72 * cos((i * tau) / 8), 174, 7, ink)
      for (const d of sides) puff(158 * d, 57, 0, 24, 52, 57, b, 0, brass, 0.453)
      pin(-61, 186, 0, 24, c)
      pin(-89, 217, 0, 14, c)
      break
    case 26: {
      puff(0, 86, -6, 176, 127, 162, a, 0, enamel, 0.869, -0.094, 0, 9)
      lathe(
        0,
        0,
        0,
        [
          [96, -10],
          [171, -6],
          [186, 14],
          [185, 32],
          [163, 58],
          [139, 47],
        ],
        c,
        cotton,
        0,
        0.978,
        0,
        9,
      )
      for (let i = 0; i < 7; i++) {
        const q = (tau * i) / 7
        pin(143 * sin(q), 151, 136 * cos(q), 18, c)
      }
      const tentacles = hinge(0, 19, 0, 'sway')
      for (let i = 0; i < 10; i++) {
        const q = ((i + 0.5) * tau) / 10,
          x = 168 * sin(q),
          z = 161 * cos(q)
        tentacles.pipe(
          [
            [x, 19, z],
            [x + 8, 3, z * 1.076],
            [x - 6, -23, z * 1.097],
            [x + 4, -41 - 7 * (i % 2), z * 1.144],
          ],
          10,
          i % 2 ? c : b,
          cotton,
          0.494,
        )
        tentacles.pin(x + 4, -41 - 7 * (i % 2), z * 1.144, 9, i % 2 ? cream : c)
      }
      pin(-47, 211, 0, 27, c)
      pin(-11, 231, 15, 14, cream)
      break
    }
    case 27:
      beret(b, a, 42)
      for (const d of sides) {
        const paths = [
          [
            [41, 31, 45],
            [57, 112, 25],
            [103, 158, 0],
            [104, 211, 0],
          ],
          [
            [67, 118, 25],
            [52, 173, 35],
            [35, 192, 42],
          ],
          [
            [96, 149, 0],
            [153, 141, -4],
            [174, 169, 4],
          ],
          [
            [39, 46, 87],
            [103, 66, 94],
            [142, 103, 88],
          ],
        ]
        for (let i = 0; i < paths.length; i++) {
          const path = paths[i].map(([x, y, z]) => [x * d, y, z])
          pipe(path, i ? 13 : 21, i === 2 ? pink : a, cotton, 0.286)
          pin(...path.at(-1), i ? 16 : 21, c)
        }
      }
      finial(0, 51, 122, 34, c)
      break
    case 28: {
      beret(b, a, 53)
      pipe(
        [
          [0, 44, 114],
          [0, 146, 101],
        ],
        10,
        c,
        brass,
      )
      const wind = hinge(0, 125, 124, 'spin')
      for (let j = 0; j < 4; j++) {
        const f = (j * pi) / 2
        const at = (x, y, z) => [x * cos(f) + y * sin(f), 125 + y * cos(f) - x * sin(f), 124 + z]
        wind.panel(j % 2 ? a : c, cotton, at(0, 0, 6), at(-72, 96, 0), at(0, 96, 12))
        wind.panel(j % 2 ? pink : cream, cotton, at(0, 0, 6), at(0, 96, 12), at(33, 47, 19))
        wind.pipe([at(0, 0, 7), at(0, 96, 13)], 3, cream)
      }
      wind.pin(0, 125, 143, 17, c, brass)
      break
    }
    case 29:
      beret(b, a, 43)
      for (let i = -5; i <= 5; i++) {
        const q = i * 0.239
        const at = (angle, r, z) => [r * sin(angle), 27 + r * cos(angle), z]
        panel(
          i % 2 ? a : c,
          cotton,
          at(q, 4, 110),
          at(q + 0.121, 189, 72),
          at(q, 199, 97),
          at(q - 0.121, 189, 72),
        )
        pipe([at(q, 0, 110), at(q, 196, 98)], 3, cream, stitch, 0.179)
        pin(...at(q, 182, 96), 7, i % 2 ? gold : scarlet)
      }
      finial(0, 42, 112, 29, c)
      break
    case 30:
      beret(a, b, 47)
      for (const d of sides) {
        panel(c, cotton, [0, 68, 95], [183 * d, 212, 0], [106 * d, 74, -62])
        panel('#dbb4a1', cotton, [0, 68, 95], [186 * d, 212, 0], [86 * d, 66, 103])
        panel(cream, cotton, [0, 68, 95], [65 * d, 54, 112], [0, 129, 114])
      }
      panel(c, cotton, [0, 75, 82], [-97, 193, 118], [-58, 169, 112], [42, 72, 93])
      panel(gold, brass, [-97, 193, 118], [-151, 158, 121], [-58, 169, 112])
      break
    case 31: {
      beret(c, b, 49)
      const kite = hinge(0, 54, 65)
      const center = [0, 138, 103],
        points = [
          [0, 244, 64],
          [112, 138, 71],
          [0, 45, 95],
          [-112, 138, 71],
        ]
      for (let i = 0; i < 4; i++) {
        kite.panel([a, b, a, b][i], cotton, center, points[i], points[(i + 1) % 4])
        kite.pipe([points[i], center], 4, cream)
      }
      kite.pipe(
        [
          [0, 43, 99],
          [73, 27, 118],
          [117, 41, 108],
          [168, 1, 86],
        ],
        5,
        a,
      )
      for (const x of [68, 133])
        for (const d of sides)
          kite.puff(x, 32 + d * 16, 116, 14, 22, 9, b, 0.319, cotton, 0.97, 0.25 * d)
      break
    }
    case 32:
      lathe(
        0,
        0,
        0,
        [
          [105, -7],
          [149, 11],
          [149, 128],
          [115, 132],
          [0, 132],
        ],
        a,
        cotton,
      )
      brim(162, 8, b, 12)
      brim(162, 132, c, 14)
      puff(0, 131, 0, 140, 11, 140, cream)
      for (let i = 0; i < 12; i++) {
        const q = (tau * i) / 12
        pipe(
          [0, 1, 2].map(j => [
            151 * sin(q + 0.262 * j),
            j === 1 ? 127 : 8,
            151 * cos(q + 0.262 * j),
          ]),
          5,
          c,
          stitch,
        )
      }
      for (const d of sides) {
        pipe(
          [
            [-89 * d, 138, -42],
            [105 * d, 216, 9],
          ],
          8,
          c,
          stitch,
        )
        pin(105 * d, 216, 9, 23, b)
      }
      break
    case 33:
      puff(0, 60, 0, 162, 100, 147, a, 0, cotton, 0.843, 0, 0, 8)
      band(b, c)
      for (const d of sides) {
        pipe(
          [
            [79 * d, 107, -28],
            [111 * d, 168, -48],
            [136 * d, 188, -52],
            [163 * d, 233, -58],
          ],
          19,
          c,
          brass,
          0.829,
        )
        puff(117 * d, 141, -56, 31, 86, 33, b, d * 0.967, cotton, 0.879, -0.409)
        disk(73 * d, 78, 129, 37, 32, cream)
        disk(72 * d, 76, 157, 18, 8, ink)
        pin(72 * d - 6, 84, 163, 6, cream)
        puff(77 * d, 116, 139, 14, 49, 12, c, 1.177 * d, brass)
        arc(127 * d, 16, 146, 59, 39, 6, c, -0.07 * d, pi * 1.12, stitch)
      }
      puff(0, 37, 147, 61, 24, 46, b)
      for (const d of sides) pin(37 * d, 46, 181, 9, ink)
      finial(0, 123, 111, 21, c)
      break
    case 34:
      beret(a, b, 59)
      pipe(
        [
          [-68, 93, 0],
          [49, 161, 22],
        ],
        22,
        c,
        brass,
      )
      pipe(
        [
          [7, 133, 18],
          [105, 192, 42],
        ],
        36,
        c,
        brass,
      )
      pipe(
        [
          [87, 179, 40],
          [111, 195, 46],
        ],
        44,
        b,
        brass,
      )
      puff(115, 197, 49, 39, 9, 39, pool, 0.913, enamel, 0.984, 0, 0.307)
      puff(-78, 85, -2, 32, 19, 32, b, 0.913, enamel)
      pipe(
        [
          [-12, 75, 14],
          [1, 139, 14],
        ],
        12,
        c,
        brass,
      )
      star(form, -47, 43, 132, 27, c)
      break
    case 35: {
      band(b, c, 136)
      puff(0, 74, 0, 132, 114, 128, a, 0, enamel)
      for (let i = 0; i < 3; i++) {
        const y = 40 + 34 * i,
          r = 134 - 7 * (i === 0 ? 1 : i === 2 ? 1 : 0)
        lathe(
          0,
          y,
          0,
          [
            [r - 8, -10],
            [r, -8],
            [r, 8],
            [r - 8, 10],
          ],
          i === 1 ? b : pool,
          enamel,
          0,
          0.963,
        )
      }
      const planet = hinge(0, 76, 0, 'orbit')
      planet.arc(0, 76, 0, 189, 36, 12, c, 0, tau, brass, 0.274, 182)
      planet.pin(-181, 127, 0, 28, cream)
      break
    }
    case 36: {
      beret(b, a, 43)
      puff(0, 136, 54, 58, 116, 58, c, 0.347, enamel, 0.951, -0.279)
      puff(31, 222, 57, 38, 51, 37, a, 0.347, enamel, 0.931, -0.546)
      for (const d of sides) puff(-19 + 61 * d, 84 - 16 * d, 54, 23, 48, 18, a, 0.347 - 0.613 * d)
      finial(0, 136, 110, 28, pool)
      for (let j = 0; j < 3; j++)
        puff(
          -45 - j * 29,
          50 + j * 9,
          85,
          24,
          48,
          21,
          gold,
          0.387 + j * 0.263,
          enamel,
          0.964,
          0.669,
        )
      break
    }
    case 37: {
      beret(b, a, 52)
      for (let i = 0; i < 3; i++)
        pipe(
          [
            [-27, 125, 83],
            [71, 74 + 24 * i, 71],
            [145, 67 + 21 * i, 28],
            [217, 84 + 31 * i, 0],
          ],
          13,
          i === 1 ? pink : gold,
          stitch,
          0.56,
        )
      const flare = hinge(-39, 127, 83)
      star(flare, -39, 127, 83, 121, c)
      flare.disk(-39, 127, 111, 28, 19, a)
      break
    }
    case 38: {
      beret(a, b, 48)
      disk(0, 136, 46, 97, 32, b)
      disk(17, 148, 63, 82, 24, a)
      arc(0, 136, 68, 95, 95, 10, c, 0, tau, brass)
      const flare = hinge(0, 136, 68, 'halo')
      star(flare, -71, 199, 78, 42, cream)
      star(flare, 72, 82, 78, 27, c)
      break
    }
    case 39: {
      band(b, c, 149)
      lathe(
        0,
        0,
        0,
        [
          [128, -6],
          [131, 32],
          [160, 77],
          [152, 89],
          [0, 74],
        ],
        a,
        brass,
      )
      for (const d of sides) {
        for (let i = 0; i < 3; i++) {
          const q = d * (0.419 + i * 0.276)
          puff(127 * sin(q), 58 + 96 * cos(q), -17, 24, 76, 21, i % 2 ? c : a, q, brass, 1, -0.511)
        }
      }
      const sun = hinge(0, 118, 92, 'halo')
      for (let i = 0; i < 12; i++) {
        const q = (i * tau) / 12
        sun.puff(
          84 * sin(q),
          118 + 84 * cos(q),
          92,
          14,
          36,
          12,
          i % 2 ? cream : a,
          q,
          brass,
          0.911,
          -0.394,
        )
      }
      disk(0, 118, 100, 68, 24, gold, brass)
      finial(0, 118, 123, 43, c)
      gem(c, 21)
      break
    }
  }
  return { hat: form.finish(), detail: moving?.finish(), origin, motion }
}

// The cloth rosette on the back of the apron is legible from the chase view.
// It belongs to the baker and stays the same when the cheese changes.
function rosette(R, id, small) {
  const f = sewingKit(R, small)
  const [a, b, c] = bakers[id].colors
  const wax = rounds[id].colors[1]
  luggage(f, id)
  if (!small) pocket(f, id)
  f.puff(0, 17, -201, 121, 99, 42, b, 0, cotton, id % 3 === 0 ? 0.572 : 0.899)
  f.arc(0, 17, -233, 99, 82, 7, c, 0, tau, stitch)
  f.puff(0, 17, -239, 99, 82, 13, wax, 0, cotton, 0.819)
  if (!small) {
    stamp(id, f.patch, (x, y, h, tone, shade) =>
      f.point(-68 * x, 17 + 64 * y, -254 + 5 * x * x + 6 * y * y - 6 * h, tone, shade, stitch),
    )
  } else {
    f.disk(0, 17, -253, 46, 14, a)
    f.pin(0, 17, -261, 22, c)
  }
  for (const d of sides) {
    f.pipe(
      [
        [d * 69, 72, -221],
        [d * 94, 105, -183],
        [d * 111, 141, -142],
        [d * 117, 149, -102],
        [d * 117, 132, -65],
      ],
      12,
      a,
    )
    f.pin(81 * d, 55, -235, 9, c, brass)
  }
  return f.finish()
}

export function tailored(R, id, small) {
  return { ...crown(R, id, small), badge: rosette(R, id, small) }
}
// Secondary silhouettes belong to the clothing, where they remain visible
// when the player is steering away from the camera. All pieces join the
// same geometry as the seal to keep it a single draw.
function luggage(f, id) {
  const [a, b, c] = bakers[id].colors
  const { puff, pin, pipe, panel, arc } = f
  const leather = '#8d4e35'
  const ribbon = (d, length, tone) => {
    panel(
      tone,
      cotton,
      [d * 22, -18, -229],
      [d * 67, -18, -221],
      [d * (86 + length * 0.23), -54 - length, -208],
      [d * 61, -42 - length, -219],
    )
    panel(
      tone,
      cotton,
      [d * 22, -18, -229],
      [d * 61, -42 - length, -219],
      [d * 37, -64 - length, -215],
    )
  }
  const twinPods = (d, shell, cap, length = 78) => {
    puff(112 * d, 23, -181, 35, length, 39, shell, 0, enamel, 0.521)
    puff(112 * d, 23 + length * 0.916, -182, 34, 14, 39, cap, 0, brass, 0.58)
    puff(112 * d, 23 - length * 0.81, -181, 36, 11, 41, cap, 0, stitch, 0.55)
  }
  const wing = (d, tone) => {
    panel(
      tone,
      cotton,
      [d * 57, 52, -204],
      [d * 206, 128, -143],
      [d * 129, 24, -189, 0.81],
      [d * 81, 9, -214],
    )
    panel(tone, cotton, [d * 57, 52, -204], [d * 206, 128, -143], [d * 113, 69, -201, 0.68])
    pipe(
      [
        [d * 68, 52, -207],
        [d * 198, 124, -144],
      ],
      4,
      c,
      stitch,
      0.67,
    )
  }
  // The press seal is attached in the center. The outline differs between
  // a seed basket, a life ring, a field case and a celestial instrument.
  switch (id) {
    case 4:
      puff(0, 8, -196, 135, 86, 42, '#ce7035', 0, cotton, 0.58, -0.16)
      for (const d of sides) {
        puff(d * 84, 92, -186, 33, 66, 21, leaf, d * 0.992, cotton, 1, 0.34)
        pin(d * 117, 54, -194, 22, a)
      }
      break
    case 5:
      for (const d of sides) {
        puff(d * 88, 90, -185, 37, 77, 19, d < 0 ? b : c, d * 0.792, cotton, 0.964, 0.331)
        pipe(
          [
            [d * 47, 49, -215],
            [d * 102, 103, -205],
            [d * 124, 128, -187],
          ],
          4,
          cream,
          stitch,
          0.624,
        )
      }
      break
    case 6:
      for (let j = 0; j < 8; j++) {
        const q = (tau * j) / 8
        puff(
          101 * sin(q),
          22 + 79 * cos(q),
          -187,
          34,
          71,
          26,
          j % 2 ? a : '#ffabc4',
          q,
          cotton,
          0.893,
          0.311,
        )
      }
      break
    case 7:
      for (const d of sides) {
        twinPods(d, teal, c, 59)
        puff(126 * d, 107, -182, 18, 31, 11, pool, d * 0.271, enamel, 0.926, -0.531)
      }
      break
    case 8:
      for (const d of sides) {
        puff(d * 113, 91, -165, 37, 93, 26, c, d * 0.972, cotton, 0.89, 0.268)
        puff(d * 107, 23, -177, 33, 67, 24, '#fee2a5', d * 1.78, cotton, 0.954, 0.364)
        pipe(
          [
            [d * 71, 60, -196],
            [d * 123, 97, -192],
            [d * 171, 126, -166],
          ],
          4,
          gold,
          stitch,
          0.663,
        )
      }
      break
    case 9:
      for (const d of sides) {
        puff(104 * d, 48, -168, 21, 58, 27, c, d * 0.314)
        puff(116 * d, 87, -173, 47, 37, 41, a, d * 0.314, cotton, 0.925, -0.41)
        pin(124 * d, 98, -209, 9, c)
      }
      break
    case 10:
      for (const d of sides) {
        ribbon(d, 35, a)
        panel(
          b,
          cotton,
          [d * 34, 70, -201],
          [d * 152, 119, -158],
          [d * 139, 7, -191],
          [d * 84, -17, -215],
        )
        pipe(
          [
            [d * 143, 111, -174],
            [d * 135, 5, -199],
            [d * 83, -17, -218],
          ],
          5,
          a,
        )
      }
      break
    case 11:
      arc(0, 20, -202, 121, 91, 23, a, 0, tau, enamel)
      for (let i = 0; i < 4; i++)
        arc(0, 20, -202, 121, 91, 24, c, (i * pi) / 2 - 0.23, 0.46, cotton)
      break
    case 12:
      for (const d of sides) {
        ribbon(d, 31, b)
        pipe(
          [
            [d * 74, 33, -197],
            [d * 129, 112, -164],
          ],
          7,
          c,
          brass,
        )
        panel(a, cotton, [d * 128, 112, -169], [d * 184, 72, -155], [d * 105, 66, -189])
      }
      break
    case 13:
      for (const d of sides) {
        puff(98 * d, 51, -175, 31, 83, 27, a, d * 1.14, cotton, 0.97, 0.339)
        puff(106 * d, -13, -179, 26, 64, 28, c, d * 1.932, cotton, 0.943, 0.446)
      }
      break
    case 14:
      for (const d of sides) {
        panel(
          a,
          cotton,
          [d * 29, 88, -197],
          [d * 97, 123, -145],
          [d * 176, -36, -153],
          [d * 36, -98, -191],
        )
        panel(b, stitch, [d * 29, 88, -197], [d * 91, -11, -206], [d * 36, -98, -191])
        pipe(
          [
            [d * 168, -34, -159],
            [d * 91, -66, -191],
            [d * 37, -94, -194],
          ],
          6,
          c,
        )
      }
      break
    case 15:
      for (const d of sides) {
        pipe(
          [
            [d * 74, 68, -200],
            [d * 125, 47, -199],
            [d * 122, -8, -205],
          ],
          5,
          c,
          brass,
        )
        puff(122 * d, -9, -201, 25, 32, 28, a, 0, stitch, 0.851)
        puff(122 * d, -50, -201, 14, 25, 12, c, 0, cotton, 0.734, -0.358)
      }
      break
    case 16:
      puff(0, 22, -192, 144, 88, 45, leather, 0, cotton, 0.339)
      for (const d of sides) {
        puff(112 * d, 27, -192, 15, 91, 48, b, 0, cotton, 0.45)
        pin(110 * d, 17, -237, 10, c, brass)
      }
      break
    case 17:
      for (const d of sides) {
        puff(125 * d, 21, -181, 52, 48, 33, c, d * 1.402, cotton, 0.66, 0.521)
        puff(98 * d, 18, -196, 12, 43, 32, a, d * 0.073, cotton, 0.623)
      }
      break
    case 18:
      puff(0, 34, -191, 129, 76, 45, b, 0, cotton, 0.428)
      for (let j = -1; j < 2; j++) {
        puff(j * 63, 91, -182, 31, 38, 19, a, j * 0.117, enamel, 0.437)
        puff(j * 63, 101, -199, 23, 15, 7, c, j * 0.117, stitch, 0.431)
      }
      break
    case 19:
      for (const d of sides) {
        pipe(
          [
            [d * 67, 41, -203],
            [d * 116, 117, -181],
          ],
          11,
          c,
          enamel,
        )
        arc(137 * d, 103, -181, 24, 24, 11, c, d * -1.021, pi * 1.142, enamel)
        for (let i = 0; i < 3; i++)
          puff(d * (86 + i * 12), 71 + 18 * i, -189, 12, 6, 13, scarlet, -d * 0.458, enamel)
      }
      break
    case 20:
      for (const d of sides) {
        puff(109 * d, 55, -182, 36, 69, 32, c, d * 0.437, cotton, 0.974, 0.67)
        pin(134 * d, 99, -173, 32, d > 0 ? a : cream, cotton)
        pin(134 * d, 127, -175, 12, scarlet, enamel)
      }
      break
    case 21:
      for (const d of sides) {
        twinPods(d, a, ink)
        puff(112 * d, 113, -181, 42, 16, 42, gold, 0, brass, 0.45)
      }
      break
    case 22:
      for (let i = -3; i <= 3; i++) {
        const q = i * 0.41
        puff(
          87 * sin(q),
          -27 + 94 * cos(q),
          -189,
          29,
          79,
          31,
          i % 2 ? a : c,
          q,
          cotton,
          0.97,
          0.451,
        )
      }
      break
    case 23:
      for (const d of sides) {
        puff(118 * d, 43, -174, 41, 79, 23, a, d * 0.992, cotton, 1, -0.566)
        pipe(
          [
            [d * 87, 22, -196],
            [d * 158, 61, -187],
          ],
          5,
          pool,
          stitch,
          0.646,
        )
      }
      break
    case 24:
      for (let j = 0; j < 5; j++) {
        const q = (tau * j) / 5
        puff(94 * sin(q), 23 + 66 * cos(q), -182, 35, 88, 27, a, q, cotton, 0.94, -0.388)
        pin(133 * sin(q), 23 + 96 * cos(q), -201, 9, c)
      }
      break
    case 25:
      for (const d of sides) {
        twinPods(d, a, gold, 88)
        arc(d * 102, 99, -168, 22, 25, 6, c, -0.782, 3.8, brass)
      }
      break
    case 26:
      for (const d of sides) {
        for (let i = 0; i < 2; i++) {
          const x = d * (88 + i * 38)
          pipe(
            [
              [x, 32, -192],
              [x + d * 19, -16, -186],
              [x + d * 5, -52, -191],
              [x + d * 24, -73 + i * 12, -162],
            ],
            11,
            i ? c : a,
            cotton,
            0.551,
          )
        }
        pin(d * 98, 63, -206, 23, c)
      }
      break
    case 27:
      for (const d of sides) {
        pipe(
          [
            [d * 63, 29, -172],
            [d * 123, 74, -172],
            [d * 126, 131, -155],
          ],
          15,
          a,
          cotton,
          0.374,
        )
        pipe(
          [
            [d * 123, 75, -172],
            [d * 158, 103, -154],
          ],
          11,
          a,
        )
        pin(158 * d, 103, -154, 12, c)
        pin(126 * d, 131, -155, 15, c)
      }
      break
    case 28:
      for (let j = 0; j < 4; j++) {
        const q = j * pi * 0.5 + 0.43
        const tip = (x, y, z) => [x * cos(q) + y * sin(q), 20 + y * cos(q) - x * sin(q), z]
        panel(
          j % 2 ? a : c,
          cotton,
          tip(-36, 33, -196),
          tip(-66, 121, -168),
          tip(28, 114, -174),
          tip(56, 46, -194),
        )
        panel(j % 2 ? c : a, cotton, tip(8, 52, -199), tip(-66, 121, -168), tip(28, 114, -174))
      }
      break
    case 29:
      for (let i = -4; i <= 4; i++) {
        const q = 0.293 * i
        const p = (angle, r, z) => [r * sin(angle), -16 + r * cos(angle), z]
        panel(
          i % 2 ? a : c,
          cotton,
          p(q, 8, -207),
          p(q - 0.16, 159, -161),
          p(q, 167, -161),
          p(q + 0.16, 159, -161),
        )
      }
      break
    case 30:
      for (const d of sides) wing(d, c)
      break
    case 31:
      panel(c, cotton, [-153, 52, -177], [0, 132, -153], [152, 51, -177], [0, -108, -185])
      for (const d of sides) {
        ribbon(d, 37, b)
        pipe(
          [
            [0, 117, -165],
            [d * 146, 47, -187],
            [0, -98, -197],
          ],
          6,
          a,
        )
      }
      break
    case 32:
      for (const d of sides) {
        pipe(
          [
            [d * 118, -38, -165],
            [-d * 141, 113, -177],
          ],
          9,
          c,
          stitch,
        )
        pin(-141 * d, 114, -179, 16, cream)
        ribbon(d, 31, a)
      }
      break
    case 33:
      for (const d of sides) {
        wing(d, b)
        puff(68 * d, 93, -181, 21, 69, 14, c, d * 0.622, brass, 1, -0.77)
      }
      break
    case 34:
      pipe(
        [
          [-119, 70, -205],
          [102, 103, -176],
        ],
        21,
        c,
        brass,
      )
      puff(112, 104, -172, 26, 18, 27, a, 1.411, enamel, 0.54)
      puff(-107, 72, -196, 29, 18, 29, b, 1.411, enamel, 0.54)
      break
    case 35:
      arc(0, 21, -207, 156, 59, 11, c, 0, tau, brass, 0.387, 34)
      pin(131, -51, -229, 20, cream)
      break
    case 36:
      for (const d of sides) {
        twinPods(d, c, a, 87)
        puff(112 * d, 98, -178, 31, 51, 29, a, 0, enamel, 0.894, -0.547)
        puff(112 * d, -69, -178, 18, 36, 21, gold, 0, brass, 0.951, 0.667)
      }
      break
    case 37:
      for (const d of sides) {
        puff(d * 101, 43, -172, 22, 89, 21, d > 0 ? c : b, d * 0.816, stitch, 0.984, -0.3)
        ribbon(d, 39, d > 0 ? b : a)
      }
      break
    case 38:
      for (const d of sides) {
        panel(
          b,
          cotton,
          [d * 45, 109, -181],
          [d * 119, 88, -144],
          [d * 157, -76, -166],
          [d * 53, -42, -197],
        )
        pipe(
          [
            [d * 67, 49, -203],
            [d * 103, 76, -198],
            [d * 135, 39, -184],
            [d * 138, -26, -185],
          ],
          5,
          c,
          brass,
        )
        pin(138 * d, -29, -185, 11, gold, brass)
      }
      break
    case 39:
      for (const d of sides)
        for (let i = 0; i < 4; i++) {
          const q = 0.561 + i * 0.494
          puff(
            d * 108 * sin(q),
            24 + 74 * cos(q),
            -179,
            19,
            66,
            18,
            i % 2 ? c : a,
            d * q,
            brass,
            0.956,
            -0.41,
          )
        }
      break
  }
}
// The overall, apron and knotted scarf use different chest radii.
function pocket(f, id) {
  const pattern = coatPattern(id)
  const [a, b, c] = bakers[id].colors
  const y = pattern === 0 ? -12 : pattern === 1 ? 2 : pattern === 2 ? -8 : 20
  const z = [191, 192, 198, 181][pattern]
  if (pattern === 3) {
    // A silk belt follows the belly rather than intersecting the raised arm.
    f.patch(f.small ? 14 : 28, 3, (u, v) => {
      const q = (u - 0.5) * 3.217
      const r = 195 + 9 * Math.sin(v * pi)
      f.point(
        230 * sin(q),
        -13 + v * 58 + 4 * cos(q * 3.1),
        r * cos(q) - 18,
        a,
        0.831 + 0.163 * v,
        stitch,
      )
    })
  }
  f.puff(0, y, z - 8, 34, 32, 14, b, 0, cotton)
  f.arc(0, y, z + 1, 31, 29, 4, c, 0, tau, brass)
  const family = Math.floor((id - 4) / 6)
  if (family === 0) {
    for (const d of sides) f.puff(9 * d, y + 1, z + 9, 7, 17, 5, c, d * 0.662, stitch, 1, 0.25)
  } else if (family === 1) {
    f.pipe(
      [
        [0, y - 18, z + 8],
        [0, y + 19, z + 9],
      ],
      4,
      c,
      brass,
    )
    f.arc(0, y + 3, z + 9, 17, 18, 4, c, 2, 2.284, brass)
  } else if (family === 2) {
    f.disk(0, y, z + 10, 17, 6, c, brass)
    f.disk(0, y, z + 16, 8, 4, a)
  } else if (family === 3) {
    f.pin(0, y, z + 8, 15, cream)
  } else if (family === 4) {
    f.panel(c, stitch, [-16, y, z + 8], [0, y - 21, z + 10], [16, y, z + 8], [0, y + 19, z + 10])
  } else {
    for (let i = 0; i < 2; i++) f.puff(0, y, z + 12, 6, 20, 5, c, (i * pi) / 2, brass, 0.987)
  }
}
