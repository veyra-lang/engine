import * as R from '@veyra-lang/engine/render'

// Only changed row sets are streamed. A static view never uploads the same
// transform twice. All groups here share the untransformed course frame.
export function visibility(group, vm) {
  const { object, shown } = vm.a
  const centre = new R.Vec3(),
    size = new R.Vec3(),
    m = new R.Mat4()
  let cursor = 0
  const rows = group.children.map(node => {
    const first = cursor
    const source = node.instanceMatrix.array.slice()
    const colors = node.instanceColor.array.slice()
    const ball = node.geometry.boundingSphere ?? node.geometry.computeBoundingSphere()
    if (first + node.capacity > object.r.length) throw Error('Course prop budget exceeded')
    for (let i = 0; i < node.capacity; i++) {
      node.getMatrixAt(i, m)
      centre.copy(ball.center).applyMatrix4(m)
      size.setFromMatrixScale(m)
      object.x[cursor] = centre.x
      object.y[cursor] = centre.y
      object.z[cursor] = centre.z
      object.r[cursor] = ball.radius * Math.max(size.x, size.y, size.z)
      cursor++
    }
    const last = cursor
    const previous = new Int32Array(last - first).fill(-1)
    node.instanceMatrix.setUsage(R.StreamDrawUsage)
    node.instanceColor.setUsage(R.StreamDrawUsage)
    return { node, first, last, source, colors, previous }
  })
  function draw(camera, quality, far) {
    const c = camera.matrixWorld.elements
    const slope = Math.tan((camera.fov * Math.PI) / 360)
    const threshold =
      ([1.49, 2.4, 3.8, 5.1, 6.8, 8.4][quality.pressure] * slope) / Math.max(1, quality.height)
    vm.e.eye(
      c[12],
      c[13],
      c[14],
      c[0],
      c[1],
      c[2],
      c[4],
      c[5],
      c[6],
      c[8],
      c[9],
      c[10],
      camera.aspect,
      slope,
      far,
      threshold,
    )
    for (const { node, first, last, previous, source, colors } of rows) {
      const n = vm.e.visibleRows(first, last, node.castShadow && quality.shadows !== 'off')
      node.visible = n > 0
      node.count = n
      const m = node.instanceMatrix.array,
        t = node.instanceColor.array
      let dirty = false
      for (let i = 0; i < n; i++) {
        const j = shown.id[i]
        if (previous[i] === j) continue
        previous[i] = j
        dirty = true
        for (let k = 0; k < 16; k++) m[i * 16 + k] = source[j * 16 + k]
        for (let k = 0; k < 3; k++) t[i * 3 + k] = colors[j * 3 + k]
      }
      if (dirty) node.instanceMatrix.needsUpdate = node.instanceColor.needsUpdate = true
    }
  }
  return { draw, capacity: cursor }
}
