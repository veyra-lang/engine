export async function run(setup, packed) {
  const canvas = document.body.appendChild(document.createElement('canvas'))
  canvas.width = canvas.height = 512
  canvas.style.cssText = 'display:block;width:512px;height:512px'
  const palette = [0xff0000, 0x00ff00, 0x0000ff, 0xffffff]
  const batches = palette.map(rgb => ({ rgb, matrices: new Float32Array(1024 * 16), used: 0 }))
  const expected = new Uint8Array(512 * 512 * 3)
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const batch = batches[(x + 3 * y) % 4]
      const i = batch.used++ * 16
      const a = batch.matrices
      a[i] = a[i + 5] = a[i + 10] = 0.75
      a[i + 12] = x - 31.5
      a[i + 13] = y - 31.5
      a[i + 15] = 1
      for (let row = 1; row <= 6; row++)
        for (let col = 1; col <= 6; col++) {
          const j = 3 * ((8 * y + row) * 512 + 8 * x + col)
          expected[j] = batch.rgb >> 16
          expected[j + 1] = (batch.rgb >> 8) & 255
          expected[j + 2] = batch.rgb & 255
        }
    }
  const start = performance.now()
  const draw = await setup(canvas, batches, packed)
  const gl = canvas.getContext('webgl2')
  if (!gl || gl.drawingBufferWidth !== 512 || gl.drawingBufferHeight !== 512)
    throw Error('Expected 512-square WebGL 2.')
  const pixel = new Uint8Array(4)
  const read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
  draw()
  read()
  const setupMs = performance.now() - start
  for (let i = 0; i < 8; i++) {
    draw()
    read()
  }
  const capture = () => {
    let calls = 0,
      triangles = 0
    const original = {}
    for (const [name, count] of [
      ['drawElements', 1],
      ['drawArrays', 2],
      ['drawArraysInstanced', 2],
      ['drawElementsInstanced', 1],
    ]) {
      original[name] = gl[name]
      gl[name] = function (...args) {
        calls++
        if (args[0] === gl.TRIANGLES)
          triangles += (args[count] / 3) * (name.endsWith('Instanced') ? args.at(-1) : 1)
        return original[name].apply(gl, args)
      }
    }
    draw()
    for (const key of Object.keys(original)) gl[key] = original[key]
    const pixels = new Uint8Array(512 * 512 * 4)
    gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    let changed = 0,
      max = 0,
      first
    for (let j = 0, i = 0; j < expected.length; j += 3, i += 4) {
      const d = Math.max(...[0, 1, 2].map(k => Math.abs(pixels[i + k] - expected[j + k])))
      if (d > 0) {
        changed++
        max = Math.max(max, d)
        first ??= [
          (i / 4) % 512,
          Math.floor(i / 2048),
          ...pixels.slice(i, i + 3),
          ...expected.slice(j, j + 3),
        ]
      }
    }
    if (gl.getError() || gl.isContextLost()) throw Error('Graphics error')
    return { calls, triangles, changed, max, first }
  }
  const verify = capture()
  if (verify.changed !== 0 || verify.calls !== (packed ? 4 : 4096) || verify.triangles !== 49152)
    throw Error('Fixture mismatch ' + JSON.stringify(verify))
  return {
    verify,
    setupMs,
    measure(n) {
      // WebKit can round individual submillisecond draws to 0 or 1 ms.
      // Hold a readback barrier per frame, but time a packet after refocus.
      for (let i = 0; i < 2; i++) {
        draw()
        read()
      }
      const t = performance.now()
      for (let i = 0; i < n; i++) {
        draw()
        read()
      }
      return (performance.now() - t) / n
    },
    capture,
  }
}
