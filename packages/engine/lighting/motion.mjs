import {
  Scene,
  RGB,
  Mesh,
  Instances,
  InstanceBuffer,
  FloatAttribute,
  StreamDrawUsage,
  Geometry,
  Mat4,
  Program,
} from '../render/index.mjs'
import { movementVertex, movementFragment } from './passes.mjs'

// Keep temporal attributes on private geometry. The colour pass borrows
// none of them. The motion pass only borrows current positions, indices,
// and instance transforms. Neither pass overwrites the other pass's VAO.
export function motionLayer(sourceScene, budget) {
  const scene = new Scene(),
    tracked = new Map(),
    tmp = new RGB()
  let bytes = 0
  function drop(object) {
    const entry = tracked.get(object)
    if (!entry) return
    object.unlisten(drop)
    const { proxy, positions, matrices, owned } = entry
    scene.remove(proxy)
    proxy.dispose()
    proxy.material.dispose()
    if (owned) proxy.geometry.dispose()
    positions?.dispose()
    matrices?.dispose()
    bytes -= entry.bytes
    tracked.delete(object)
  }
  function add({ object, vertices, instanced, size }) {
    const previous = new Mat4()
    const owned = vertices || instanced
    const data = owned ? new Geometry() : object.geometry
    const material = new Program({
      uniforms: {
        previous: { value: previous },
        vyDepth: { value: null },
        strength: { value: 1 },
        oldCount: { value: 0 },
      },
      defines: {
        ...(vertices ? { HISTORY_VERTICES: 1 } : {}),
        ...(instanced ? { HISTORY_INSTANCES: 1 } : {}),
      },
      vertexShader: movementVertex,
      fragmentShader: movementFragment,
      depthWrite: false,
      depthTest: false,
      side: 'both',
    })
    const proxy = new Mesh(data, material)
    proxy.matrixAutoUpdate = false
    const entry = { proxy, previous, owned, bytes: size, captured: false }
    if (instanced) {
      const old = new InstanceBuffer(new Float32Array(object.capacity * 16), 16).setUsage(
        StreamDrawUsage,
      )
      for (let i = 0; i < 4; i++) data.setAttribute('oldColumn' + i, old.field(4, i * 4))
      entry.matrices = old
      proxy.instanceMatrix = object.instanceMatrix
      proxy.count = object.count
      proxy.frustumCulled = false
    }
    if (vertices) {
      entry.positions = new FloatAttribute(
        new Float32Array(object.geometry.attributes.position.count * 3),
        3,
      ).setUsage(StreamDrawUsage)
      data.setAttribute('oldPosition', entry.positions)
    }
    scene.add(proxy)
    tracked.set(object, entry)
    object.listen(drop)
    bytes += size
  }
  function track(root, { vertices = false } = {}) {
    if (typeof root?.traverse !== 'function' || typeof vertices !== 'boolean')
      throw TypeError('Expected a mesh or group and a boolean vertex flag.')
    let required = bytes
    const list = []
    root.traverse(object => {
      if (!(object instanceof Mesh) || object.mode !== 4 || tracked.has(object)) return
      const attr = object.geometry.attributes.position
      const instanced = object instanceof Instances
      if (
        vertices &&
        (!attr ||
          attr.itemSize !== 3 ||
          attr.stride !== 3 ||
          attr.normalized ||
          !(attr.array instanceof Float32Array))
      )
        throw TypeError('Use tightly packed Float32 positions for vertex motion.')
      const size = (instanced ? object.capacity * 64 : 0) + (vertices ? attr.count * 12 : 0)
      required += size
      if (required > budget) throw RangeError('Motion history exceeds its byte budget.')
      list.push({ object, vertices, instanced, size })
    })
    for (const row of list) add(row)
  }
  function inScene(o) {
    if (!o.visible || o.mode !== 4 || o.material?.visible === false || !sourceScene.visible)
      return false
    let parent = o.parent
    while (parent && parent !== sourceScene && parent.visible) parent = parent.parent
    return parent === sourceScene
  }
  function capture(matrix) {
    for (const [o, e] of tracked) {
      if (!inScene(o)) {
        e.captured = false
        continue
      }
      e.previous.multiplyMatrices(matrix, o.matrixWorld)
      if (e.matrices) {
        e.matrices.array.set(o.instanceMatrix.array.subarray(0, o.count * 16))
        e.matrices.needsUpdate = true
        e.proxy.material.uniforms.oldCount.value = o.count
      }
      if (e.positions) {
        const current = o.geometry.attributes.position
        if (
          !current ||
          current.itemSize !== 3 ||
          current.normalized ||
          current.stride !== 3 ||
          current.count !== e.positions.count ||
          current.array.length !== e.positions.array.length ||
          !(current.array instanceof Float32Array)
        ) {
          drop(o)
          continue
        }
        e.positions.array.set(current.array)
        e.positions.needsUpdate = true
        e.topology = o.geometry.index
        e.indexVersion = e.topology?.version
      }
      e.captured = true
    }
  }
  function render(renderer, camera, depth, target, strength) {
    if (!tracked.size) return false
    let draw = false
    for (const [o, e] of tracked) {
      const { proxy, positions, matrices } = e
      proxy.visible = false
      if (!e.captured || !inScene(o) || !o.layers.test(camera.layers)) continue
      const current = o.geometry
      if (
        positions &&
        (positions.count !== current.attributes.position?.count ||
          current.index !== e.topology ||
          current.index?.version !== e.indexVersion)
      )
        continue
      if (matrices) {
        if (!o.count) continue
        proxy.instanceMatrix = o.instanceMatrix
        proxy.count = o.count
      }
      if (!e.owned) proxy.geometry = current
      else {
        const g = proxy.geometry
        if (g.attributes.position !== current.attributes.position)
          g.setAttribute('position', current.attributes.position)
        if (g.index !== current.index) g.setIndex(current.index)
        g.setDrawRange(current.drawRange.start, current.drawRange.count)
      }
      proxy.matrix.copy(o.matrixWorld)
      proxy.material.uniforms.vyDepth.value = depth
      proxy.material.uniforms.strength.value = strength
      proxy.visible = true
      draw = true
    }
    if (!draw) return false
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(tmp)
    try {
      renderer.setRenderTarget(target)
      renderer.setClearColor(0, 0)
      renderer.render(scene, camera)
    } finally {
      renderer.setClearColor(tmp, alpha)
    }
    return true
  }
  return {
    track,
    capture,
    render,
    get bytes() {
      return bytes
    },
    untrack(root) {
      root.traverse(drop)
    },
    dispose() {
      for (const node of tracked.keys()) drop(node)
    },
  }
}
