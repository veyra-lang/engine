import * as R from '@veyra-lang/engine/render'
import { createSplatCloud } from '@veyra-lang/engine/splats'
import { openRenderer } from '@veyra-lang/engine/render/device'
window.checkSplats = async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const view = await openRenderer(host)
  const scene = new R.Scene(),
    camera = new R.Orthographic(-1, 1, 1, -1, 0.1, 100)
  const cloud = createSplatCloud({
    positions: [0, 0, 0.2, 0, 0, -0.2],
    rotations: [0, 0, 0, 1, 0, 0, 0, 1],
    colors: [1, 0, 0, 0.5, 0, 1, 0, 0.5],
    scales: [0.24, 0.05, 0.1, 0.24, 0.05, 0.1],
  })
  scene.add(cloud.mesh)
  const single = async cam => {
    const result = view.render(scene, cam)
    const { width, height, pixels } = await view.capture(scene, cam)
    const sample = (x, y) => [...pixels.slice(4 * (x + y * width), 4 * (x + y * width) + 3)]
    const x = width >> 1,
      y = height >> 1
    return {
      center: sample(x, y),
      x: sample(x + 12, y),
      y: sample(x, y + 12),
      sorts: cloud.sorts,
      calls: result.calls,
      triangles: result.triangles,
    }
  }
  try {
    view.setSize(129, 129)
    camera.position.z = 4
    const a = await single(camera)
    camera.position.z = 6
    const b = await single(camera)
    camera.position.z = -4
    camera.lookAt(0, 0, 0)
    const c = await single(camera)
    cloud.mesh.rotation.z = Math.PI / 2
    const d = await single(camera)
    const perspective = new R.Perspective(56, 1, 0.1, 100)
    perspective.position.z = 3
    const wide = await single(perspective)
    view.setSize(257, 257)
    const large = await single(perspective)
    const obstruction = new R.Mesh(R.box(0.55, 0.55, 0.1), new R.Flat({ color: 0x0000ff }))
    obstruction.position.z = 0.7
    scene.add(obstruction)
    const hidden = await single(perspective)
    obstruction.geometry.dispose()
    obstruction.material.dispose()
    return { backend: view.backend, a, b, c, d, wide, large, hidden }
  } finally {
    cloud.dispose()
    view.dispose()
    host.remove()
  }
}
