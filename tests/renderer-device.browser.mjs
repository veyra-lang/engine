import './material.browser.mjs'
import * as R from '@veyra-lang/engine/render'
import { openRenderer } from '@veyra-lang/engine/render/device'

const check = (value, message) => {
  if (!value) throw Error(message)
}
function compare(a, b) {
  check(a.width === b.width && a.height === b.height, 'capture size')
  let sum = 0,
    off = 0,
    max = 0,
    covered = 0
  for (let i = 0; i < a.pixels.length; i += 4) {
    let k = 0
    for (let j = 0; j < 4; j++) k = Math.max(k, Math.abs(a.pixels[i + j] - b.pixels[i + j]))
    if (a.pixels[i] !== 0x18) covered++
    if (k > 2) off++
    sum += k
    max = Math.max(k, max)
  }
  check(covered > 100, 'blank image')
  return { average: sum / (a.width * a.height), off, max, covered }
}
window.checkDevice = async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const background = 0x183043
  let changes = 0
  const gl = await openRenderer(host, { backend: 'webgl2', background })
  const profile = new R.FrameProfiler()
  const device = await openRenderer(host, { background, profile, onChange: () => changes++ })
  const backend = device.backend,
    software = device.software
  const world = new R.Scene(),
    cam = new R.Orthographic(-4, 4, 3, -3, 0.1, 50)
  cam.position.z = 10
  const red = new R.Flat({ color: 0xe34153 })
  const green = new R.Diffuse({ color: 0x28de7f })
  const brass = new R.Standard({ color: 0xe79229, roughness: 0.31, metalness: 0.42 })
  const box = R.box(1, 1, 1),
    sphere = R.sphere(0.82, 26, 18).toNonIndexed()
  const group = new R.Group()
  for (let i = 0; i < 8; i++) {
    const node = new R.Mesh(i % 2 ? box : sphere, [red, green, brass][i % 3])
    node.position.set((i % 4) * 1.8 - 2.7, i < 4 ? 1 : -1.1, 0)
    node.rotation.set(0.3, 0.2, i * 0.1)
    if (i === 3) node.scale.x = -1
    group.add(node)
  }
  const sun = new R.Sun(0xffe3ae, 2)
  sun.position.set(-4, 2, 4)
  const point = new R.PointLight(0x88cbff, 6, 9)
  point.position.set(3, -1, 2)
  const hemi = new R.Hemisphere(0xeeeaff, 0xffddef, 1.35)
  world.add(group, sun, sun.target, point, hemi)
  const images = []
  async function same(w, h, feature = 'scene') {
    for (const renderer of [gl, device]) renderer.setSize(w, h)
    const a = gl.render(world, cam),
      b = device.render(world, cam)
    check(
      a.calls === b.calls && a.triangles === b.triangles,
      'draw counters ' + JSON.stringify([a, b]),
    )
    const first = await gl.capture(world, cam),
      second = await device.capture(world, cam)
    const delta = compare(first, second)
    images.push({ feature, backend: device.backend, w, h, ...delta, ...b })
    check(
      delta.off < w * h * 0.001 && delta.average < 0.25,
      'pixel delta ' + JSON.stringify(images),
    )
  }
  try {
    await same(317, 229)
    const batch = R.batchMeshes(group)
    group.removeFromParent()
    world.add(batch.group)
    await same(317, 229)
    world.fog = new R.Fog(0xffddbe, 6, 20)
    for (const draw of batch.group.children) {
      draw.setColorAt(0, new R.RGB(0x85ffad))
      draw.instanceColor.needsUpdate = true
    }
    await same(512, 384)
    world.fog = new R.FogExp2(0xb6cad8, 0.031)
    cam.position.y = 0.125
    box.scale(0.78, 0.94, 1)
    brass.flatShading = true
    await same(383, 231)
    for (const draw of batch.group.children) {
      draw.setMatrixAt(0, new R.Mat4().makeTranslation(0, 0.5, 3))
      draw.instanceMatrix.needsUpdate = true
    }
    await same(371, 341)
    const image = new R.Texture(
      new Uint8Array([255, 255, 255, 255, 255, 128, 32, 255, 10, 65, 255, 255, 122, 220, 90, 0]),
      2,
      2,
    )
    image.colorSpace = 'srgb'
    image.wrapS = 'repeat'
    image.wrapT = 'mirror'
    image.repeat.set(2.2, 2.5)
    image.offset.set(0.06, 0.1)
    image.flipY = true
    image.minFilter = image.magFilter = 'nearest'
    red.map = image
    red.alphaTest = 0.25
    await same(301, 225, 'albedo')
    image.data.fill(162)
    image.needsUpdate = true
    image.channel = 1
    await same(303, 227, 'uv channel')
    const source = document.createElement('canvas')
    source.width = source.height = 32
    const ctx = source.getContext('2d')
    ctx.fillStyle = '#00ffff'
    ctx.fillRect(0, 0, 32, 32)
    ctx.fillStyle = '#ff4488'
    ctx.fillRect(0, 0, 32, 16)
    const bitmap = new R.Bitmap(source)
    bitmap.colorSpace = 'srgb'
    red.map = bitmap
    await same(331, 211, 'bitmap and mipmaps')
    check(
      device.backend === backend,
      'Unexpected WebGL fallback before transparency: ' + device.fallbackReason,
    )
    red.map = null
    image.dispose()
    bitmap.dispose()
    const old = device.canvas
    brass.transparent = true
    brass.opacity = 0.5
    brass.depthWrite = false
    await same(256, 192, 'alpha blend')
    const texture = (...values) => {
      const t = new R.Texture(new Uint8Array(values), 2, 1)
      t.minFilter = t.magFilter = 'nearest'
      t.wrapS = 'repeat'
      return t
    }
    const normal = texture(128, 92, 255, 255, 174, 121, 244, 255)
    const packed = texture(30, 190, 64, 255, 150, 92, 241, 255)
    const glow = texture(40, 127, 255, 255, 245, 41, 88, 255)
    glow.colorSpace = 'srgb'
    const alpha = texture(255, 0, 255, 255, 255, 255, 255, 255)
    red.alphaMap = alpha
    red.needsUpdate = true
    brass.transparent = false
    brass.depthWrite = true
    brass.opacity = 1
    brass.flatShading = false
    brass.normalMap = normal
    brass.aoMap = brass.roughnessMap = brass.metalnessMap = packed
    brass.emissive.set(0x883713)
    brass.emissiveMap = glow
    brass.map = glow
    brass.normalScale.set(0.8, -0.75)
    brass.aoMapIntensity = 0.7
    brass.needsUpdate = true
    await same(311, 243, 'PBR and alpha maps')
    packed.repeat.x = 2.5
    normal.offset.set(0.14, 0.23)
    glow.channel = 1
    glow.needsUpdate = true
    brass.needsUpdate = true
    await same(291, 191, 'independent map transforms')
    const opacity = new Float32Array(box.attributes.position.count * 4)
    for (let i = 0; i < opacity.length; i += 4) opacity.set([1, 0.7, 0.9, (i % 12) / 10], i)
    box.setAttribute('color', new R.Attribute(opacity, 4))
    green.vertexColors = true
    green.transparent = true
    green.depthWrite = false
    green.needsUpdate = true
    await same(321, 211, 'vertex alpha')
    const tile = R.box()
    tile.clearGroups()
    tile.addGroup(0, 18, 0)
    tile.addGroup(18, 18, 1)
    const patch = new R.Mesh(tile, [red, green])
    patch.rotation.set(-0.6, 0.2, 0.1)
    patch.position.z = 2
    world.add(patch)
    await same(295, 215, 'material groups')
    world.overrideMaterial = red
    await same(295, 215, 'override material')
    world.overrideMaterial = null
    green.blending = 'add'
    green.depthTest = false
    await same(305, 217, 'add without depth test')
    green.blending = 'multiply'
    await same(305, 217, 'multiply')
    green.colorWrite = false
    await same(305, 217, 'color mask')
    check(
      device.backend === backend,
      'Unexpected fallback after PBR maps: ' + device.fallbackReason,
    )
    patch.removeFromParent()
    tile.dispose()
    green.colorWrite = true
    green.blending = 'alpha'
    green.depthTest = true
    for (const t of [normal, packed, glow, alpha]) t.dispose()
    for (const key of ['map', 'emissiveMap', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap'])
      brass[key] = null
    red.alphaMap = null
    brass.needsUpdate = red.needsUpdate = true
    batch.group.children[0].onBeforeRender = () => {}
    await same(256, 192, 'WebGL hook fallback')
    check(device.backend === 'webgl2', 'back end after unsupported draw')
    check(
      backend === 'webgpu' ? changes === 1 && old !== device.canvas : changes === 0,
      'canvas migration',
    )
    const reason = device.fallbackReason
    batch.dispose()
    const timings = profile.summary()
    check(
      timings.cpu?.count === images.length * 2,
      'one CPU sample per draw, even across migration',
    )
    check(timings.main.count === timings.cpu.count, 'missing main pass')
    if (backend === 'webgpu')
      check(timings.submit?.count === (images.length - 1) * 2, 'WebGPU pass count')
    return { backend, software, reason, changes, images, timings }
  } finally {
    for (const r of [gl, device]) {
      r.dispose()
      r.dispose()
    }
    check(host.children.length === 0, 'surfaces after disposal')
    host.remove()
    for (const obj of [box, sphere, red, green, brass]) obj.dispose()
  }
}

window.checkShadows = async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const world = new R.Scene(),
    cam = new R.Orthographic(-4, 4, 4, -4, 0.1, 50)
  cam.position.set(0, 8, 0.01)
  cam.lookAt(0, 0, 0)
  const plane = new R.Mesh(R.plane(8, 8), new R.Diffuse())
  plane.rotation.x = -Math.PI / 2
  plane.receiveShadow = true
  const block = new R.Mesh(R.box(1.4, 1.4, 1.4), new R.Diffuse({ color: 0xe88723 }))
  block.castShadow = true
  block.position.y = 1.22
  const light = new R.Sun(0xfff8ee, 3.2)
  light.position.set(4, 7, 3)
  light.castShadow = true
  light.shadow.bias = -0.0002
  const cc = new R.Ambient(0x99c4e6, 0.8)
  world.add(plane, block, light, cc)
  const rows = []
  for (const mode of ['webgl2', 'auto']) {
    const profile = new R.FrameProfiler()
    const v = await openRenderer(host, { backend: mode, antialias: true, shadows: true, profile })
    try {
      v.setSize(244, 244)
      light.shadow.mapSize.set(512, 512)
      block.castShadow = true
      const st = v.render(world, cam)
      check(st.shadowCalls === 1 && st.shadowTriangles === 12, 'shadow counts')
      const dark = await v.capture(world, cam)
      block.castShadow = false
      const bright = await v.capture(world, cam)
      let shaded = 0
      for (let i = 0; i < dark.pixels.length; i += 4)
        if (bright.pixels[i] > dark.pixels[i] + 40) shaded++
      check(shaded > 600 && shaded < 6000, 'shadow did not change pixels ' + shaded)
      block.castShadow = true
      light.shadow.mapSize.set(256, 128)
      light.position.set(-3, 6, -3)
      v.setSize(287, 209)
      const changed = await v.capture(world, cam)
      check(changed.pixels.length === 287 * 209 * 4, 'size after resize')
      const timings = profile.summary()
      check(timings.shadows.count === 4, 'one timing for each shadow pass')
      rows.push({ backend: v.backend, shaded, timings })
      light.position.set(4, 7, 3)
    } finally {
      v.dispose()
    }
  }
  for (const m of [plane, block]) {
    m.geometry.dispose()
    m.material.dispose()
  }
  light.shadow.dispose()
  host.remove()
  return rows
}
window.checkDepth = async () => {
  if (!navigator.gpu) return null
  const host = document.body.appendChild(document.createElement('div'))
  const v = await openRenderer(host)
  try {
    if (v.backend !== 'webgpu') return null
    const scene = new R.Scene(),
      camera = new R.Perspective(60, 1, 0.01, 100000)
    const g = R.plane(600, 600)
    const front = new R.Mesh(g, new R.Flat({ color: 0xe82913 }))
    const back = new R.Mesh(g, new R.Flat({ color: 0x08ee51 }))
    front.position.z = -1000
    back.position.z = -1000.05
    back.renderOrder = 1
    scene.add(front, back)
    v.setSize(32, 32)
    const { pixels } = await v.capture(scene, camera)
    const centre = (16 * 32 + 16) * 4
    check(pixels[centre] > 192 && pixels[centre + 1] < 80, 'lost distant depth precision')
    return [...pixels.slice(centre, centre + 3)]
  } finally {
    v.dispose()
    host.remove()
  }
}

