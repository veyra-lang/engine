import * as R from '@veyra-lang/engine/render'
export async function setup(canvas, batches, packed, updates) {
  const view = new R.Renderer({ canvas, antialias: false, preserveDrawingBuffer: true })
  view.setSize(512, 512, false)
  const scene = new R.Scene(),
    camera = new R.Orthographic(-32, 32, 32, -32, 0.1, 100)
  camera.position.z = 32
  const geometry = R.box()
  for (const { rgb, matrices } of batches) {
    const paint = new R.Flat({ color: rgb })
    if (packed) {
      const mesh = new R.Instances(geometry, paint, matrices.length / 16)
      mesh.instanceMatrix.array.set(matrices)
      mesh.instanceMatrix.needsUpdate = true
      updates?.push(() => {
        mesh.instanceMatrix.array.set(matrices)
        mesh.instanceMatrix.needsUpdate = true
        mesh.boundingSphere = null
      })
      scene.add(mesh)
    } else
      for (let i = 0; i < matrices.length; i += 16) {
        const mesh = new R.Mesh(geometry, paint)
        mesh.matrixAutoUpdate = false
        mesh.matrix.fromArray(matrices, i)
        scene.add(mesh)
      }
  }
  return () => view.render(scene, camera)
}
