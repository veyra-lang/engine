export const choices = [
  ['bay', 0, 2.82, 0, -0.11, 0.42, 32.5],
  ['tower', 6.3, 6.38, -0.55, 0.45, 0.29, 20],
  ['boat', 0, 1.05, 0, 0.28, 0.32, 12],
  ['map', 0, 0, -1, 0, 1.47, 40],
]

export function aim(camera, scene, cx, y, cz, yaw, pitch, distance) {
  camera.position.set(
    cx + distance * Math.sin(yaw) * Math.cos(pitch),
    y + distance * Math.sin(pitch),
    cz + distance * Math.cos(yaw) * Math.cos(pitch),
  )
  camera.lookAt(cx, y, cz)
  camera.near = distance * 0.085
  camera.updateProjectionMatrix()
  scene.fog.near = distance + 4
  scene.fog.far = distance + 41
}
