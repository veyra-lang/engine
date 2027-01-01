// Loopback test host. It serves a precompiled page to two local browser
// windows. Applications supply their own identity and network transport.
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { WebSocketServer, WebSocket } from 'ws'
import { preparedRace, racePage } from '../../tools/rooms.mjs'
import { startService } from './service.mjs'

export async function startServer({ port = 0, onFinish } = {}) {
  const game = preparedRace()
  const page = await racePage(null, game)
  let origin, authority
  const http = createServer((req, res) => {
    if (!origin || req.headers.host !== authority || req.method !== 'GET' || req.url !== '/') {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    })
    res.end(page.replace("connect-src 'self' blob: data:", 'connect-src ws://' + authority))
  })
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 160, perMessageDeflate: false })
  const host = startService(game, {
    onFinish,
    send(peer, msg) {
      if (peer.readyState !== WebSocket.OPEN) return
      if (peer.bufferedAmount > 65536) {
        peer.terminate()
        return
      }
      peer.send(JSON.stringify(msg))
      if (msg.type === 'end' || msg.type === 'fault') peer.close(1000)
    },
  })
  sockets.on('connection', peer => {
    const ttl = setTimeout(() => peer.close(1000), 120000)
    peer.on('close', () => {
      clearTimeout(ttl)
      host.leave(peer)
    })
    peer.on('error', () => peer.terminate())
    let used = 0,
      wall = performance.now()
    peer.on('message', (buffer, binary) => {
      const t = performance.now()
      if (t - wall > 1000) {
        used = 0
        wall = t
      }
      if (binary || ++used > 240) {
        peer.close(1008)
        return
      }
      let input
      try {
        input = JSON.parse(buffer.toString('utf8'))
      } catch {
        peer.close(1007)
        return
      }
      const outcome = host.input(peer, input)
      if (!['accepted', 'late', 'duplicate'].includes(outcome)) peer.close(1008)
    })
    if (!host.join(peer)) peer.close(1013)
  })
  http.on('upgrade', (req, socket, head) => {
    if (
      !origin ||
      req.headers.host !== authority ||
      req.headers.origin !== origin ||
      req.url !== '/match/' + game.game ||
      sockets.clients.size >= 32
    ) {
      socket.destroy()
      return
    }
    sockets.handleUpgrade(req, socket, head, peer => sockets.emit('connection', peer, req))
  })
  http.maxConnections = 64
  http.listen(port, '127.0.0.1')
  try {
    await once(http, 'listening')
  } catch (e) {
    host.stop()
    sockets.close()
    throw e
  }
  authority = '127.0.0.1:' + http.address().port
  origin = 'http://' + authority
  let closing
  return {
    url: origin + '/',
    get stats() {
      return host.stats
    },
    close() {
      if (closing) return closing
      origin = null
      host.stop()
      for (const s of sockets.clients) s.terminate()
      sockets.close()
      closing = new Promise(resolve => http.close(resolve))
      http.closeAllConnections()
      return closing
    },
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const service = await startServer({ port: Number(process.argv[2] ?? 4174) })
  console.log('Откройте в двух вкладках', service.url)
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => service.close())
}
