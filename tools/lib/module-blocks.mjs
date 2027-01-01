// Build-time LZ4 block encoder for small precompiled Wasm programs.
// https://github.com/lz4/lz4/blob/dev/doc/lz4_Block_format.md
// Use a bounded hash chain and a one-byte lookahead. This file is not
// imported by the player. No platform-specific compressor is required.
import assert from 'node:assert/strict'
import { moduleBytes, variantBytes, expand } from '../../packages/engine/app/binary.mjs'

export function encodeBlock(bytes, dictionary = new Uint8Array(0)) {
  const prefix = dictionary.subarray(Math.max(0, dictionary.length - 65535))
  const start = prefix.length,
    total = start + bytes.length
  const input = new Uint8Array(total)
  input.set(prefix)
  input.set(bytes, start)
  const prev = new Int32Array(total).fill(-1),
    head = new Int32Array(65536).fill(-1)
  const view = new DataView(input.buffer)
  const word = i => view.getUint32(i, true)
  const key = i => Math.imul(word(i), 0x9e3779b1) >>> 16
  const output = []
  function extra(len) {
    if (len < 15) return
    let n = len - 15
    while (n >= 255) {
      output.push(255)
      n -= 255
    }
    output.push(n)
  }
  let anchor = start,
    recorded = 0
  function emit(i, back, len) {
    const n = i - anchor
    output.push(Math.min(n, 15) * 16 + Math.min(15, Math.max(0, len - 4)))
    extra(n)
    while (anchor < i) output.push(input[anchor++])
    if (len) {
      output.push(back & 255, back >>> 8)
      extra(len - 4)
    }
    anchor = i + len
  }
  // The final five bytes are literals and no match starts in the
  // final eleven bytes, as required by the LZ4 block format.
  const stop = total - 5
  function match(i) {
    while (recorded < i) {
      const hash = key(recorded)
      prev[recorded] = head[hash]
      head[hash] = recorded++
    }
    const min = Math.max(0, i - 65535),
      target = word(i)
    let best = 0,
      back = 0,
      tries = 192
    for (let p = head[key(i)]; p >= min && tries-- > 0; p = prev[p]) {
      if (input[p + best] !== input[i + best] || word(p) !== target) continue
      let length = 4
      while (i + length < stop && input[p + length] === input[i + length]) length++
      if (length > best) {
        best = length
        back = i - p
        if (i + best === stop || best >= 512) break
      }
    }
    return [back, best]
  }
  let i = start
  while (i <= total - 12) {
    const [back, len] = match(i)
    if (!len || (len < 32 && i < total - 12 && match(i + 1)[1] > len + 1)) {
      i++
      continue
    }
    emit(i, back, len)
    i += len
  }
  emit(total, 0, 0)
  const block = Uint8Array.from(output)
  assert.equal(Buffer.compare(expand(block, bytes.length, prefix), bytes), 0)
  return block
}
const text = a => Buffer.from(a).toString('base64')
export function packModule(bytes) {
  const block = encodeBlock(bytes)
  const out = block.length + 12 < bytes.length ? [bytes.length, text(block)] : text(bytes)
  assert.equal(Buffer.compare(moduleBytes(out), bytes), 0)
  return out
}

// Programs of different capacities tend to differ only in constants,
// offsets and metadata. The first one is the only possible dictionary.
// Loading a variant decodes at most two blocks, regardless of table size.
export function packVariants(variants) {
  const table = {}
  const [[root, common], ...rest] = Object.entries(variants)
  table[root] = packModule(common)
  for (const [name, bytes] of rest) {
    const plain = packModule(bytes)
    const relative = [bytes.length, text(encodeBlock(bytes, common)), root]
    table[name] = JSON.stringify(relative).length < JSON.stringify(plain).length ? relative : plain
    assert.equal(Buffer.compare(variantBytes(table, name), bytes), 0)
  }
  return table
}
