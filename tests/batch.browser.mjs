import * as R from '@veyra-lang/engine/render'

function scene(side) {
  const span = side / 2
  const camera = new R.Orthographic(-span, span, span, -span, 0.1, 100)
  camera.position.z = 20
  const full = new R.Group()
  const g = R.box(0.78, 0.78, 0.5)
  const palette = [0x0f8c87, 0xe99f33, 0x39477d, 0xc94d58].map(color => new R.Flat({ color }))
  for (let z = 0; z < side; z++)
    for (let x = 0; x < side; x++) {
      const node = new R.Mesh(g, palette[(x + z * 3) % palette.length])
      node.position.set(x - span + 0.5, z - span + 0.5, -(x % 7) * 0.1)
      node.rotation.y = 0.2 * (z % 3)
      if (x % 8 === 0) node.scale.x = -1
      full.add(node)
    }
  return { camera, full, g, palette }
}
window.testBatch = (side = 64, n = 11) => {
  const { camera, full, g, palette } = scene(side)
  const renderer = new R.Renderer({ canvas: document.createElement('canvas'), antialias: false })
  renderer.setSize(512, 512, false)
  renderer.setClearColor(0x15151c)
  const gl = renderer.getContext()
  const start = performance.now()
  const batch = R.batchMeshes(full)
  const build = performance.now() - start
  const measure = (root, fullFrame = false) => {
    const pixels = new Uint8Array(fullFrame ? 512 * 512 * 4 : 4)
    const t = performance.now()
    renderer.render(root, camera)
    const issued = performance.now()
    const width = fullFrame ? 512 : 1
    gl.readPixels(0, 0, width, width, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    const completed = performance.now()
    if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error')
    const { calls, triangles } = renderer.info.render
    return {
      cpu: issued - t,
      sync: completed - t,
      calls,
      triangles,
      ...(fullFrame ? { pixels } : {}),
    }
  }
  const check = () => {
    const a = measure(full, true),
      b = measure(batch.group, true)
    let covered = 0,
      delta = 0
    for (let i = 0; i < a.pixels.length; i += 4) {
      if (a.pixels[i] !== 0x15) covered++
      if (
        a.pixels[i] !== b.pixels[i] ||
        a.pixels[i + 1] !== b.pixels[i + 1] ||
        a.pixels[i + 2] !== b.pixels[i + 2] ||
        a.pixels[i + 3] !== b.pixels[i + 3]
      )
        delta++
    }
    if (!covered || delta || a.triangles !== b.triangles)
      throw Error('Batch readback: ' + JSON.stringify([covered, delta, a.triangles, b.triangles]))
    return { covered, delta, triangles: a.triangles, before: a.calls, after: b.calls }
  }
  const from = check()
  const frames = []
  for (let i = 0; i < n + 3; i++) {
    camera.position.x = ((i % 3) - 1) * 0.02
    const a = i % 2 ? measure(full) : measure(batch.group)
    const b = i % 2 ? measure(batch.group) : measure(full)
    if (i >= 3) frames.push(i % 2 ? [a, b] : [b, a])
  }
  camera.position.x = 0
  full.children[0].position.x += 0.25
  full.children[12].visible = false
  full.children[24].material = palette[3]
  batch.rebuild()
  const afterEdit = check()
  const tape = measure(batch.group, true).pixels
  const stats = batch.stats
  const beforeDispose = renderer.info.memory.buffers
  batch.dispose()
  const afterDispose = renderer.info.memory.buffers
  if (beforeDispose - afterDispose !== stats.batches)
    throw Error('Retained instance buffers after disposal')
  if (measure(full).calls !== side * side - 1) throw Error('Lost original meshes')
  g.dispose()
  for (const m of palette) m.dispose()
  renderer.dispose()
  if (renderer.info.memory.buffers !== 0) throw Error('Retained WebGL buffers')
  return {
    side,
    build,
    from,
    afterEdit,
    stats,
    beforeDispose,
    afterDispose,
    frames,
    checksum: tape.reduce((a, b) => a + b, 0),
  }
}
