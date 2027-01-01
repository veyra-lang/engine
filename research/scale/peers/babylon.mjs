import {
  Engine,
  Scene,
  Vector3,
  Color3,
  Color4,
  FreeCamera,
  Camera,
  MeshBuilder,
  StandardMaterial,
} from '@babylonjs/core'
export async function setup(canvas, batches, packed, updates) {
  const engine = new Engine(canvas, false, { preserveDrawingBuffer: true, stencil: false })
  engine.setSize(512, 512)
  const scene = new Scene(engine)
  scene.useRightHandedSystem = true
  scene.clearColor = new Color4(0, 0, 0, 1)
  const camera = new FreeCamera('view', new Vector3(0, 0, 32), scene)
  camera.setTarget(Vector3.Zero())
  camera.minZ = 0.1
  camera.maxZ = 100
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA
  camera.orthoTop = camera.orthoRight = 32
  camera.orthoLeft = camera.orthoBottom = -32
  for (const { rgb, matrices } of batches) {
    const m = new StandardMaterial('color', scene)
    m.disableLighting = true
    m.emissiveColor = Color3.FromInts(rgb >> 16, (rgb >> 8) & 255, rgb & 255)
    const mesh = MeshBuilder.CreateBox('unit', { size: 1 }, scene)
    mesh.material = m
    if (packed) {
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, !updates)
      if (updates) {
        mesh.alwaysSelectAsActiveMesh = true
        updates.push(() => mesh.thinInstanceBufferUpdated('matrix'))
      }
    } else
      for (let i = 0; i < matrices.length; i += 16) {
        const box = i ? mesh.clone('tile') : mesh
        box.scaling.set(0.75, 0.75, 0.75)
        box.position.set(matrices[i + 12], matrices[i + 13], 0)
        box.freezeWorldMatrix()
      }
  }
  await scene.whenReadyAsync()
  return () => scene.render()
}
