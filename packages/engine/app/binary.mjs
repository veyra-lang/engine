// Decode generated data only. Avoid building an intermediate array of
// single-character strings on platforms without Uint8Array.fromBase64.
export function binary(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text)
  const s = atob(text)
  const data = new Uint8Array(s.length)
  for (let i = 0; i < data.length; i++) data[i] = s.charCodeAt(i)
  return data
}

// A single LZ4 block. Size and optional dictionary are supplied by the
// build. The decoder is internal to the bundled modules, never an asset
// parser. No filesystem buffers or global dictionary cache are needed.
export function expand(src, size, dictionary) {
  const fail = () => {
    throw Error('Invalid embedded module block.')
  }
  if (!Number.isSafeInteger(size) || size < 0 || size > 64 * 1024 * 1024) fail()
  const dst = new Uint8Array(size)
  const prefix = dictionary?.length ?? 0
  let i = 0,
    j = 0
  function count(n) {
    if (n === 15) {
      let b
      do {
        if (i >= src.length) fail()
        b = src[i++]
        n += b
      } while (b === 255)
    }
    return n
  }
  while (i < src.length) {
    const token = src[i++]
    const n = count(token >>> 4)
    if (i + n > src.length || j + n > size) fail()
    if (n > 32) {
      dst.set(src.subarray(i, i + n), j)
      i += n
      j += n
    } else {
      const end = j + n
      while (j < end) dst[j++] = src[i++]
    }
    if (i === src.length) {
      if (j !== size || n < Math.min(size, 5)) fail()
      return dst
    }
    if (i + 2 > src.length || j > size - 12) fail()
    const back = src[i] | (src[i + 1] << 8)
    i += 2
    const end = j + 4 + count(token & 15)
    if (!back || back > prefix + j || end > size - 5) fail()
    // A match can cross from a dictionary into the current output and
    // can repeat the same bytes several times within one sequence.
    while (j < back && j < end) {
      dst[j] = dictionary[prefix + j - back]
      j++
    }
    while (j < end) {
      dst[j] = dst[j - back]
      j++
    }
  }
  fail()
}

export function moduleBytes(block) {
  if (typeof block === 'string') return binary(block)
  return expand(binary(block[1]), block[0])
}
export function variantBytes(table, capacity) {
  const block = table[capacity]
  if (typeof block === 'string' || block.length === 2) return moduleBytes(block)
  return expand(binary(block[1]), block[0], moduleBytes(table[block[2]]))
}
