import test from 'node:test'
import assert from 'node:assert/strict'
import { binary, expand, moduleBytes, variantBytes } from '../packages/engine/app/binary.mjs'
import { encodeBlock, packModule, packVariants } from '../tools/lib/module-blocks.mjs'
import { reference } from '../research/landscape/live-program.mjs'

test('Packaged module blocks handle tiny, overlapping, incompressible, repeated and long literal ranges', () => {
  let seed = 23
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed >>> 24
  }
  for (const count of [
    0, 1, 4, 5, 11, 12, 13, 14, 15, 16, 255, 270, 271, 525, 8599, 65535, 65536, 130091,
  ]) {
    const samples = [
      new Uint8Array(count),
      Uint8Array.from({ length: count }, (_, i) => i % 11),
      Uint8Array.from({ length: count }, noise),
    ]
    for (const raw of samples) {
      const block = encodeBlock(raw)
      assert.deepEqual(expand(block, count), raw)
      assert.deepEqual(moduleBytes(packModule(raw)), raw)
    }
  }
})
test('A shared program prefix can span into new output and a new variant never depends on another variant', () => {
  const dict = Uint8Array.from({ length: 80000 }, (_, i) => (i * 9) % 71)
  const raw = Uint8Array.from({ length: 12003 }, (_, i) =>
    i % 11 === 0 ? 10 : dict[68000 + (i % 12000)],
  )
  assert.deepEqual(expand(encodeBlock(raw, dict), raw.length, dict), raw)
  const table = packVariants({ 512: dict, 2048: raw, 4096: dict })
  for (const [k, v] of [
    [512, dict],
    [2048, raw],
    [4096, dict],
  ]) {
    if (typeof table[k] !== 'string' && table[k].length === 3) assert.equal(table[k][2], '512')
    assert.deepEqual(variantBytes(table, k), v)
  }
  // Two literals followed by an overlapping dictionary match of ten.
  const block = Uint8Array.of(0x26, 65, 66, 4, 0, 0x50, 1, 2, 3, 4, 5)
  const expected = new TextEncoder().encode('ABCDABCDABCD')
  const decoded = expand(block, 17, Uint8Array.of(67, 68))
  assert.deepEqual(decoded.subarray(0, 12), expected)
})
test('Generated module decoder rejects impossible offsets, truncated lengths, missing literals and output overruns', () => {
  for (const [input, length] of [
    [[], 0],
    [[240], 16],
    [[240, 255], 271],
    [[0, 0, 0], 20],
    [[0, 1, 0], 20],
    [[0, 1], 20],
    [[32, 1], 2],
    [[16, 1], 2],
    [[31, 1, 1, 0, 255], 32],
    [[31, 1, 1, 0, 10, 0], 22],
    [[0], -1],
    [[1], 2 ** 31],
  ]) {
    assert.throws(() => expand(Uint8Array.from(input), length), /Invalid embedded/)
  }
})
test('Native base64 and atob-only browsers read the same unsigned bytes', () => {
  const saved = Object.getOwnPropertyDescriptor(Uint8Array, 'fromBase64')
  const raw = Uint8Array.from({ length: 256 }, (_, i) => i)
  const text = Buffer.from(raw).toString('base64')
  assert.deepEqual(binary(text), raw)
  try {
    Object.defineProperty(Uint8Array, 'fromBase64', { value: undefined, configurable: true })
    assert.deepEqual(binary(text), raw)
  } finally {
    if (saved) Object.defineProperty(Uint8Array, 'fromBase64', saved)
    else delete Uint8Array.fromBase64
  }
})
test('The two live reference sources match the stated reference revision', () => {
  assert.match(reference('index.mjs'), /function bindPhysics3/)
  assert.match(reference('physics3.vey'), /pub fn p3Touching/)
})
