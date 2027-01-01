import * as R from '@veyra-lang/engine/render'
import { planLightmap } from '@veyra-lang/engine/lightmap'
import { workshop } from './kit.mjs'
function snapshot(node) {
  const geom = node.geometry
  node.updateWorldMatrix(true, false)
  const vertex = new R.Vec3(),
    positions = new Float32Array(geom.attributes.position.count * 3)
  for (let i = 0; i < positions.length / 3; i++)
    vertex
      .fromBufferAttribute(geom.attributes.position, i)
      .applyMatrix4(node.matrixWorld)
      .toArray(positions, 3 * i)
  const { r, g, b } = node.material.color
  return { positions, indices: geom.index?.array, color: [r, g, b] }
}
export function light(ui) {
  const { scene, info, choices, measure, fmt } = ui
  info(
    'Статическое освещение',
    'Атриум',
    'Сравните свет на полу под навесом. Цветная стена отражает часть солнечного света в тень. Меняйте её цвет и проверяйте результат.',
    'Карта пола собирается по частям прямо на устройстве. Стены и предметы сохраняют одинаковое динамическое освещение в обоих режимах.',
  )
  const k = workshop(scene, {
    background: 0x203047,
    sky: 0xffefd2,
    ground: 0x938d98,
    distance: 4.6,
    direction: [6, 10, 4.5],
    sunlight: 3.0,
    ambient: 1.25,
  })
  const cream = 0xf4ecd0,
    sand = 0xe5cf9d,
    ink = 0x24485a,
    wood = 0xad683d,
    obsidian = 0x233348
  const surfaces = []
  function prop(color, ...dims) {
    const mesh = k.box(scene, color, ...dims)
    surfaces.push(mesh)
    return mesh
  }
  const floor = {
    positions: [-2, 0, -2, 2, 0, -2, 2, 0, 2, -2, 0, 2],
    indices: [0, 2, 1, 0, 3, 2],
    uv: [0, 0, 1, 0, 1, 1, 0, 1],
    color: [0.91, 0.86, 0.77],
  }
  const preview = k.keep(new R.Diffuse({ color: 0xf4e7d5 })),
    baked = k.keep(new R.Flat())
  const ground = new R.Mesh(k.keep(new R.Geometry(floor)), preview)
  ground.receiveShadow = true
  scene.add(ground)
  k.box(scene, obsidian, 0, -0.19, 0, 4.35, 0.27, 4.35)
  k.box(scene, wood, 0, -0.069, 0, 4.29, 0.08, 4.29)
  k.box(scene, cream, 0, -0.042, 0, 4.24, 0.066, 4.24)
  prop(cream, 0, 1.15, -2.076, 4.24, 2.32, 0.15)
  const accent = k.keep(new R.Diffuse({ color: 0xf4462e }))
  prop(accent, -2.07, 1.18, 0, 0.137, 2.37, 4.03)
  prop(sand, -2.07, 2.385, 0, 0.185, 0.064, 4.08)
  prop(cream, 0, 2.35, -2.07, 4.26, 0.08, 0.2)
  // Raised relief and structural details share the same direction of light.
  for (let i = 0; i < 9; i++) {
    k.box(scene, accent, -1.998, 0.85, -1.854 + i * 0.46, 0.04, 1.7, 0.045)
  }
  for (let i = 0; i < 3; i++) {
    prop(ink, 1.81, 1.14, -1.8 + i * 1.58, 0.096, 2.29, 0.097)
    prop(cream, 1.81, 0.13, -1.8 + i * 1.58, 0.16, 0.26, 0.16)
  }
  prop(ink, 1.81, 2.261, -0.26, 0.111, 0.14, 3.68)
  // A pergola with a solid upper panel and separated slats.
  prop(wood, -0.36, 2.28, -0.31, 2.42, 0.15, 1.32)
  for (let i = 0; i < 7; i++) {
    prop(wood, -0.07, 2.365, -1.73 + i * 0.53, 3.87, 0.126, 0.169)
  }
  const block = k.keep(R.icosahedron(0.4, 1))
  const orb = k.make(scene, block, cream, 0.73, 0.85, -0.32, 1.12, 1.12, 1.12)
  surfaces.push(orb)
  prop(cream, 0.73, 0.206, -0.32, 0.61, 0.412, 0.61)
  prop(wood, 0.73, 0.43, -0.32, 0.71, 0.047, 0.71)
  const placard = k.group(scene, 0.56, 1.24, -1.97)
  k.box(placard, ink, 0, 0, 0, 1.61, 1.1, 0.063)
  k.box(placard, 0x247a87, 0, 0, 0.035, 1.49, 0.99, 0.034)
  const disc = k.keep(R.circle(0.37, 40))
  k.make(placard, disc, 0xffb145, -0.19, 0.064, 0.071, 0.99, 0.99, 0.99)
  for (let j = 0; j < 5; j++) k.box(placard, cream, 0, -0.065 - j * 0.07, 0.09, 1.49, 0.028, 0.025)
  const num = measure('Карта пола'),
    visited = measure('Лучи'),
    ratio = measure('Расчёт'),
    time = measure('Время CPU')
  const size = 192
  num(size + ' × ' + size)
  let bounce = true,
    current,
    job,
    processed = 0,
    wallColor = 0xf4462e
  const view = { center: [0, 0.97, 0], distance: 8.3, yaw: 0.58, pitch: 0.29, fit: 1.13 }
  const release = () => {
    if (!current) return
    current.indirect.dispose()
    current.direct.dispose()
    current = null
  }
  function use() {
    ground.material = current ? baked : preview
    baked.map = current ? (bounce ? current.indirect : current.direct) : null
    baked.needsUpdate = true
  }
  function request() {
    job?.cancel()
    release()
    use()
    accent.color.set(wallColor)
    processed = 0
    const start = performance.now()
    job = planLightmap({
      surfaces: [floor, ...surfaces.map(snapshot)],
      sun: [1.1, 1.02, 0.99],
      direction: [6, 10, 4.5],
      sky: [0, 0, 0],
      width: size,
      height: size,
      bounces: 1,
      samples: 10,
      denoise: 4,
    })
    processed += performance.now() - start
    visited('…')
    time('…')
    ratio('0%')
  }
  choices(
    [
      [true, 'Отражение'],
      [false, 'Только солнце'],
    ],
    true,
    k => {
      bounce = k
      use()
    },
  )
  choices(
    [
      [0xf4462e, 'Коралл'],
      [0x079fa4, 'Бирюза'],
      [0xd4d1be, 'Песок'],
    ],
    wallColor,
    k => {
      wallColor = k
      request()
    },
  )
  request()
  return {
    view,
    shadows: true,
    active: () => !!job,
    update() {
      if (!job) return false
      const start = performance.now()
      let done = false
      do {
        done = job.step(72) === 'done'
      } while (!done && performance.now() - start < 7)
      processed += performance.now() - start
      ratio(fmt(Math.floor(100 * job.progress)) + '%')
      time(fmt(processed) + ' мс')
      if (!done) return false
      const { direct, texture, rays } = job.result
      const data = new Uint8Array(size * size * 4),
        rgb = new R.RGB()
      for (let i = 0; i < size * size; i++) {
        rgb.setRGB(direct[i * 3], direct[i * 3 + 1], direct[i * 3 + 2]).convertLinearToSRGB()
        data[i * 4] = Math.min(255, Math.round(255 * rgb.r))
        data[4 * i + 1] = Math.min(255, Math.round(255 * rgb.g))
        data[4 * i + 2] = Math.min(255, Math.round(255 * rgb.b))
        data[4 * i + 3] = 255
      }
      const map = new R.Texture(data, size, size)
      map.colorSpace = 'srgb'
      current = { direct: map, indirect: texture }
      visited(fmt(rays))
      job = null
      use()
      return true
    },
    dispose() {
      job?.cancel()
      release()
      k.dispose()
    },
  }
}
