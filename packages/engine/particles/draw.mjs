import { Mat4 } from '../render/math.mjs'
import { fieldStorage } from '../render/effects.mjs'

// Both backends evaluate the same soft emissive disc. Additive blending
// avoids ordering artefacts. Read the scene depth, never overwrite it.
const wgsl = String.raw`
struct Settings {
  projection:mat4x4f, eye:mat4x4f, low:vec4f, high:vec4f, options:vec4f,
  addr:vec4u, attr:vec4u, motion:vec4u
}
@group(0) @binding(0) var<uniform> conf:Settings;
@group(0) @binding(1) var<storage,read> points:array<f32>;
struct Out {
  @builtin(position) position:vec4f, @location(0) uv:vec2f, @location(1) rgb:vec3f
}
@vertex fn vs(@builtin(vertex_index) corner:u32,@builtin(instance_index) i:u32)->Out{
  let a=conf.addr;
  let p=vec3f(points[a.x+i],points[a.y+i],points[a.z+i]);
  let progress=points[a.w+i]/points[conf.attr.x+i];
  let hue=points[conf.attr.y+i];
  let fade=4.*progress*(1.-progress);
  let uv=vec2f(f32(corner&1u),f32((corner>>1u)&1u))*2.-1.;
  let scale=conf.options.x*(.55+.9*hue);
  var offset=uv*scale;
  if(conf.options.z>0.){
    let m=conf.motion;
    let vel=(conf.eye*vec4f(points[m.x+i],points[m.y+i],points[m.z+i],0.)).xy;
    let len=length(vel);
    if(len>.00001){
      let axis=vel/len;
      let trail=min(conf.options.z*len,scale*14.);
      offset=vec2f(axis.y,-axis.x)*offset.x+axis*(offset.y+trail*(uv.y-1.)*.5);
    }
  }
  let pos=conf.eye*vec4f(p,1.)+vec4f(offset,0.,0.);
  var out:Out;
  out.position=conf.projection*pos;
  out.uv=uv;
  out.rgb=mix(conf.low.rgb,conf.high.rgb,mix(hue,progress,.6))*fade*conf.options.y;
  return out;
}
@fragment fn fs(input:Out)->@location(0) vec4f{
  let w=max(0.,1.-dot(input.uv,input.uv));
  return vec4f(input.rgb*w*w*w,0.);
}
`
const vertex = String.raw`#version 300 es
precision highp float;
layout(location=0) in float x;
layout(location=1) in float y;
layout(location=2) in float z;
layout(location=3) in float age;
layout(location=4) in float life;
layout(location=5) in float hue;
uniform mat4 projection, eye;
uniform vec3 low, high;
layout(location=6) in float vx;
layout(location=7) in float vy;
layout(location=8) in float vz;
uniform vec3 options;
out vec2 uv;
out vec3 rgb;
void main(){
  float progress=age/life;
  float fade=4.*progress*(1.-progress);
  uv=vec2(float(gl_VertexID & 1),float((gl_VertexID>>1)&1))*2.-1.;
  float scale=options.x*(.55+.9*hue);
  vec2 offset=uv*scale;
  if(options.z>0.){
    vec2 velocity=(eye*vec4(vx,vy,vz,0.)).xy;
    float n=length(velocity);
    if(n>.00001){
      vec2 axis=velocity/n;
      float trail=min(options.z*n,scale*14.);
      offset=vec2(axis.y,-axis.x)*offset.x+axis*(offset.y+trail*(uv.y-1.)*.5);
    }
  }
  vec4 pos=eye*vec4(x,y,z,1.)+vec4(offset,0.,0.);
  gl_Position=projection*pos;
  rgb=mix(low,high,mix(hue,progress,.6))*fade*options.y;
}
`
const fragment = String.raw`#version 300 es
precision highp float;
in vec2 uv;
in vec3 rgb;
out vec4 frag;
void main(){
  float w=max(0.,1.-dot(uv,uv));
  frag=vec4(rgb*w*w*w,0.);
}
`
const pipelines = new WeakMap()
function pipeline(surface) {
  const { device, format, depthFormat, samples } = surface
  let entry = pipelines.get(device)
  if (entry) return entry
  const module = device.createShaderModule({ code: wgsl, label: 'Veyra · particles' })
  const add = { srcFactor: 'one', dstFactor: 'one' }
  entry = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    primitive: { topology: 'triangle-strip' },
    multisample: { count: samples },
    depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater-equal' },
    fragment: {
      module,
      entryPoint: 'fs',
      targets: [{ format, blend: { color: add, alpha: add } }],
    },
  })
  pipelines.set(device, entry)
  return entry
}
const columns = ['x', 'y', 'z', 'age', 'life', 'tint', 'vx', 'vy', 'vz']
export function gpuDraw(surface, field, vm) {
  const { device } = surface
  const shader = pipeline(surface)
  const data = new Float32Array(56),
    offsets = new Uint32Array(data.buffer, 44 * 4)
  const buffer = device.createBuffer({
    size: data.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const eye = new Mat4()
  const group = device.createBindGroup({
    layout: shader.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer } },
      { binding: 1, resource: { buffer: fieldStorage.get(field) } },
    ],
  })
  columns.forEach(
    (key, i) => (offsets[i < 6 ? i : i + 2] = vm.arrays['spark.' + key].byteOffset / 4),
  )
  return {
    draw(pass, camera, node, style, count) {
      data.set(camera.projectionMatrix.elements)
      for (let i = 2; i < 16; i += 4) data[i] = (data[i + 1] - data[i]) * 0.5
      data.set(eye.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld).elements, 16)
      data.set(style.low, 32)
      data.set(style.high, 36)
      data[40] = style.size
      data[41] = style.opacity
      data[42] = style.streak
      device.queue.writeBuffer(buffer, 0, data)
      pass.setPipeline(shader)
      pass.setBindGroup(0, group)
      pass.draw(4, count)
    },
    dispose() {
      buffer.destroy()
    },
  }
}
function program(gl) {
  const shaders = [],
    p = gl.createProgram()
  try {
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(kind)
      shaders.push(shader)
      gl.shaderSource(shader, code)
      gl.compileShader(shader)
      gl.attachShader(p, shader)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(
        'Particle program: ' +
          shaders.map(s => gl.getShaderInfoLog(s)).join(' ') +
          ' ' +
          gl.getProgramInfoLog(p),
      )
    return p
  } catch (e) {
    gl.deleteProgram(p)
    throw e
  } finally {
    for (const s of shaders) gl.deleteShader(s)
  }
}
export function glDraw(surface, vm, count) {
  const { gl } = surface
  const p = program(gl),
    buf = gl.createBuffer(),
    vao = gl.createVertexArray(),
    eye = new Mat4()
  let last = -1,
    motion = -1,
    transferred = 0
  const loc = k => gl.getUniformLocation(p, k)
  const proj = loc('projection'),
    world = loc('eye'),
    low = loc('low'),
    high = loc('high'),
    options = loc('options')
  const attrs = columns.map(k => vm.arrays['spark.' + k].subarray(0, count))
  const length = count * 4
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, length * attrs.length, gl.DYNAMIC_DRAW)
  for (let i = 0; i < attrs.length; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 1, gl.FLOAT, false, 4, i * length)
    gl.vertexAttribDivisor(i, 1)
  }
  gl.bindVertexArray(null)
  gl.bindBuffer(gl.ARRAY_BUFFER, null)
  surface.reset()
  return {
    get uploaded() {
      return transferred
    },
    draw(gl, camera, node, style, count, version) {
      gl.useProgram(p)
      gl.bindVertexArray(vao)
      if (last !== version || (style.streak && motion !== version)) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf)
        for (let i = 0; i < attrs.length; i++) {
          if (i >= 4 && i <= 5 && last !== -1) continue
          if (i > 5 && !style.streak) continue
          gl.bufferSubData(gl.ARRAY_BUFFER, i * length, attrs[i])
          transferred += length
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, null)
        last = version
        if (style.streak) motion = version
      }
      gl.uniformMatrix4fv(proj, false, camera.projectionMatrix.elements)
      gl.uniformMatrix4fv(
        world,
        false,
        eye.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld).elements,
      )
      gl.uniform3fv(low, style.low)
      gl.uniform3fv(high, style.high)
      gl.uniform3f(options, style.size, style.opacity, style.streak)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.depthMask(false)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    },
    reset() {
      last = motion = -1
    },
    dispose() {
      gl.deleteProgram(p)
      gl.deleteVertexArray(vao)
      gl.deleteBuffer(buf)
    },
  }
}
