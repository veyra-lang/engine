// Optional cross-engine material check. A local Godot binary and Chromium
// are required. No editor import, plugins, networking or downloaded artwork.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync as write, readFileSync as read } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import * as R from '../packages/engine/render/index.mjs'
import { bakeField, lightingSource, compileLighting } from '../packages/engine/lighting/index.mjs'

const { values } = parseArgs({
  options: { out: { type: 'string' }, godot: { type: 'string', default: 'godot' } },
})
assert.ok(values.out, 'Use --out NEW_SCRATCH_DIRECTORY')
const out = resolve(values.out)
mkdirSync(out)
const folder = join(out, 'godot')
mkdirSync(folder)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const paths = {}
const evidence = {
  inputs: {},
  images: {},
  controls: {},
  warmup: { rounds: 1, recordedRounds: 1, framesPerCondition: 10 },
  scope:
    'Same meshes, UVs, normals, tangents, materials, texture bytes and camera. Each renderer supplies its own light response and output transform. Each delta measures a change within its own engine. Different lighting conventions limit comparisons.',
}
function add(name, array) {
  const data = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  paths[name] = data.toString('base64')
  write(join(folder, name), data)
  evidence.inputs[name] = sha(data)
}

const setup = {
  size: [768, 512],
  eye: [0.18, 0.27, 4.3],
  fov: 29,
  light: [
    [-3.4, 4.1, 2.52, '#ffe4be', 2.4],
    [2.5, 1.1, 1.45, '#9ccdf9', 1.73],
    [-0.7, 0.64, -2.5, '#fff0c1', 2.45],
  ],
  background: '#1b2731',
  ambient: 0.48,
  materials: [
    { key: 'globe', surface: 'ceramic', tint: '#4bafcf', metal: 0.42, rough: 0.69 },
    { key: 'dial', surface: 'brass', tint: '#edb565', metal: 0.63, rough: 0.84 },
    { key: 'equator', surface: 'brass', tint: '#f8d499', metal: 0.47, rough: 0.72 },
    { key: 'moon', surface: 'marble', tint: '#ebe1cf', metal: 0.22, rough: 0.66 },
  ],
  looks: {},
}
// StandardMaterial3D needs a tangent basis for the shared normal texture.
// Compute it directly from the actual mesh UVs. Mirrored charts retain sign.
function setTangents(g) {
  const indices = g.index.array
  const p = g.attributes.position.array,
    n = g.attributes.normal.array,
    uv = g.attributes.uv.array
  const basis = new Float32Array(p.length),
    second = new Float32Array(p.length)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    const du = uv[2 * b] - uv[2 * a],
      dv = uv[2 * b + 1] - uv[2 * a + 1]
    const eu = uv[2 * c] - uv[2 * a],
      ev = uv[2 * c + 1] - uv[2 * a + 1]
    const det = du * ev - dv * eu
    if (Math.abs(det) < 1e-10) continue
    for (let k = 0; k < 3; k++) {
      const dx = p[3 * b + k] - p[3 * a + k],
        dy = p[3 * c + k] - p[3 * a + k]
      const x = (dx * ev - dy * dv) / det
      const y = (dy * du - dx * eu) / det
      for (const index of [a, b, c]) {
        basis[index * 3 + k] += x
        second[index * 3 + k] += y
      }
    }
  }
  const output = new Float32Array((p.length / 3) * 4)
  for (let i = 0; i < p.length; i += 3) {
    const normal = new R.Vec3().fromArray(n, i)
    const tangent = new R.Vec3().fromArray(basis, i)
    tangent.sub(normal.clone().multiplyScalar(normal.dot(tangent)))
    if (tangent.lengthSq() < 1e-8) {
      tangent.set(1, 0, 0)
      if (Math.abs(normal.x) > 0.95) tangent.set(0, 1, 0)
      tangent.cross(normal)
    }
    tangent.normalize()
    const bitangent = new R.Vec3().fromArray(second, i)
    const sign = normal.cross(tangent).dot(bitangent) < 0 ? -1 : 1
    output.set([tangent.x, tangent.y, tangent.z, sign], (i / 3) * 4)
  }
  g.setAttribute('tangent', new R.Attribute(output, 4))
}

