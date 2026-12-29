// Silhouettes stand beyond the physical playfield. Each shares the two
// drawing batches used for Air Post so no extra shadow pass is needed.
const cream = '#fff4c9',
  ink = '#192f46',
  leaf = '#219663',
  peel = '#f87c24',
  red = '#ee5033'
const aqua = '#9eeaf1',
  berry = '#c94f98',
  gold = '#ffd76e',
  brass = '#a86b32',
  tau = 2 * Math.PI
function lift(g, k) {
  const color = k % 2 ? peel : red
  g.add('ball', color, 0, 0, 0, 3.8, 4.4, 3.8)
  g.add('taper', color, 0, -1.62, 0, 1.3, 1.92, 1.3)
  g.add('brim', cream, 0, -1.36, 0, 2.88, 2.88, 1.03, 0, Math.PI / 2)
  g.add('bud', leaf, 0.49, 2.14, 0, 1.49, 0.32, 0.76, 0, 0, 0.43)
  g.add('bar', brass, 0, 2.24, 0, 0.12, 0.63, 0.12)
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8
    g.add('bud', j % 2 ? gold : color, Math.cos(a) * 1.13, 0, Math.sin(a) * 1.13, 1.82, 4.1, 1.82)
    g.line(
      ink,
      Math.cos(a) * 0.67,
      -1.87,
      Math.sin(a) * 0.67,
      Math.cos(a) * 0.58,
      -3.39,
      Math.sin(a) * 0.58,
      0.035,
      'bar',
    )
  }
  g.add('taper', brass, 0, -3.56, 0, 1.06, 0.78, 1.06, 0, Math.PI)
  g.add('rod', cream, 0, -3.21, 0, 1.26, 0.105, 1.26)
  g.add('bud', gold, 0, -2.61, 0, 0.38, 0.72, 0.38, 0, 0, 0, true)
}
function barge(g, k) {
  g.add('taper', ink, 0, -0.54, 0, 6.14, 1.57, 2.11, 0, Math.PI)
  g.add('pipe', gold, 0, 0.23, 0, 6.27, 0.13, 2.22)
  g.add('box', red, -1.59, 0.68, 0, 1.22, 0.84, 1.63)
  g.add('gable', ink, -1.59, 1.39, 0, 1.71, 0.78, 2)
  for (let j = -1; j < 2; j++)
    g.add('block', gold, -1.59 + j * 0.31, 0.81, 0.82, 0.16, 0.34, 0.06, 0, 0, 0, true)
  g.add('rod', ink, -0.31, 2.42, 0, 0.137, 4.85, 0.137)
  for (let j = 0; j < 5; j++) {
    const w = 2.31 - 0.16 * j
    g.add(
      'flag',
      k % 2 ? cream : peel,
      w / 2 - 0.23,
      1.04 + j * 0.69,
      0,
      w,
      0.735,
      0.78,
      0,
      -0.095,
      0,
      true,
    )
    g.add(
      'bar',
      brass,
      w / 2 - 0.23,
      1.39 + j * 0.69,
      0.08,
      0.063,
      w + 0.19,
      0.063,
      0,
      0,
      Math.PI / 2,
    )
  }
  g.add('flag', red, 0.13, 4.66, 0, 0.9, 0.42, 1)
  g.add('bud', gold, 2.64, 0.64, 0, 0.49, 0.61, 0.49, 0, 0, 0, true)
}
function spires(g, k) {
  for (let j = -2; j < 3; j++) {
    const h = 7 + ((k + j) % 4) - 1.6 * Math.abs(j)
    g.push(j * 1.63, -1.2 + (j % 2), Math.cos(j) * 2.1, j, 0, -j * 0.13)
    g.add('bar', j % 2 ? '#529dbb' : '#70cfce', 0, h * 0.36, 0, 1.81, h * 1.28, 1.81)
    g.add('cone', '#eefafa', 0, h + 1.23, 0, 1.97, 2.56, 1.97)
    g.add('bar', aqua, 0, h - 0.68, 0, 1.89, 0.34, 1.89, 0, 0, 0, true)
    g.add('bar', cream, 0, h - 2.1, 0, 1.9, 0.13, 1.9)
    g.pop()
  }
}
function carriage(g, k) {
  g.add('bar', cream, 0, 1.92, 0, 0.11, 1.94, 0.11)
  g.add('rod', ink, 0, 2.92, 0, 0.58, 0.32, 0.58, 0, Math.PI / 2)
  g.add('box', k % 2 ? red : berry, 0, -0.23, 0, 2.94, 1.75, 1.79)
  g.add('box', ink, 0, 1.04, 0, 3.19, 0.25, 2.07)
  g.add('box', gold, 0, 0.53, 0, 2.88, 1.01, 1.8, 0, 0, 0, true)
  for (const j of [-1, 1]) {
    for (const i of [-1.4, -0.48, 0.48, 1.4]) g.add('bar', ink, i, 0.51, j * 0.89, 0.11, 1.05, 0.11)
    g.add('block', cream, 0, -0.31, j * 0.91, 2.86, 0.12, 0.09)
  }
}
function ferris(g, k, t) {
  g.add('loop', gold, 0, 0, 0, 8.52, 8.52, 1.1, 0, 0, 0, true)
  g.add('loop', aqua, 0, 0, -0.17, 7.53, 7.53, 1.18, 0, 0, 0, true)
  for (const i of [-1, 1]) g.line(ink, i * 2.7, -6, -0.44, 0, 0, -0.44, 0.36, 'bar')
  g.add('bud', red, 0, 0, 0, 1.3, 1.3, 0.99)
  for (let j = 0; j < 10; j++) {
    const a = (j * tau) / 10 + t * 0.21 + k
    const x = 4 * Math.cos(a),
      y = 4 * Math.sin(a)
    g.line(j % 2 ? gold : cream, 0, 0, -0.11, x, y, -0.11, 0.094, 'bar', 0.08, true)
    g.add('bud', j % 2 ? berry : red, x, y - 0.34, 0.28, 0.98, 1.11, 1.1)
    g.add('rod', gold, x, y - 0.21, 0.28, 0.99, 0.33, 1.12, 0, 0, 0, true)
  }
}
export function frontage(g, e, card, i) {
  const dir = i % 2 ? -1 : 1,
    x = e.isleX(i),
    y = e.isleY(i),
    z = e.isleZ(i)
  if (card.region === 2) {
    g.push(x + dir * 11, y - 3, z - 9, -0.47 * dir)
    spires(g, card.number + i)
    g.pop()
  }
  if (card.region === 3) {
    g.line(ink, -31, y + 8, z - 13, 31, y + 8, z - 13, 0.11, 'bar')
    g.line(ink, -31, y + 8.49, z - 13, 31, y + 8.49, z - 13, 0.068, 'bar')
  }
  if (i === 3) return
  if (e.job(i) === 5 || e.job(i) === 7) {
    const fold = e.job(i) === 5
    g.push(e.ringX(i), e.ringY(i), e.ringZ(i))
    for (let j = 0; j < 24; j++) {
      const a = (j * tau) / 24
      g.add(
        'block',
        j % 2 ? cream : fold ? berry : red,
        2.19 * Math.sin(a),
        2.19 * Math.cos(a),
        0.12,
        0.59,
        0.19,
        0.15,
        0,
        0,
        -a,
        true,
      )
    }
    g.pop()
  }
  if (e.job(i) === 7)
    for (let k = 0; k < 4; k++) {
      for (const side of [-1, 1])
        g.line(
          cream,
          x + side * 0.56,
          y + 0.028,
          z - 0.08 - k * 0.7,
          x,
          y + 0.028,
          z - 0.39 - k * 0.7,
          0.056,
          'bar',
          0.08,
          true,
        )
    }
  if (e.low(i)) {
    for (const dir of [-1, 1]) {
      g.add('box', gold, x + dir * 2.7, y + 0.25, z - 1.224, 0.37, 0.45, 1.03)
      g.add('bud', gold, x + dir * 2.7, y + 1.995, z - 1.224, 0.41, 0.41, 0.41)
    }
    for (let j = -5; j < 6; j++)
      g.add('block', j % 2 ? cream : red, x + j * 0.529, y + 1.71, z - 1.224, 0.53, 0.144, 1.214)
  }
}
export function panorama(g, e, card, i, t) {
  const k = card.number + i,
    dir = i % 2 ? -1 : 1,
    h = e.isleY(i),
    z = e.isleZ(i)
  const a = t * 0.51 + k
  const x = e.isleX(i) - dir * (9.3 + 1.7 * (k % 3))
  if (card.region === 2) return
  if (card.region === 3) {
    g.push(22 * Math.cos(0.27 * t + k * 0.65), h + 5.08, z - 13, -0.09, 0, Math.sin(t) * 0.036)
    carriage(g, k)
  } else {
    const high = card.region === 1 ? -0.7 : card.region === 4 ? 3.75 : 4.08
    g.push(
      x,
      h + high + 0.52 * Math.cos(a),
      z - 11,
      -dir * 0.31,
      0,
      Math.sin(a) * 0.053,
      1.02 + 0.18 * (k % 3),
    )
    if (card.region === 0) lift(g, k)
    else if (card.region === 1) barge(g, k)
    else ferris(g, k, t)
  }
  g.pop()
}
