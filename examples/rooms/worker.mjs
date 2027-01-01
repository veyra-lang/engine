import { startService } from './service.mjs'
let host
const human = {}
self.onmessage = ({ data }) => {
  if (!host) {
    // Only the local page can transfer the module to this dedicated worker.
    const game = { ...data, module: new WebAssembly.Module(data.bytes) }
    host = startService(game, {
      solo: true,
      send(_, packet) {
        self.postMessage(packet)
      },
    })
    host.join(human)
  } else host.input(human, data)
}