import { bakeLightmap } from '@veyra-lang/engine/lightmap'
window.checkBaked = async () => {
  const indices = [0, 2, 1, 0, 3, 2]
  const receiver = {
    positions: [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1],
    indices,
    uv: [0, 0, 1, 0, 1, 1, 0, 1],
  }
  const wall = {
    positions: [-1, 0, -1, -1, 0, 1, -1, 2, 1, -1, 2, -1],
    indices,
    color: [1, 0.1, 0.01],
  }
  const roof = {
    positions: [-0.4, 0.6, -0.6, 0.6, 0.6, -0.6, 0.6, 0.6, 0.6, -0.4, 0.6, 0.6],
    indices,
    color: [0, 0, 0],
  }
  const host = document.body.appendChild(document.createElement('div'))
  const view = await openRenderer(host)
  const geometry = new R.Geometry(receiver),
    mat = new R.Flat({ color: 0xffffff, side: 'both' })
  const scene = new R.Scene(),
    camera = new R.Orthographic(-1, 1, 1, -1, 0.05, 10)
  camera.position.y = 3
  camera.up.set(0, 0, -1)
  camera.lookAt(0, 0, 0)
  scene.add(new R.Mesh(geometry, mat))
  view.setSize(32, 32)
  const results = []
  try {
    for (const bounces of [0, 1]) {
      const sample = bakeLightmap({
        surfaces: [receiver, wall, roof],
        width: 32,
        height: 32,
        samples: 64,
        bounces,
        sky: [0, 0, 0],
        direction: [0.5, 1, 0],
      })
      mat.map = sample.texture
      const { pixels } = await view.capture(scene, camera)
      let peak = 0
      for (let i = 0; i < pixels.length; i++)
        peak = Math.max(peak, Math.abs(pixels[i] - sample.texture.data[i]))
      const at = (16 * 32 + 6) * 4
      const rgb = [...pixels.slice(at, at + 3)]
      check(
        bounces === 0 ? rgb.every(x => x === 0) : rgb[0] > 90 && rgb[1] < 50 && rgb[2] < 15,
        'lightmap colour ' + rgb,
      )
      check(peak <= 1, 'lightmap readback ' + peak)
      results.push({
        backend: view.backend,
        covered: sample.covered,
        rays: sample.rays,
        bounces,
        rgb,
        peak,
      })
      sample.texture.dispose()
    }
  } finally {
    view.dispose()
    geometry.dispose()
    mat.dispose()
    host.remove()
  }
  return results
}
