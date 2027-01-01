import * as pc from 'playcanvas'
export async function setup(canvas, batches, packed, updates) {
  const device = await pc.createGraphicsDevice(canvas, {
    deviceTypes: [pc.DEVICETYPE_WEBGL2],
    antialias: false,
    preserveDrawingBuffer: true,
  })
  const options = new pc.AppOptions()
  options.graphicsDevice = device
  options.componentSystems = [pc.RenderComponentSystem, pc.CameraComponentSystem]
  const app = new pc.AppBase(canvas)
  app.init(options)
  const view = new pc.Entity('camera')
  view.addComponent('camera', {
    nearClip: 0.1,
    farClip: 100,
    projection: pc.PROJECTION_ORTHOGRAPHIC,
    orthoHeight: 32,
    clearColor: new pc.Color(0, 0, 0, 1),
  })
  view.setPosition(0, 0, 32)
  app.root.addChild(view)
  function component(m) {
    const node = new pc.Entity()
    node.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false })
    node.render.material = m
    app.root.addChild(node)
    return node
  }
  for (const { rgb, matrices } of batches) {
    const material = new pc.StandardMaterial()
    material.useLighting = false
    material.useSkybox = false
    material.emissive.set((rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255)
    material.diffuse.set(0, 0, 0)
    material.update()
    if (packed) {
      const vb = new pc.VertexBuffer(
        device,
        pc.VertexFormat.getDefaultInstancingFormat(device),
        matrices.length / 16,
        { data: matrices, usage: updates ? pc.BUFFER_DYNAMIC : pc.BUFFER_STATIC },
      )
      component(material).render.meshInstances[0].setInstancing(vb, false)
      updates?.push(() => vb.setData(matrices))
    } else
      for (let i = 0; i < matrices.length; i += 16) {
        const node = component(material)
        node.setLocalScale(0.75, 0.75, 0.75)
        node.setLocalPosition(matrices[i + 12], matrices[i + 13], 0)
      }
  }
  return () => app.render()
}
