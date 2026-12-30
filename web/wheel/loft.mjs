import * as R from '@veyra-lang/engine/render'
import { cast } from './cast.mjs'

// This grid resolves the webbing between the curled digits without joining
// diagonally opposite cells along a single non-manifold edge.
export function pawGeometry(vm, hand, simple = false) {
  vm.e.mouldPaw(hand, simple ? (hand ? 17 : 18) : hand ? 40 : 34)
  return cast(vm)
}

// The mesh reads the columns of tubeLimbs and tubeTail in place.
export function loft(root, vm, material, tail = false) {
  const { a, e, s } = vm
  const positions = tail ? a.tailAt : a.limbAt
  e.mouldTube(tail)
  const geo = new R.Geometry({
    positions,
    colors: tail ? a.tailTone : a.limbTone,
    indices: new Uint16Array(a.castOrder.subarray(0, s.castCorners)),
    uv: tail ? new Float32Array((positions.length / 3) * 2) : a.limbUV,
    normals: new Float32Array(positions.length),
  })
  geo.attributes.position.setUsage(R.StreamDrawUsage)
  geo.attributes.normal.setUsage(R.StreamDrawUsage)
  const mesh = new R.Mesh(geo, material)
  mesh.name = tail ? 'Mimo • tapering tail' : 'Mimo • knitted sleeves and legs'
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  let variant = -1
  function update() {
    if (!tail && s.coatStyle !== variant) {
      variant = s.coatStyle
      e.dyeLimbs()
      geo.attributes.color.needsUpdate = geo.attributes.uv.needsUpdate = true
    }
    if (tail) e.tubeTail()
    else e.tubeLimbs()
    geo.attributes.position.needsUpdate = true
    geo.computeVertexNormals()
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.removeFromParent()
      geo.dispose()
    },
  }
}
