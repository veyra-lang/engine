import test from 'node:test'
import assert from 'node:assert/strict'
import validator from 'gltf-validator'
import { convertFBX, importFBX } from '@veyra-lang/engine/fbx'
import { assetInfo, assetBytes, decodeAsset, createPose, rigNodes } from '@veyra-lang/engine/assets'
import { plate } from './fbx-fixture.mjs'
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, a + ' != ' + b)
test('Convert centimetres, parent and child motion, quads, UV and declared units to ordinary GLB assets', async () => {
  const { asset, stats, warnings } = importFBX(plate(), { id: 'arm', name: 'Plate.FBX' })
  assert.equal(asset.name, 'Plate.glb')
  assert.equal(asset.id, 'arm')
  assert.deepEqual(warnings, [])
  assert.ok(stats.ascii)
  assert.equal(stats.version, 7400)
  near(stats.metersPerUnit, 0.01)
  const model = decodeAsset(asset)
  assert.equal(model.vertices, 4)
  assert.equal(model.triangles, 2)
  assert.equal(assetInfo(asset).clips[0].name, 'Crossing')
  near(model.width, 2)
  near(model.height, 1)
  assert.equal(model.parts[0].attrs.TEXCOORD_0.length, 8)
  const rig = rigNodes(model)
  assert.ok(rig.some(n => n.name === 'Holder'))
  const pose = createPose(model)
  for (const t of [0.5, 0, 0.03, 0.81, 1]) {
    pose.seek(0, t)
    near(pose.bounds.min.x, 0.5 + t * 1.6)
    near(pose.bounds.min.y, 0.2)
  }
  const { issues } = await validator.validateBytes(assetBytes(asset))
  assert.equal(issues.numErrors + issues.numWarnings, 0)
  const scaled = decodeAsset(importFBX(plate({ unit: 100, animated: false })).asset)
  near(scaled.width, 200)
})
test('FBX imports detach source storage, never fetch external files and apply fixed limits', () => {
  const src = plate(),
    second = src.slice()
  const a = convertFBX(src)
  src.fill(0)
  assert.deepEqual(a.glb, convertFBX(second.buffer).glb)
  assert.throws(() => convertFBX(plate({ bad: true })))
  assert.throws(() => convertFBX(second, { sampleRate: 35 }))
  assert.throws(() => convertFBX('input.fbx'))
  assert.throws(() => convertFBX(new Uint8Array(20)))
  assert.throws(() => convertFBX(new Uint8Array(10 * 1024 * 1024 + 1)))
  assert.throws(() => convertFBX(new Uint8Array(128)))
  assert.throws(() => importFBX(second, { name: '../bad.fbx' }))
  assert.equal(convertFBX(second, { sampleRate: 120 }).stats.sampleRate, 120)
})
