import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, basename } from 'node:path'
import { strict as assert } from 'node:assert'
import validator from 'gltf-validator'
import { convertFBX } from '@veyra-lang/engine/fbx'
import { createPose } from '@veyra-lang/engine/assets'
import { decodeGLB } from '../packages/engine/assets/glb.mjs'
import { fixtures } from './fbx/fixtures.mjs'
import { pinned, sources } from './fbx/sources.mjs'
const root = resolve('.tmp/scale/ufbx')
const ref = resolve(root, process.platform === 'win32' ? 'compare.exe' : 'compare')
const fetchMissing = process.argv.includes('--fetch')
await sources(root, fetchMissing)
execFileSync(
  'cc',
  [
    '-std=c11',
    '-O1',
    '-DNDEBUG',
    '-I' + root,
    resolve(root, 'ufbx.c'),
    'tools/fbx/compare.c',
    '-o',
    ref,
    '-lm',
  ],
  { stdio: 'inherit' },
)
function delta(a, b) {
  let max = 0
  for (const [x, y, z] of a) {
    let nearest = Infinity
    for (const p of b) {
      const dx = p[0] - x,
        dy = p[1] - y,
        dz = p[2] - z
      nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz)
    }
    max = Math.max(max, nearest)
  }
  return Math.sqrt(max)
}
const samples = []
for (const [file, hash] of Object.entries(fixtures)) {
  const path = resolve(root, 'test', basename(file))
  const data = await pinned(path, 'data/' + file, hash, fetchMissing)
  const cmp = JSON.parse(execFileSync(ref, [path], { encoding: 'utf8', maxBuffer: 8 << 20 }))
  for (const sampleRate of cmp.length > 1 ? [30, 60, 120] : [60]) {
    const { glb, stats, warnings } = convertFBX(data, { sampleRate })
    const decoded = decodeGLB(glb)
    const report = await validator.validateBytes(glb, { maxIssues: 16 })
    const { numErrors, numWarnings } = report.issues
    const pose = decoded.clips?.length ? createPose(decoded) : null
    const tests = cmp.map(({ t, clip, points }) => {
      if (clip >= 0) pose.seek(clip, t)
      const coords = []
      for (const { attrs } of (pose ?? decoded).parts) {
        const v = attrs.POSITION
        for (let i = 0; i < v.length; i += 3) coords.push([v[i], v[i + 1], v[i + 2]])
      }
      const error = Math.max(delta(coords, points), delta(points, coords))
      assert.ok(Number.isFinite(error))
      return { clip, t, error }
    })
    const peak = Math.max(...tests.map(s => s.error))
    const extent = Math.hypot(decoded.width, decoded.height, decoded.depth)
    assert.ok(tests[0].error < 1e-5)
    assert.ok(peak / extent < 0.005)
    samples.push({
      file,
      sha256: hash,
      bytes: data.length,
      glb: glb.length,
      stats,
      warnings,
      numErrors,
      numWarnings,
      extent,
      tests,
      peak,
    })
    assert.equal(numErrors + numWarnings, 0)
    console.log(
      sampleRate,
      basename(file),
      [numErrors, numWarnings],
      extent.toPrecision(4),
      tests[0].error.toPrecision(4),
      peak.toPrecision(4),
      ((peak / extent) * 100).toPrecision(4) + '%',
    )
  }
}
const out = process.argv.indexOf('--out')
if (out > 0)
  writeFileSync(process.argv[out + 1], JSON.stringify({ ufbx: '0.25.0', samples }, null, 2) + '\n')
