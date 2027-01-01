import * as R from '@veyra-lang/engine/render'
import { createSurfaceMaterial, materialNodes } from '@veyra-lang/engine/material'
import { openRenderer } from '@veyra-lang/engine/render/device'
import { recipes } from '../examples/maker/presets.mjs'

const check = (yes, message) => {
  if (!yes) throw Error(message)
}
window.checkMaterials = async () => {
  const tests = recipes.map(r => r.graph)
  tests.push({
    version: 1,
    nodes: [
      { type: 'gradient', id: 'g', values: { angle: -33 } },
      { type: 'value', id: 'v', values: { amount: 0.27 } },
      { type: 'invert', id: 'i', inputs: { source: 'g' } },
      { type: 'product', id: 'p', inputs: { a: 'g', b: 'v' } },
      { type: 'add', id: 'a', inputs: { a: 'i', b: 'p' } },
      { type: 'mix', id: 'r', inputs: { mask: 'a' } },
      {
        type: 'surface',
        id: 's',
        inputs: { color: 'r', roughness: 'p', metalness: 'v', height: 'g' },
      },
    ],
  })
  const host = document.createElement('div')
  document.body.append(host)
  const gl = await openRenderer(host, {
    backend: 'webgl2',
    background: 0x183043,
    shadows: true,
    antialias: false,
  })
  const gpu = await openRenderer(host, { background: 0x183043, shadows: true, antialias: false })
  const backend = gpu.backend
  const w = 256,
    h = 192
  gl.setSize(w, h)
  gpu.setSize(w, h)
  const world = new R.Scene(),
    camera = new R.Orthographic(-2.2, 2.2, 1.65, -1.65, 0.1, 50)
  const sun = new R.Sun(0xfff1db, 2)
  sun.position.set(-3, 5, 3)
  sun.castShadow = true
  camera.position.z = 5
  const sphere = R.sphere(0.88, 64, 44)
  const left = new R.Mesh(sphere, new R.Standard())
  const right = new R.Mesh(sphere, new R.Standard())
  left.position.x = -0.99
  right.position.x = 0.99
  left.castShadow = true
  right.receiveShadow = true
  world.add(left, right, sun, sun.target, new R.Hemisphere(0xffffff, 0xcde9ff, 2))
  const stats = []
  const all = new Set()
  let previous = null
  try {
    for (let i = 0; i < tests.length; i++) {
      const graph = tests[i],
        a = createSurfaceMaterial(graph),
        b = createSurfaceMaterial(graph)
      const inputs = graph.nodes.filter(n => a.active.includes(n.id))
      inputs.forEach(n => all.add(n.type))
      const col = inputs.find(n => n.type === 'color')
      left.material = a.material
      right.material = b.material
      const update = () => {
        if (col) b.update(col.id, { hex: '#e01190' })
        else b.update('v', { amount: 0.8 })
      }
      for (let state = 0; state < 2; state++) {
        if (state) update()
        const first = await gl.capture(world, camera),
          second = await gpu.capture(world, camera)
        const A = first.pixels,
          B = second.pixels
        let diff = 0,
          max = 0,
          off = 0,
          drawn = 0,
          changed = 0
        for (let j = 0; j < A.length; j += 4) {
          const d = Math.max(...[0, 1, 2].map(k => Math.abs(A[j + k] - B[j + k])))
          diff += d
          if (d > 3) off++
          max = Math.max(max, d)
          if (A[j] !== 24) drawn++
          if (state && previous[j] !== B[j]) {
            check((j / 4) % w >= w / 2, 'unrelated instance changed')
            changed++
          }
        }
        previous = B
        const sample = { graph: i, state, drawn, mean: diff / w / h, max, off, changed }
        stats.push(sample)
        check(gpu.backend === backend, 'graph unexpectedly switched renderer ' + gpu.fallbackReason)
        check(
          drawn > 14000 && (!state || changed > 250) && sample.mean < 0.5 && off < 180,
          JSON.stringify(sample),
        )
      }
      a.dispose()
      b.dispose()
    }
    check(all.size === Object.keys(materialNodes).length, 'missed a material operation')
    return { backend, operations: all.size, stats }
  } finally {
    gl.dispose()
    gpu.dispose()
    sphere.dispose()
    host.remove()
  }
}
