import { importFBX } from '../../packages/engine/fbx/index.mjs'
self.onmessage = ({ data: { buffer, options } }) => {
  try {
    self.postMessage({ ok: true, ...importFBX(buffer, options) })
  } catch (e) {
    self.postMessage({ ok: false, message: e.message || 'FBX conversion failed.' })
  }
}
