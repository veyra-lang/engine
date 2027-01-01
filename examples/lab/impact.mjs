import * as R from '@veyra-lang/engine/render'
import { workshop } from './kit.mjs'
import { impactModel, span, radius, parts } from './impact-model.mjs'

export function impact({ scene, info, choices, slider, action, button, measure, fmt }) {
  info(
    'Составные тела',
    'Удар по раме',
    'Три детали движутся как одно тело. Прокатите шар через проём или ударьте по стойке.',
    'Масса рамы 19 кг, шара 7 кг. Симуляция делает 120 шагов в секунду. Пиковая скорость вращения измеряется относительно центра масс.',
  )
  const model = impactModel(),
    world = model.world
  const k = workshop(scene, {
    background: 0x9ababc,
    direction: [-6, 12, 7],
    distance: 10,
    sunlight: 2.52,
    ambient: 1.64,
  })
  const view = { center: [0, 1, 0.45], pitch: 0.4, yaw: 0.42, distance: 11.0, fit: 1.04 }
  const dark = 0x253c48,
    orange = 0xf98432,
    cream = 0xffdc8a,
    stripe = 0xea551c
  const hall = new R.Group()
  k.box(hall, 0x8eabae, 0, -0.265, -5, 200, 0.4, 200)
  k.box(hall, dark, 0, -0.168, -7, 8.3, 0.3, 24.0)
  for (let x = -4; x <= 4; x++)
    k.box(hall, x % 2 ? 0x405965 : 0x47606e, x * 0.86, -0.071, -7, 0.854, 0.142, 23.72)
  for (const x of [-4.04, 4.04]) {
    k.box(hall, cream, x, -0.018, -7, 0.12, 0.05, 23.72)
    for (let j = 0; j < 46; j++)
      k.box(
        hall,
        orange,
        x - Math.sign(x) * 0.17,
        0.006,
        4.5 - 0.5 * j,
        j % 2 === 0 ? 0.25 : 0.13,
        0.014,
        0.036,
      )
  }
  for (const x of [-span, 0, span]) {
    for (let j = 0; j < 32; j++) k.box(hall, 0xabc5c4, x, 0.006, 4.3 - 0.7 * j, 0.034, 0.012, 0.26)
  }
  for (let j = 0; j < 8; j++) {
    const x = (j % 2 ? 1 : -1) * 5.2,
      z = 4 - 3.2 * Math.floor(j / 2)
    k.box(hall, dark, x, 0.115, z, 0.65, 0.26, 0.65)
    k.cylinder(hall, cream, x, 0.41, z, 0.38, 0.44, 0.38)
    k.cylinder(hall, stripe, x, 0.42, z, 0.385, 0.14, 0.385)
    k.cylinder(hall, dark, x, 0.68, z, 0.44, 0.11, 0.44)
  }
  k.batch(scene, hall)
  const frame = new R.Group(),
    beam = k.keep(R.roundedBox(1, 1, 1, 3, 0.055))
  const h = parts.reduce((s, p) => s + p.offset[1] * p.weight, 0) / 3.36
  for (const [i, part] of parts.entries()) {
    const [x, y] = part.offset,
      [w, t, d] = part.size
    k.make(frame, beam, orange, x, y - h, 0, w, t, d)
    if (i === 2) {
      k.box(frame, cream, 0, y - h, 0.384, 3.15, 0.115, 0.016)
      for (let j = -6; j <= 6; j++)
        k.box(
          frame,
          j % 2 ? dark : stripe,
          j * 0.215,
          y - h,
          0.403,
          0.118,
          0.124,
          0.022,
        ).rotation.z = -0.51
    } else {
      for (const sign of [-1, 1]) {
        k.box(frame, stripe, x, y - h, 0.37 * sign, 0.3, 1.8, 0.026)
        for (const yy of [-1.005, 1.005]) {
          k.cylinder(frame, dark, x, y - h + yy, 0.395 * sign, 0.13, 0.063, 0.13).rotation.x =
            Math.PI / 2
          k.cylinder(frame, cream, x, y - h + yy, 0.425 * sign, 0.064, 0.02, 0.064).rotation.x =
            Math.PI / 2
        }
      }
      for (const level of [0.12, 2.37]) k.box(frame, dark, x, level - h, 0, 0.565, 0.13, 0.79)
      const hoop = k.keep(R.torus(0.143, 0.026, 10, 36))
      k.make(frame, hoop, cream, x, radius - h, 0.425, 1, 1, 1)
      k.cylinder(frame, cream, x, radius - h, 0.425, 0.091, 0.032, 0.091).rotation.x = Math.PI / 2
    }
  }
  const target = k.batch(scene, frame)
  const ball = k.group(scene)
  const enamel = k.keep(new R.Standard({ color: 0x00dbc9, roughness: 0.27, metalness: 0.18 }))
  k.ball(ball, enamel, 0, 0, 0, radius * 2, radius * 2, radius * 2)
  const stripeMesh = k.keep(R.torus(radius - 0.013, 0.018, 10, 42))
  for (const angle of [0, Math.PI / 2])
    k.make(ball, stripeMesh, 0xf8edc1, 0, 0, 0, 1, 1, 1).rotation.x = angle
  const pointer = k.group(scene)
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1])
      k.box(
        pointer,
        0x4de3ca,
        s * 0.086,
        0.026,
        0.87 + 0.49 * i,
        0.06,
        0.015,
        0.27,
        true,
      ).rotation.y = s * 0.69
  const contact = measure('Первое касание'),
    spin = measure('Пик вращения'),
    shift = measure('Смещение рамы'),
    clock = measure('Время')
  let x = span,
    speed = 11,
    active = false,
    debt = 0,
    origin
  choices(
    [
      [-span, 'Слева'],
      [0, 'Проём'],
      [span, 'Справа'],
    ],
    x,
    value => {
      x = value
      reset()
    },
  )
  slider('Скорость шара', 5, 18, 1, speed, ' м/с', v => {
    speed = v
    reset()
  })
  const fire = action('Пустить шар', () => {
    if (model.tick >= 300) reset()
    active = !active
    fire.textContent = active ? 'Пауза' : 'Продолжить'
    pointer.visible = false
  })
  fire.id = 'launch'
  button('На старт', reset)
  function pose() {
    const pos = world.position(model.arch),
      location = world.position(model.shot)
    target.position.fromArray(pos)
    target.quaternion.fromArray(world.rotation(model.arch))
    ball.position.fromArray(location)
    ball.quaternion.fromArray(world.rotation(model.shot))
    const distance = Math.hypot(pos[0] - origin[0], pos[2] - origin[2])
    view.center[0] = pos[0] * 0.72
    view.center[2] = pos[2] * 0.76 + 0.45
    k.sun.position.z = pos[2] + 7
    k.sun.target.position.z = pos[2]
    contact(
      model.part < 0
        ? location[2] < -1
          ? 'Прошёл насквозь'
          : '—'
        : ['Левая стойка', 'Правая стойка', 'Перекладина'][model.part],
    )
    spin(fmt(model.peak, 2) + ' рад/с')
    shift(fmt(distance, 2) + ' м')
    clock(fmt(model.tick / 120, 2) + ' с')
  }
  function reset() {
    model.reset(x, speed)
    origin = world.position(model.arch)
    active = false
    debt = 0
    pointer.visible = true
    pointer.position.x = x
    fire.textContent = 'Пустить шар'
    pose()
  }
  reset()
  return {
    view,
    shadows: true,
    active: () => active,
    dispose: k.dispose,
    update(dt) {
      if (!active) return false
      debt += dt
      while (debt >= 1 / 120 && active) {
        debt -= 1 / 120
        if (!model.step()) {
          active = false
          fire.textContent = 'Повторить удар'
        }
      }
      pose()
      return true
    },
  }
}
