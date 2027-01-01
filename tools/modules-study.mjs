// Compare encodings of the same compiled kernels. Module validation,
// compilation, instantiation, real frame work and transfers are excluded.
// A separate offline launch study includes the first complete draw.
import { parseArgs } from 'node:util'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
import { deflateSync, inflateSync } from 'fflate'
import { binary, expand, moduleBytes, variantBytes } from '../packages/engine/app/binary.mjs'
import { encodeBlock } from './lib/module-blocks.mjs'

const { values: args } = parseArgs({
  options: {
    'lz4-prefix': { type: 'string' },
    before: { type: 'string' },
    out: { type: 'string' },
    rounds: { type: 'string', default: '21' },
    cc: { type: 'string', default: 'cc' },
  },
})
const rounds = Number(args.rounds)
assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 101)
const list = [
  ['render/shapes-bytes'],
  ['render/space-bytes'],
  ['render/quality-bytes'],
  ['mesh/pack-bytes'],
  ['lighting/field-bytes', 'materialBytes'],
  ['character/source', 'bytecode'],
  ['physics3/bytes'],
  ['physics3/compound-bytes'],
  ['physics3/vehicle-bytes'],
  ['physics3/ray-bytes', 'kernels', true],
  ['cloth/bytes', 'programs', true],
  ['nav/bytes'],
  ['nav/routes-bytes'],
  ['nav/crowd-bytes'],
  ['nav/mesh-bytes', 'programs', true],
  ['particles/bytes', 'variants', true],
]
let native
const data = {
  runtime: process.version,
  cpu: cpus()[0].model,
  platform: [process.platform, process.arch],
  rounds,
  unit: 'microseconds per decoded Wasm module',
  nativeBase64: !!Uint8Array.fromBase64,
  samples: [],
}
if (args['lz4-prefix']) {
  const prefix = resolve(args['lz4-prefix'])
  mkdirSync('.tmp', { recursive: true })
  native = join(mkdtempSync(resolve('.tmp/lz4-')), 'verify')
  execFileSync(args.cc, [
    '-std=c11',
    '-O2',
    '-Wall',
    '-Wextra',
    '-Werror',
    '-I' + join(prefix, 'include'),
    '-L' + join(prefix, 'lib'),
    '-Wl,-rpath,' + join(prefix, 'lib'),
    'tools/lib/verify-lz4.c',
    '-llz4',
    '-o',
    native,
  ])
  data.lib = execFileSync(native, [], { encoding: 'utf8' }).trim()
}
function check(raw, dict, block) {
  const other = execFileSync(native, [raw.length, dict.length, block.length].map(String), {
    input: Buffer.concat([raw, dict, block]),
    maxBuffer: 8 << 20,
  })
  assert.equal(Buffer.compare(expand(other, raw.length, dict), raw), 0)
}
const text = raw => Buffer.from(raw).toString('base64')
const old = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
const stats = times => {
  const a = times.toSorted((a, b) => a - b)
  return { median: a[Math.ceil(0.5 * rounds) - 1], p95: a[Math.ceil(0.95 * rounds) - 1], times }
}
const time = (raw, variants) => {
  const keys = Object.keys(variants)
  const samples = {},
    counts = {}
  function measure(fn, n) {
    let count = 0
    const start = performance.now()
    for (let i = 0; i < n; i++) count += fn().length
    const dt = (performance.now() - start) * 1000
    assert.equal(count, n * raw.length)
    return dt
  }
  for (const [key, fn] of Object.entries(variants)) {
    assert.equal(Buffer.compare(fn(), raw), 0)
    for (let i = 0; i < 4; i++) fn()
    let n = 1
    while (measure(fn, n) < 1200 && n < 8192) n *= 2
    counts[key] = n
    samples[key] = []
  }
  for (let i = 0; i < rounds; i++)
    for (let j = 0; j < keys.length; j++) {
      const k = keys[(i + j) % keys.length]
      samples[k].push(measure(variants[k], counts[k]) / counts[k])
    }
  return Object.fromEntries(keys.map(k => [k, { repeats: counts[k], ...stats(samples[k]) }]))
}
data.compared = Boolean(args.before)
let total = 0,
  oldSize = 0,
  newSize = 0
for (const [path, key = 'bytes', family = false] of list) {
  const get = async dir => (await import(pathToFileURL(resolve(dir, path + '.mjs'))))[key]
  const source = await get('packages/engine')
  const previous = args.before ? await get(args.before) : null
  const entries = family ? Object.entries(source) : [[null, source]]
  const oldTable = {},
    rows = []
  for (const [id, block] of entries) {
    const read = () => (family ? variantBytes(source, id) : moduleBytes(block))
    const raw = read()
    assert.ok(WebAssembly.validate(raw))
    const uncompressed = text(raw)
    const flat = text(deflateSync(raw, { level: 9 }))
    const legacy = path === 'particles/bytes' ? flat : uncompressed
    if (previous) {
      const before = family ? previous[id] : previous
      assert.equal(legacy, before, path + '/' + id)
    }
    const decode = path === 'particles/bytes' ? () => inflateSync(old(legacy)) : () => old(legacy)
    oldTable[id] = legacy
    if (native) {
      const dict =
        Array.isArray(block) && block.length === 3
          ? moduleBytes(source[block[2]])
          : new Uint8Array()
      const packed = typeof block === 'string' ? encodeBlock(raw) : binary(block[1])
      check(raw, dict, packed)
    }
    const methods = {
      previous: decode,
      raw: () => binary(uncompressed),
      deflate: () => inflateSync(binary(flat), { out: new Uint8Array(raw.length) }),
      packed: read,
    }
    const records = time(raw, methods)
    rows.push({
      id,
      bytes: raw.length,
      plainChars: uncompressed.length,
      deflatedChars: flat.length,
      records,
    })
    total++
  }
  const original = JSON.stringify(family ? oldTable : oldTable.null).length
  const current = JSON.stringify(source).length
  oldSize += original
  newSize += current
  data.samples.push({ path, original, current, rows })
  console.log(path, entries.length, 'variants', original, current)
}
data.totals = { modules: total, oldSize, newSize, checked: native ? total : 0 }
console.log(data.totals)
if (args.out) writeFileSync(args.out, JSON.stringify(data, null, 2) + '\n')
