import * as R from '@veyra-lang/engine/render'
import { createVehicleWorld } from '@veyra-lang/engine/vehicle'
import { workshop } from './kit.mjs'
const dark = 0x1b2e3d,
  rubber = 0x1c212b,
  black = 0x111725,
  orange = 0xf17126,
  white = 0xfff0cc,
  lake = 0x2c5268
function buildCar(k, scene) {
  const car = k.group(scene)
  const shell = new R.Group()
  const body = (...v) => k.box(shell, ...v)
  body(dark, 0, -0.12, 0, 1.54, 0.25, 3.38)
  body(orange, 0, 0.155, 0, 1.65, 0.42, 3.43)
  body(orange, 0, 0.32, 1.13, 1.64, 0.22, 0.98).rotation.x = 0.09
  body(orange, 0, 0.65, -0.22, 1.56, 0.74, 1.89)
  body(lake, 0, 0.665, -0.22, 1.58, 0.55, 2.01)
  body(0xff9d3e, 0, 0.99, -0.22, 1.64, 0.14, 2.094)
  body(white, 0, 1.085, -0.22, 1.06, 0.05, 1.47)
  body(dark, 0, 0.99, -0.98, 1.57, 0.06, 0.045)
  body(orange, 0, 0.645, 0.795, 0.068, 0.59, 0.063)
  body(0x99cde0, -0.37, 0.76, 0.802, 0.6, 0.05, 0.012)
  body(dark, 0, 0.055, 1.75, 1.01, 0.205, 0.079)
  body(black, 0, -0.105, 1.79, 1.66, 0.129, 0.14)
  body(black, 0, -0.1, -1.756, 1.64, 0.155, 0.15)
  body(white, 0, 0.095, -1.746, 0.5, 0.165, 0.05)
  for (const s of [-1, 1]) {
    body(white, 0.21 * s, 0.453, 1.13, 0.104, 0.025, 0.98).rotation.x = 0.09
    body(white, 0.21 * s, 0.167, 1.72, 0.1, 0.335, 0.031)
    body(dark, 0.64 * s, 0.18, 1.727, 0.34, 0.235, 0.085)
    body(0xffedaa, 0.64 * s, 0.18, 1.775, 0.25, 0.146, 0.044, true)
    body(0xff5640, 0.63 * s, 0.21, -1.747, 0.28, 0.17, 0.063, true)
    body(white, 0.832 * s, 0.235, 0, 0.024, 0.091, 3.37)
    body(dark, 0.837 * s, 0.197, -0.07, 0.025, 0.034, 3.41)
    body(orange, 0.77 * s, 0.636, -0.22, 0.085, 0.635, 0.072)
    for (const h of [0.757, -1.197]) body(orange, 0.757 * s, 0.658, h, 0.11, 0.631, 0.086)
    body(dark, 0.858 * s, 0.632, 0.62, 0.18, 0.036, 0.044)
    body(orange, 0.975 * s, 0.687, 0.628, 0.16, 0.144, 0.155)
    body(white, 0.693 * s, 1.13, -0.22, 0.062, 0.065, 1.47)
    for (const j of [-1, 1]) {
      body(orange, 0.866 * s, -0.026, 1.2 * j, 0.12, 0.18, 0.725)
      body(dark, 0.85 * s, -0.02, 1.2 * j, 0.15, 0.086, 0.809)
      body(dark, 0.692 * s, 1.086, j * 0.47 - 0.19, 0.074, 0.103, 0.09)
    }
    body(0xf6c76f, 0.838 * s, 0.363, 0.233, 0.06, 0.05, 0.22)
    body(0x81d9df, 0.801 * s, 0.792, 0.3, 0.012, 0.047, 0.65)
    body(0x81d9df, 0.801 * s, 0.792, -0.672, 0.012, 0.047, 0.69)
  }
  for (let j = -2; j <= 2; j++) body(0x7791a5, 0.17 * j, 0.062, 1.799, 0.041, 0.136, 0.024)
  for (let j = -2; j <= 2; j++) body(dark, 0, 1.18, 0.26 * j - 0.22, 1.45, 0.046, 0.055)
  k.batch(car, shell)
  const wheels = []
  for (let j = 0; j < 4; j++) {
    const s = j % 2 ? 1 : -1
    const wheel = k.group(car, 0.75 * s, 0, j < 2 ? 1.2 : -1.2)
    k.tire(wheel, rubber, 0, 0, 0, 0.336, 0.62, 0.62)
    k.tire(wheel, 0x7c939c, 0.172 * s, 0, 0, 0.025, 0.407, 0.407)
    k.tire(wheel, dark, 0.193 * s, 0, 0, 0.026, 0.32, 0.32)
    k.tire(wheel, white, 0.215 * s, 0, 0, 0.029, 0.167, 0.167)
    for (let p = 0; p < 6; p++) {
      const t = (p * Math.PI) / 3
      k.box(
        wheel,
        0xcbd4d0,
        0.201 * s,
        0.11 * Math.cos(t),
        0.11 * Math.sin(t),
        0.035,
        0.17,
        0.041,
      ).rotation.x = t
    }
    wheels.push(wheel)
  }
  return { car, wheels }
}
export function vehicle(ui) {
  const { scene, info, action, button, choices, fmt, measure } = ui
  info(
    'Физика · четыре колеса',
    'Тормозной путь',
    'Начальная скорость 36 км/ч. Выберите покрытие и нажмите на тормоз. Смотрите, как меняется нагрузка на переднюю и заднюю оси.',
    'Стартовая скорость одинакова для всех покрытий. Замер заканчивается при скорости ниже 0,05 м/с. Это модель для игры.',
  )
  const k = workshop(scene, {
    background: 0xc6e5e8,
    direction: [-6, 9, -3],
    distance: 7.5,
    sunlight: 3.0,
    ground: 0xaba0ab,
  })
  scene.fog = new R.Fog(0xd0e6ec, 23, 62)
  const view = { center: [0, 0.79, 0], pitch: 0.31, yaw: 1.03, distance: 6.65, fit: 1.14 }
  const road = new R.Group()
  const asphalt = k.keep(new R.Diffuse({ color: 0x434c54 }))
  const track = k.box(scene, asphalt, 0, -0.06, 20, 8.8, 0.12, 150)
  track.castShadow = false
  k.box(road, 0x819c6e, 0, -0.19, 20, 200, 0.25, 155)
  k.box(road, 0xffbc32, 0, 0.006, 0, 8.1, 0.012, 0.14)
  const cone = k.keep(R.cone(0.16, 0.51, 10))
  const peak = k.keep(R.cone(1, 1, 7))
  for (const side of [-1, 1]) {
    k.box(road, white, side * 3.83, 0.005, 20, 0.09, 0.01, 144)
    k.box(road, 0x6b7c7c, side * 4.99, 0.42, 21, 0.077, 0.2, 140)
    for (let i = -23; i < 46; i++) {
      const z = i * 2
      k.box(
        road,
        i % 5 === 0 ? 0xfbc369 : white,
        side * 1.84,
        0.009,
        z,
        0.18,
        0.015,
        i % 5 === 0 ? 0.59 : 0.2,
      )
      k.box(road, 0x445965, side * 5, 0.21, z, 0.092, 0.59, 0.15)
      k.box(road, i % 2 ? orange : white, side * 4.94, 0.43, z, 0.08, 0.142, 0.34)
      k.box(road, i % 2 ? white : 0xe45e3c, side * 4.22, -0.018, z, 0.36, 0.108, 1.98)
      if (i % 5 === 0) {
        k.box(road, rubber, side * 2.49, 0.036, z, 0.39, 0.072, 0.39)
        k.make(road, cone, 0xed501b, side * 2.49, 0.31, z, 1, 1, 1)
        k.cylinder(road, white, side * 2.49, 0.303, z, 0.185, 0.078, 0.185)
      }
      if (i % 2 === 0) {
        const x = side * (8 + 1.9 * Math.cos(i * 2.46)),
          h = 3 + 0.75 * Math.sin(i * 1.72)
        k.box(road, 0x744c39, x, 0.7, z, 0.25, 1.45, 0.25)
        k.make(road, peak, 0x285d53, x, h * 0.67, z, 1.31, h, 1.27)
        k.make(road, peak, 0x408065, x, h * 0.98, z, 0.96, h * 0.8, 0.93)
        k.make(road, peak, 0x9aac9f, x * 3.7, 1, z, 5.5, 8 + 3 * Math.sin(i), 6.5)
      }
    }
  }
  k.batch(scene, road)
  const { car, wheels } = buildCar(k, scene)
  const world = createVehicleWorld()
  const speed = measure('Скорость'),
    distance = measure('Пройдено'),
    clock = measure('Время'),
    front = measure('Передняя ось'),
    rear = measure('Задняя ось')
  let id,
    friction = 1,
    running = false,
    finished = false,
    seconds = 0,
    debt = 0
  choices(
    [
      [1, 'Сухо'],
      [0.5, 'Мокро'],
      [0.12, 'Лёд'],
    ],
    1,
    k => {
      friction = k
      reset()
    },
  )
  const pedal = action('Затормозить', () => {
    if (finished) reset()
    running = !running
    pedal.textContent = running ? 'Пауза' : 'Продолжить'
  })
  pedal.id = 'brake'
  button('На старт', () => reset()).id = 'restart'
  function pose() {
    const pos = world.position(id),
      status = world.wheels(id)
    car.position.fromArray(pos)
    car.quaternion.fromArray(world.rotation(id))
    view.center[2] = pos[2]
    k.sun.position.z = pos[2] - 3
    k.sun.target.position.z = pos[2]
    status.forEach((contact, i) => {
      wheels[i].position.y = -contact.travel
      wheels[i].rotation.set(contact.rotation, contact.angle, 0, 'YXZ')
    })
    speed(fmt(Math.max(0, world.velocity(id)[2] * 3.6), 1) + ' км/ч')
    distance(fmt(pos[2], 2) + ' м')
    clock(fmt(seconds, 2) + ' с')
    front(fmt(status[0].load + status[1].load) + ' Н')
    rear(fmt(status[2].load + status[3].load) + ' Н')
  }
  function reset() {
    world.reset()
    world.plane({ friction })
    id = world.box({ mass: 1000, position: [0, 0.75, 0], size: [1.74, 0.5, 3.5] })
    world.attachVehicle(id)
    world.step(240)
    world.setVelocity(id, [0, 0, 10])
    world.controlVehicle(id, { brake: 1 })
    asphalt.color.set(friction === 1 ? 0x4b525b : friction === 0.5 ? 0x354b5c : 0x89acc0)
    finished = running = false
    debt = seconds = 0
    pedal.textContent = 'Затормозить'
    pose()
  }
  reset()
  return {
    view,
    shadows: true,
    active: () => running,
    update(dt) {
      if (!running) return false
      debt += dt
      let changed = false
      while (debt >= 1 / 60 && running) {
        world.step()
        debt -= 1 / 60
        seconds += 1 / 60
        changed = true
        if (world.velocity(id)[2] < 0.05 || seconds > 10) {
          running = false
          finished = true
          pedal.textContent = 'Повторить замер'
        }
      }
      if (changed) pose()
      return changed
    },
    dispose: k.dispose,
  }
}
