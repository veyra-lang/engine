import { createDesk } from './service.mjs'

const server = typeof __LOCAL_SERVER__ !== 'undefined' && __LOCAL_SERVER__
const guest = /^#guest-[0-9a-f]{32}$/.test(location.hash)
export const mode = server ? 'server' : guest ? 'guest' : 'host'

export function connectDesk({ receive, lost, warning }) {
  let channel,
    timer,
    child,
    other,
    socket,
    host,
    desk,
    key,
    shut = false
  function stop() {
    if (shut) return
    shut = true
    clearInterval(timer)
    if (channel) {
      channel.postMessage({ type: 'leave' })
      channel.close()
    }
    socket?.close()
    host?.leave()
    other?.leave()
    window.removeEventListener('message', greet)
  }
  function disconnect() {
    if (shut) return
    stop()
    lost()
  }
  function clearGuest() {
    channel?.close()
    channel = null
    other?.leave()
    other = null
    child = null
    key = null
    clearInterval(timer)
  }
  function load(input) {
    if (mode !== 'host' || shut || child)
      throw Error('Close the second editor to load a new project.')
    const next = createDesk(input)
    host?.leave()
    desk = next
    host = desk.connect(receive)
  }
  function greet(event) {
    if (
      !child ||
      event.source !== child ||
      !key ||
      event.data?.key !== key ||
      event.data?.type !== 'garden' ||
      event.ports.length !== 1
    )
      return
    if (location.protocol !== 'file:' && event.origin !== location.origin) return
    key = null
    channel = event.ports[0]
    other = desk.connect(message => channel.postMessage(message))
    channel.onmessage = e => (e.data?.type === 'leave' ? clearGuest() : other?.receive(e.data))
    channel.onmessageerror = clearGuest
  }
  function invite() {
    if (server) {
      if (!window.open(location.href, '_blank'))
        warning('Разрешите открытие ещё одного окна в браузере.')
      return
    }
    if (guest || shut) return
    if (child && !child.closed) {
      child.focus()
      return
    }
    clearGuest()
    key =
      '#guest-' +
      Array.from(crypto.getRandomValues(new Uint8Array(16)), n =>
        n.toString(16).padStart(2, '0'),
      ).join('')
    const url = new URL(location.href)
    url.hash = key
    child = window.open(url.href, '_blank')
    if (!child) {
      key = null
      warning('Разрешите открытие ещё одного окна в браузере.')
      return
    }
    const start = Date.now()
    timer = setInterval(() => {
      if (child?.closed) clearGuest()
      else if (key && Date.now() - start > 15000) {
        clearGuest()
        warning('Второе окно не подключилось. Откройте его заново.')
      }
    }, 400)
  }
  function send(request) {
    if (shut) return
    if (server) {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(request))
      else disconnect()
    } else if (guest) channel.postMessage(request)
    else host.receive(request)
  }
  window.addEventListener('pagehide', stop, { once: true })
  window.addEventListener('pageshow', e => {
    if (e.persisted && shut) lost()
  })
  if (server) {
    socket = new WebSocket('ws://' + location.host + '/desk')
    socket.onmessage = e => receive(JSON.parse(e.data))
    socket.onclose = disconnect
    socket.onerror = disconnect
  } else if (guest) {
    const start = Date.now()
    if (!window.opener) queueMicrotask(disconnect)
    else {
      const ports = new MessageChannel()
      channel = ports.port1
      let connected = false
      channel.onmessage = e => {
        connected = true
        if (e.data?.type === 'leave') disconnect()
        else receive(e.data)
      }
      channel.onmessageerror = disconnect
      window.opener.postMessage(
        { type: 'garden', key: location.hash },
        location.protocol === 'file:' ? '*' : location.origin,
        [ports.port2],
      )
      timer = setInterval(() => {
        if (!window.opener || window.opener.closed || (!connected && Date.now() - start > 15000))
          disconnect()
      }, 400)
    }
  } else {
    window.addEventListener('message', greet)
    load()
  }
  return { invite, load, send }
}
