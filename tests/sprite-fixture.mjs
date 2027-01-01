import { importAsset } from '@veyra-lang/engine/assets'
import { readGame } from '@veyra-lang/engine/play'
import { png } from '../tools/studio-assets-fixtures.mjs'

export const colors = [0xff0000, 0x00ff00, 0x0000ff, 0xff00ff]
export function cards() {
  const data = Buffer.alloc(10 * 41)
  for (let y = 0; y < 10; y++)
    for (let x = 0; x < 10; x++) {
      const index = Number(x >= 5) + 2 * Number(y >= 5)
      const value = x % 5 === 0 && y % 5 === 0 ? 0xffff00 : colors[index]
      data.writeUInt32BE(
        (value * 256 + (x % 5 === 4 && y % 5 === 4 ? 0 : 255)) >>> 0,
        y * 41 + 1 + x * 4,
      )
    }
  const asset = importAsset(png(10, 10, data), { id: 'corners' })
  return readGame({
    format: 'veyra.game.1',
    name: 'Flag',
    width: 64,
    height: 48,
    source: 'fn start() {} fn advance(command: int) {}',
    background: '#111111',
    assets: [asset],
    graphics: [
      {
        id: 'flag',
        kind: 'sprite',
        asset: asset.id,
        sheet: { columns: 2, rows: 2, count: 4, ticks: 2, mode: 'pingpong' },
        slice: [1, 1, 1, 1],
        x: 32,
        y: 24,
        width: 32,
        height: 24,
      },
    ],
  })
}
