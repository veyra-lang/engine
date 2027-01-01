import { Mat4, Vec3 } from './math.mjs'

// Like the GL renderer, use the first visible sun that casts a shadow.
// Depth has its own frustum. A caster outside the eye frustum can matter.
export class SunMap {
  constructor(device) {
    this.device = device
    this.layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      ],
    })
    this.sampler = device.createSampler({
      compare: 'less-equal',
      minFilter: 'linear',
      magFilter: 'linear',
    })
    this.pose = new Mat4()
    this.target = new Vec3()
  }
  resize(w, h) {
    const limit = this.device.limits.maxTextureDimension2D
    const width = Math.max(1, Math.min(w, limit)),
      height = Math.max(1, Math.min(h, limit))
    if (this.texture?.width === width && this.texture.height === height) return
    this.dispose()
    this.texture = this.device.createTexture({
      size: [width, height],
      format: 'depth24plus',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    })
    this.view = this.texture.createView()
    this.group = this.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: this.sampler },
        { binding: 1, resource: this.view },
      ],
    })
  }
  prepare(sun, data) {
    if (!sun) {
      this.resize(1, 1)
      return
    }
    const { camera, mapSize, radius, bias, normalBias } = sun.shadow
    this.resize(mapSize.x, mapSize.y)
    camera.position.setFromMatrixPosition(sun.matrixWorld)
    camera.lookAt(sun.target.getWorldPosition(this.target))
    camera.updateProjectionMatrix()
    camera.updateWorldMatrix(true, false)
    this.pose.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    data.set(this.pose.elements, 148)
    data[164] = radius / this.texture.width
    data[165] = radius / this.texture.height
    data[166] = normalBias
    data[167] = bias
    data[35] = 1
  }
  dispose() {
    this.texture?.destroy()
  }
}
