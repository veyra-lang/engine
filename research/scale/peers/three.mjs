import * as THREE from 'three'
export async function setup(canvas, batches, packed, updates) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
  })
  renderer.setSize(512, 512, false)
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-32, 32, 32, -32, 0.1, 100)
  camera.position.z = 32
  const geometry = new THREE.BoxGeometry()
  for (const { rgb, matrices } of batches) {
    const m = new THREE.MeshBasicMaterial({ color: rgb })
    if (packed) {
      const mesh = new THREE.InstancedMesh(geometry, m, matrices.length / 16)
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
        const mesh = new THREE.Mesh(geometry, m)
        mesh.matrixAutoUpdate = false
        mesh.matrix.fromArray(matrices, i)
        scene.add(mesh)
      }
  }
  return () => renderer.render(scene, camera)
}
