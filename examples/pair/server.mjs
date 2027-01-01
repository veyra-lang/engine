import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { WebSocketServer, WebSocket } from 'ws'
import { standalone } from '../../tools/standalone.mjs'
import { createDesk } from './service.mjs'

// Local demonstration only. No public listener, accounts or storage service.
export async function startDesk({ port = 0, project } = {}) {
  const desk = createDesk(project)
  const page = await standalone('examples/pair/', null, { define: { __LOCAL_SERVER__: 'true' } })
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
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 16384,
    perMessageDeflate: false,
  })
  sockets.on('connection', socket => {
    const client = desk.connect(message => {
      if (socket.readyState !== WebSocket.OPEN) return
      if (socket.bufferedAmount > 9 * 1024 * 1024) return socket.terminate()
      socket.send(JSON.stringify(message))
    })
    socket.on('close', client.leave)
    socket.on('error', () => socket.terminate())
    let time = performance.now(),
      count = 0
    socket.on('message', (data, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return
      const now = performance.now()
      if (now - time >= 1000) {
        time = now
        count = 0
      }
      if (binary || ++count > 20) return socket.close(1008)
      let request
      try {
        request = JSON.parse(data.toString('utf8'))
      } catch {
        return socket.close(1007)
      }
      client.receive(request)
    })
  })
  http.on('upgrade', (req, socket, head) => {
    if (
      !origin ||
      req.headers.host !== authority ||
      req.headers.origin !== origin ||
      req.url !== '/desk' ||
      desk.size >= 8
    ) {
      socket.destroy()
      return
    }
    sockets.handleUpgrade(req, socket, head, s => sockets.emit('connection', s, req))
  })
  http.maxConnections = 48
  http.listen(port, '127.0.0.1')
  try {
    await once(http, 'listening')
  } catch (e) {
    sockets.close()
    throw e
  }
  authority = '127.0.0.1:' + http.address().port
  origin = 'http://' + authority
  let closing
  return {
    url: origin + '/',
    desk,
    close() {
      if (closing) return closing
      origin = null
      for (const s of sockets.clients) s.terminate()
      sockets.close()
      closing = new Promise(resolve => http.close(resolve))
      http.closeAllConnections()
      return closing
    },
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const host = await startDesk({
    port: Number(process.argv[2] ?? 4175),
    project: process.argv[3] ? readFileSync(process.argv[3], 'utf8') : undefined,
  })
  console.log('Откройте в двух браузерах', host.url)
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => host.close())
}
