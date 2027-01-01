import { runPositionTool } from '../../packages/engine/extensions/index.mjs'
export function positionMessage(data) {
  if (data?.op !== 'position') return false
  try {
    const preview = runPositionTool(data.source, data.input, data.amount)
    self.postMessage({ preview })
  } catch (error) {
    const at = error.file === 'tool.vey' && error.line ? 'Line ' + error.line + ' · ' : ''
    self.postMessage({ error: at + String(error.message).slice(0, 300) })
  }
  return true
}
