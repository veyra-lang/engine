import * as R from '../../packages/engine/render/index.mjs'
import { bakeField, createLighting } from '../../packages/engine/lighting/index.mjs'
import { instrument } from './instrument.mjs'
import { observatory } from './observatory.mjs'

function materials() {
  const fields = {
    brass: bakeField('brass', { size: 256, repeat: [3, 1] }),
    obsidian: bakeField('obsidian', { size: 384, repeat: [6, 5] }),
    marble: bakeField('marble', { size: 256, repeat: [3, 1] }),
    amber: bakeField('amber', { size: 384 }),
    ceramic: bakeField('ceramic', { size: 256 }),
    granite: bakeField('granite', { size: 256, repeat: [2, 2] }),
    leaf: bakeField('leaf', { size: 128 }),
  }
  function finish(color, field, metalness, roughness, detail = 1, flags = {}) {
    return new R.Standard({
      color,
      ...fields[field],
      metalness,
      roughness,
      normalScale: new R.Vec2(detail, detail),
      ...flags,
    })
  }
  return {
    brass: finish(0xc99663, 'brass', 0.93, 0.84, 0.83),
    gold: finish(0xf8d9a6, 'brass', 0.94, 0.52, 0.62),
    copper: finish(0xe46c43, 'brass', 0.82, 0.7, 0.8),
    iron: finish(0x415053, 'brass', 0.8, 0.85),
    lapis: finish(0x4caabc, 'ceramic', 0.43, 0.57, 0.79),
    enamel: finish(0x165864, 'ceramic', 0.44, 0.47, 0.42),
    dark: finish(0x293535, 'marble', 0.48, 0.76, 0.83),
    amber: finish(0xc3681d, 'amber', 0.08, 0.44, 0.49),
    pearl: finish(0xdedacc, 'marble', 0.32, 0.68, 0.69),
    floor: finish(0x102127, 'obsidian', 0.17, 0.82, 0.39),
    stone: finish(0x46525a, 'granite', 0.01, 0.95, 0.8),
    trim: finish(0x919ca0, 'granite', 0.05, 0.82, 0.59),
    berry: finish(0x99432a, 'amber', 0.02, 0.58, 0.72),
    leaf: finish(0x53866c, 'leaf', 0.03, 0.82, 0.57, { side: 'both' }),
    moss: finish(0x1c4f4b, 'leaf', 0.04, 0.94, 0.52, { side: 'both' }),
    stem: finish(0x687435, 'leaf', 0, 0.95, 0.44),
  }
}

export function sunRoom(
  canvas,
  { preset = 'honey', quality = 'balanced', program, renderer: provided } = {},
) {
  const renderer =
    provided ??
    new R.Renderer({
      canvas,
      powerPreference: 'high-performance',
      antialias: false,
      preserveDrawingBuffer: true,
    })
  const scene = new R.Scene(),
    camera = new R.Perspective(35, 1, 0.08, 64)
  const m = materials()
  const floor = observatory(scene, m)
  const model = instrument(scene, m)
  const api = createLighting(renderer, scene, camera, {
    program,
    preset,
    quality,
    focusDistance: 6.89,
    animate: model.animate,
  })
  for (const [name, material] of Object.entries(m)) {
    if (name !== 'floor') api.surface(material, { amber: name === 'amber' })
  }
  api.reflect(floor)
  for (const item of model.track) api.track(item)
  let yaw = 0.228,
    pitch = 0.138,
    distance = 6.89
  function pose(a = yaw, b = pitch, d = distance) {
    yaw = Math.min(0.83, Math.max(-0.83, a))
    pitch = Math.min(0.54, Math.max(0.043, b))
    distance = Math.min(8.65, Math.max(3.8, d))
    camera.position.set(
      distance * Math.sin(yaw) * Math.cos(pitch),
      1.54 + distance * Math.sin(pitch),
      distance * Math.cos(yaw) * Math.cos(pitch),
    )
    camera.lookAt(0, 1.54, 0)
    camera.updateProjectionMatrix()
    return { yaw, pitch, distance }
  }
  pose()
  return {
    renderer,
    scene,
    camera,
    api,
    pose,
    orbit: (dx, dy, dz = 0) => pose(yaw + dx, pitch + dy, distance + dz),
    center: () => pose(0.228, 0.138, 6.89),
    size(w, h, dpr = 1) {
      camera.fov = Math.min(58, Math.max(35, 35 / Math.max(0.55, w / h)))
      camera.updateProjectionMatrix()
      return api.resize(w, h, dpr)
    },
    dispose() {
      api.dispose()
      const textures = new Set()
      for (const finish of Object.values(m)) {
        for (const v of Object.values(finish)) if (v instanceof R.Texture) textures.add(v)
        finish.dispose()
      }
      for (const texture of textures) texture.dispose()
      scene.traverse(node => node.geometry?.dispose())
      if (!provided) renderer.dispose()
    },
  }
}