const shapes = [
  R.sphere(0.719, 112, 64),
  R.torus(0.926, 0.061, 22, 148).rotateX(0.14).rotateY(-0.44),
  R.torus(0.835, 0.034, 18, 136).rotateX(1.33).rotateZ(0.47),
  R.sphere(0.15, 44, 28).translate(-0.947, 0.423, 0.271),
]
const samples = ['all', 'no_noise', 'no_normal', 'no_roughness', 'restored']
for (const sample of samples) {
  const active = id => Number(sample !== 'no_' + id)
  const program = compileLighting(
    lightingSource({
      values: { noise: active('noise'), normal: active('normal'), roughness: active('roughness') },
    }),
  )
  const { noise, normal, roughness } = program.sample(0.5).values
  setup.looks[sample] = { noise, normal, roughness }
}
for (const [i, description] of setup.materials.entries()) {
  const g = shapes[i],
    id = description.key
  setTangents(g)
  for (const name of ['position', 'normal', 'tangent', 'uv'])
    add(id + '.' + name, g.getAttribute(name).array)
  const indices = Int32Array.from(g.index.array)
  add(id + '.indices', indices)
  const field = bakeField(description.surface, { size: 256 })
  for (const [name, map] of Object.entries(field)) {
    add(id + '.' + name, map.data)
    map.dispose()
  }
  g.dispose()
}
const input = JSON.stringify(setup)
write(join(folder, 'control.json'), input + '\n')
evidence.inputs['control.json'] = sha(read(join(folder, 'control.json')))
write(
  join(folder, 'project.godot'),
  `config_version=5
[application]
config/name="Veyra material comparison"
config/features=PackedStringArray("4.6")
[display]
window/size/viewport_width=64
window/size/viewport_height=64
[rendering]
renderer/rendering_method="mobile"
`,
)
write(
  join(folder, 'capture.gd'),
  `extends SceneTree

var target := SubViewport.new()
var materials := []

func bytes(id, field):
    return FileAccess.get_file_as_bytes("res://" + id + "." + field)

func map(id, field):
    var image := Image.create_from_data(256, 256, false, Image.FORMAT_RGBA8, bytes(id, field))
    image.generate_mipmaps()
    return ImageTexture.create_from_image(image)

func sphere_or_band(info):
    var id = info.key
    var data := []
    data.resize(Mesh.ARRAY_MAX)
    data[Mesh.ARRAY_VERTEX] = bytes(id,"position").to_vector3_array()
    data[Mesh.ARRAY_NORMAL] = bytes(id,"normal").to_vector3_array()
    data[Mesh.ARRAY_TANGENT] = bytes(id,"tangent").to_float32_array()
    data[Mesh.ARRAY_TEX_UV] = bytes(id,"uv").to_vector2_array()
    var ids = bytes(id,"indices").to_int32_array()
    # Godot takes clockwise front faces. The shared input uses WebGL winding.
    for i in range(0,ids.size(),3):
        var x = ids[i+1]
        ids[i+1] = ids[i+2]
        ids[i+2] = x
    data[Mesh.ARRAY_INDEX] = ids
    var geometry := ArrayMesh.new()
    geometry.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,data)
    var instance := MeshInstance3D.new()
    instance.mesh = geometry
    var m := StandardMaterial3D.new()
    m.albedo_color = Color(info.tint)
    m.metallic = info.metal
    m.normal_scale = 1.0
    m.normal_texture = map(id,"normalMap")
    m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
    materials.append([m, info, map(id,"map"), map(id,"roughnessMap")])
    instance.material_override = m
    target.add_child(instance)

func _initialize():
    run.call_deferred()

func run():
    var setup = JSON.parse_string(FileAccess.get_file_as_string("res://control.json"))
    target.size = Vector2i(setup.size[0],setup.size[1])
    target.own_world_3d = true
    target.render_target_update_mode = SubViewport.UPDATE_ALWAYS
    root.add_child(target)
    var camera := Camera3D.new()
    target.add_child(camera)
    camera.fov = setup.fov
    camera.position = Vector3(setup.eye[0],setup.eye[1],setup.eye[2])
    camera.look_at(Vector3.ZERO,Vector3.UP)
    camera.current = true
    var sky := Environment.new()
    sky.background_mode = Environment.BG_COLOR
    sky.background_color = Color(setup.background)
    sky.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    sky.ambient_light_color = Color.WHITE
    sky.ambient_light_energy = setup.ambient / PI
    sky.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
    camera.environment = sky
    for p in setup.light:
        var sun := DirectionalLight3D.new()
        target.add_child(sun)
        sun.position = Vector3(p[0],p[1],p[2])
        sun.light_color = Color(p[3])
        sun.light_energy = p[4]/PI
        sun.look_at(Vector3.ZERO,Vector3.UP)
    for info in setup.materials:
        sphere_or_band(info)
    for run in ["warmup", "capture"]:
      for key in ["all","no_noise","no_normal","no_roughness","restored"]:
        var settings = setup.looks[key]
        for pair in materials:
            var finish = pair[0]
            finish.normal_enabled = settings.normal > 0
            finish.albedo_texture = pair[2] if settings.noise > 0 else null
            finish.roughness_texture = pair[3] if settings.roughness > 0 else null
            finish.roughness = pair[1].rough if settings.roughness > 0 else pair[1].rough * 0.62
        for i in range(10):
            await RenderingServer.frame_post_draw
        if run == "warmup":
            continue
        var image := target.get_texture().get_image()
        image.convert(Image.FORMAT_RGBA8)
        image.save_png("res://" + key + ".png")
        var output := FileAccess.open("res://" + key + ".rgba", FileAccess.WRITE)
        output.store_buffer(image.get_data())
        output.close()
    print("GODOT_CHECKED ",Engine.get_version_info().string," ",RenderingServer.get_current_rendering_method())
    quit()
`,
)
const executable = values.godot.includes('/') ? resolve(values.godot) : values.godot
const engine = spawnSync(
  executable,
  [
    '--path',
    folder,
    '--audio-driver',
    'Dummy',
    '--resolution',
    '64x64',
    '--script',
    'res://capture.gd',
  ],
  {
    encoding: 'utf8',
    timeout: 90000,
  },
)
if (engine.error) throw engine.error
assert.equal(engine.status, 0, engine.stderr.slice(0, 1000))
assert.doesNotMatch(engine.stderr, /SCRIPT ERROR|^ERROR:/m)
const checked = engine.stdout.match(/GODOT_CHECKED ([^\n]+)/)
assert.ok(checked, 'No offscreen Godot image')
evidence.godot = checked[1].trim()
const prepared = await build({
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  target: 'es2022',
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import * as R from './packages/engine/render/index.mjs'
    import {surfaceControls} from './packages/engine/lighting/surfaces.mjs'
    import {resolveLighting} from './packages/engine/lighting/presets.mjs'
    const setup=${input}, paths=${JSON.stringify(paths)}
    const bytes=(key,kind)=>Uint8Array.from(atob(paths[key+'.'+kind]),c=>c.charCodeAt(0))
    const canvas=document.createElement('canvas')
    const renderer=new R.Renderer({canvas,antialias:false,preserveDrawingBuffer:true})
    renderer.setSize(...setup.size)
    const scene=new R.Scene(),camera=new R.Perspective(setup.fov,setup.size[0]/setup.size[1],.05,4000)
    scene.background=new R.RGB(setup.background)
    camera.position.set(...setup.eye);camera.lookAt(0,0,0)
    scene.add(new R.Ambient(0xffffff,setup.ambient))
    for(const [x,y,z,colour,intensity] of setup.light){
      const sun=new R.Sun(colour,intensity)
      sun.position.set(x,y,z);scene.add(sun)
    }
    const controls=surfaceControls()
    for(const s of setup.materials){
      const g=new R.Geometry()
      for(const [name,n] of Object.entries({position:3,normal:3,tangent:4,uv:2})){
        g.setAttribute(name,new R.Attribute(new Float32Array(bytes(s.key,name).buffer),n))
      }
      g.setIndex(new R.Attribute(new Uint32Array(bytes(s.key,'indices').buffer),1))
      const m=new R.Standard({color:s.tint,metalness:s.metal,roughness:s.rough})
      for(const key of ['map','normalMap','roughnessMap']){
        const t=new R.Texture(bytes(s.key,key),256,256)
        t.generateMipmaps=true;t.minFilter='linear-mip-linear';t.magFilter='linear'
        if(key==='map')t.colorSpace='srgb'
        t.needsUpdate=true
        m[key]=t
      }
      controls.attach(m)
      scene.add(new R.Mesh(g,m))
    }
    window.capture=async(key,warmup)=>{
      controls.apply(resolveLighting('honey',setup.looks[key]),new R.Vec3(),new R.RGB())
      for(let i=0;i<10;i++){
        renderer.render(scene,camera)
        await new Promise(requestAnimationFrame)
      }
      if(warmup)return null
      const gl=renderer.getContext()
      const [w,h]=setup.size
      const data=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL readback failed')
      let stream=''
      for(let y=h-1;y>=0;y--)stream+=String.fromCharCode(...data.subarray(y*w*4,(y+1)*w*4))
      return {raw:btoa(stream),png:canvas.toDataURL()}
    }
  `,
  },
})
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === 'darwin' ? { channel: 'chromium', args: ['--use-angle=metal'] } : {}),
})
const compare = {}
try {
  evidence.browser = browser.version()
  const page = await browser.newPage()
  const problems = []
  page.on('pageerror', err => problems.push(err.message))
  page.on('console', msg => {
    if (msg.type() === 'error') problems.push(msg.text())
  })
  await page.route('**/*', r => r.abort())
  await page.addScriptTag({ content: prepared.outputFiles[0].text })
  for (const sample of samples) await page.evaluate(key => window.capture(key, true), sample)
  for (const sample of samples) {
    const data = await page.evaluate(key => window.capture(key, false), sample)
    write(join(out, 'veyra-' + sample + '.png'), Buffer.from(data.png.split(',')[1], 'base64'))
    compare[sample] = [Buffer.from(data.raw, 'base64'), read(join(folder, sample + '.rgba'))]
  }
  assert.deepEqual(problems, [])
} finally {
  await browser.close()
}

for (const [i, name] of ['veyra', 'godot'].entries()) {
  const reference = compare.all[i]
  assert.equal(reference.length, setup.size[0] * setup.size[1] * 4)
  evidence.images[name] = Object.fromEntries(samples.map(k => [k, sha(compare[k][i])]))
  evidence.controls[name] = {}
  for (const sample of samples.slice(1)) {
    const after = compare[sample][i]
    assert.equal(after.length, reference.length)
    let changed = 0,
      peak = 0
    for (let j = 0; j < after.length; j += 4) {
      const d = Math.max(...[0, 1, 2].map(n => Math.abs(reference[j + n] - after[j + n])))
      if (d >= 5) changed++
      if (d > peak) peak = d
    }
    evidence.controls[name][sample] = { changed, peak }
    if (sample === 'restored') assert.equal(peak, 0, name + ' did not restore the surface')
    else assert.ok(changed > 500, name + ' showed no change in ' + sample)
  }
}
function pair([a, b]) {
  const histogram = Array(256).fill(0)
  let sum = 0,
    peak = 0,
    rounded = 0
  for (let i = 0; i < a.length; i += 4) {
    let d = 0
    // Exclude the solid background when computing image differences.
    if (
      a[i] === a[0] &&
      a[i + 1] === a[1] &&
      a[i + 2] === a[2] &&
      b[i] === b[0] &&
      b[i + 1] === b[1] &&
      b[i + 2] === b[2]
    )
      continue
    for (let n = 0; n < 3; n++) {
      const gap = Math.abs(a[i + n] - b[i + n])
      sum += gap
      d = Math.max(d, gap)
    }
    histogram[d]++
    rounded++
    peak = Math.max(peak, d)
  }
  let p99 = 0,
    n = histogram[0]
  while (n < rounded * 0.99) n += histogram[++p99]
  return {
    foregroundPixels: rounded,
    meanAbsoluteChannelError: Number((sum / (rounded * 3)).toFixed(3)),
    p99MaxChannelError: p99,
    peak,
  }
}
evidence.pairs = Object.fromEntries(samples.map(k => [k, pair(compare[k])]))
for (const pair of Object.values(evidence.pairs)) {
  assert.ok(
    pair.foregroundPixels > 100000 && pair.foregroundPixels < 160000,
    'Unexpected control coverage',
  )
  assert.ok(
    pair.meanAbsoluteChannelError < 12 && pair.p99MaxChannelError < 55,
    'Check winding, normals, light units and colour transfer',
  )
}
console.log(evidence.pairs)
write(join(out, 'comparison.json'), JSON.stringify(evidence, null, 2) + '\n')
console.log(evidence.godot, evidence.controls)
