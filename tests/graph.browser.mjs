import * as R from '@veyra-lang/engine/render'

export function verifyGraph() {
  const renderer = new R.Renderer({ canvas: document.createElement('canvas') })
  const gl = renderer.getContext(),
    scene = new R.Scene(),
    camera = new R.Orthographic(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 1
  const vertexShader = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'
  const first = new R.Program({
    vertexShader,
    fragmentShader: `
 void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    gl_FragColor=vec4(float(p.x%256),float(p.y%256),float((p.x+p.y)%256),255.)/255.;
 }`,
  })
  const source = { value: null }
  const next = new R.Program({
    vertexShader,
    uniforms: { previous: source },
    fragmentShader: `
 uniform highp sampler2D previous;
 void main(){
    ivec2 p=ivec2(gl_FragCoord.xy);
    ivec2 s=textureSize(previous,0);
    gl_FragColor=texelFetch(previous,(p+ivec2(2,3))%s,0).gbra;
 }`,
  })
  const mesh = new R.Mesh(R.plane(2, 2), first)
  scene.add(mesh)
  const count = 8
  const passes = Array.from({ length: count + 1 }, (_, i) => ({
    name: i === count ? 'present' : 'stage' + i,
    ...(i === count ? {} : { target: { depth: false, filter: 'nearest' } }),
    reads: i ? ['stage' + (i - 1)] : [],
    draw: ({ textures, output, data }) => {
      if (data === i) throw Error('deliberate abort')
      mesh.material = i ? next : first
      source.value = i ? textures['stage' + (i - 1)] : null
      if (source.value && source.value.owner === output) throw Error('read/write feedback')
      renderer.render(scene, camera)
    },
  }))
  passes.push({
    name: 'discarded',
    draw: () => {
      throw Error('unused pass ran')
    },
  })
  const graph = new R.RenderGraph(passes.reverse())
  const results = []
  try {
    for (const [w, h] of [
      [96, 48],
      [501, 257],
      [512, 384],
      [96, 48],
    ]) {
      renderer.setSize(w, h)
      graph.render(renderer)
      let failed = false
      try {
        graph.render(renderer, 4)
      } catch (e) {
        failed = e.message === 'deliberate abort'
      }
      if (!failed || renderer.getRenderTarget() !== null) throw Error('failure recovery')
      graph.render(renderer)
      const rgba = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
      if (gl.getError() !== gl.NO_ERROR) throw Error('render graph rejected')
      let bad = 0
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = 4 * (x + y * w)
          const u = (x + count * 2) % w,
            v = (y + count * 3) % h
          if (
            rgba[i] !== (u + v) % 256 ||
            rgba[i + 1] !== u % 256 ||
            rgba[i + 2] !== v % 256 ||
            rgba[i + 3] !== 255
          )
            bad++
        }
      const { targets, separateBytes, bytes } = graph.describe(w, h)
      const active = renderer.info.memory.targets
      if (bad || active !== targets || targets !== 2 || separateBytes !== bytes * 4)
        throw Error('graph mismatches ' + bad + ' pixels, ' + active + ' targets')
      results.push({ w, h, bad, active, bytes, separateBytes })
    }
    graph.dispose()
    if (renderer.info.memory.targets !== 0 || renderer.info.memory.textures !== 0)
      throw Error('retained targets')
    // An offscreen pass without a depth buffer must bypass wall rejection.
    const flat = new R.Target(64, 64, { depthBuffer: false }),
      wall = new R.Mesh(R.box(1, 1, 0.1)),
      behind = new R.Mesh(R.box(0.1, 0.1, 0.1))
    wall.position.z = 0.35
    scene.clear()
    scene.add(wall, behind)
    const culler = (scene.occlusion = new R.OcclusionCuller().add(wall))
    renderer.setRenderTarget(flat)
    renderer.render(scene, camera)
    if (culler.culled !== 0 || renderer.info.render.calls !== 2) throw Error('depthless culling')
    renderer.setRenderTarget(null)
    renderer.render(scene, camera)
    if (culler.culled !== 1 || renderer.info.render.calls !== 1) throw Error('depth culling')
    flat.dispose()
    for (const n of [wall, behind]) {
      n.geometry.dispose()
      n.material.dispose()
    }
    return results
  } finally {
    graph.dispose()
    mesh.geometry.dispose()
    first.dispose()
    next.dispose()
    renderer.dispose()
  }
}
