import { batch, TAU, random, clamp } from './kit.mjs'

// Rind crumbs race forward with a jump. Gusts bend the loose ribbons and
// carry windborne seed behind the rider. Nothing here participates in input.
export function weather(world, kit, vm) {
  const g = batch(world, kit, { name: 'Motes', cast: false })
  const rand = random(37467)
  const mote = Array.from({ length: 104 }, (_, i) => ({
    x: rand() * 18 - 9,
    y: rand() * 5.6 - 0.42,
    z: rand() * 18,
    v: rand() * 0.65 + 0.192,
    angle: rand() * TAU,
    hue: ['#fff1c4', '#d86a42', '#f3c53c', '#39bbc0', '#fbf3de'][i % 5],
  }))
  const { s } = vm
  function draw(t, quality) {
    g.begin()
    const { part } = g
    const festive = s.phase === 2 && s.duration < 465
    const airborne = Math.abs(s.wind) > 0.31
    const count = festive ? 89 : quality.pressure > 1 ? 26 : 56
    for (let i = 0; i < count; i++) {
      const p = mote[i],
        a = p.angle + t * p.v
      if (festive) {
        const u = s.duration / 120,
          h = 3.41 + p.y - u * (2.27 + p.v)
        if (h < 0.13) continue
        part(
          'box',
          p.hue,
          s.cx + 0.483 * p.x + 0.374 * Math.cos(a * 4),
          s.cy + h,
          -s.cs + 3 - 0.333 * p.z,
          0.103,
          0.057,
          0.014,
          'cloth',
          2.21 * a,
          4.87 * a,
          a,
        )
      } else {
        const z = (p.z - (s.cs % 18) + 18) % 18
        const c = 1 - Math.abs((2 * z) / 18 - 1)
        const r = (0.013 + 0.011 * Math.sin(2.64 * a)) * (0.36 + c)
        const near = airborne && i % 2 === 0
        const x = p.x + (near ? s.wind * 0.783 : 0.351) * Math.sin(a)
        part(
          'chip',
          s.theme === 2 ? '#ffcd79' : '#fff6dc',
          x,
          p.y + 0.277 * Math.cos(a) + 0.21,
          -s.cs - z,
          r * (near ? 9 : 0.86),
          r * 1.1,
          r * 0.761,
          'light',
          0.716,
          a,
          a * 0.247,
        )
      }
    }
    const age = s.noticeAge / 120
    if ([1, 2, 4, 8].includes(s.signal) && age < 0.614) {
      for (let j = 0; j < 20; j++) {
        const p = mote[j],
          r = 0.068 * (1 - age / 0.614)
        const h = (s.signal === 1 ? 0.696 : 0.029) + age * (1.975 + 1.23 * p.v) - 4.21 * age * age
        if (h < 0.0) continue
        const x = s.cx + Math.sin(p.angle) * (0.192 + age * 1.76)
        part(
          'chip',
          s.signal === 4 ? '#ec8260' : '#ffce55',
          x,
          s.cy - s.wheelRadius + h,
          -s.cs + age * (s.vs * 0.661 + Math.cos(p.angle)),
          r,
          r * 1.481,
          r,
          'light',
          p.angle,
          age * 9,
          p.angle,
        )
      }
    }
    g.flush()
  }
  return { draw, dispose: g.dispose }
}
