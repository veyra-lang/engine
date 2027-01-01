let serial = 0
// Font bytes come from the game's bundle or from a host file picker.
// A generated family avoids collisions with other games on the same page.
export async function loadGameFont(data, { weight = 700 } = {}) {
  if (!Number.isInteger(weight) || weight < 1 || weight > 1000)
    throw RangeError('Use a font weight from 1 to 1000.')
  if (
    !(data instanceof ArrayBuffer || ArrayBuffer.isView(data)) ||
    data.byteLength < 12 ||
    data.byteLength > 8 * 1024 * 1024
  )
    throw RangeError('Provide font bytes up to 8 MiB.')
  const fonts = globalThis.document?.fonts ?? globalThis.fonts
  if (typeof FontFace === 'undefined' || !fonts) throw Error('This host cannot load game fonts.')
  const family = 'VeyraGame' + ++serial
  const bytes =
    data instanceof ArrayBuffer
      ? data.slice(0)
      : new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer
  const face = await new FontFace(family, bytes, { weight: String(weight) }).load()
  fonts.add(face)
  return Object.freeze({
    family,
    weight,
    dispose() {
      fonts.delete(face)
    },
  })
}
export function fontStyle(font, size, weight) {
  if (!font) return weight + ' ' + size + 'px system-ui, sans-serif'
  if (
    !/^VeyraGame[0-9]+$/.test(font.family) ||
    !Number.isInteger(font.weight) ||
    font.weight < 1 ||
    font.weight > 1000
  )
    throw TypeError('Use a face returned by loadGameFont.')
  return font.weight + ' ' + size + 'px "' + font.family + '", system-ui, sans-serif'
}
