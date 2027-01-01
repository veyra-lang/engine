// Explicit imports keep the optional offline probe independent of the
// complete Babylon.js barrel. Register support for thin instancing.
export { Engine } from '@babylonjs/core/Engines/engine.js'
export { Scene } from '@babylonjs/core/scene.js'
export { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
export { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
export { Camera } from '@babylonjs/core/Cameras/camera.js'
export { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
export { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import '@babylonjs/core/Meshes/thinInstanceMesh.js'
export const MeshBuilder = { CreateBox }
