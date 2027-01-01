import { connectMatch } from '@veyra-lang/engine/rooms'
import { machine } from '../../packages/engine/rooms/machine.mjs'
import { board } from '../../web/studio/rollback/arena.mjs'
const $ = id => document.getElementById(id)
const bytes = Uint8Array.from(atob(__WASM__), ch => ch.charCodeAt(0))
const game = { ...__CONFIG__, module: new WebAssembly.Module(bytes) }
const online = __ONLINE__
const view = board($('race'))
const initial = machine(game).snapshot(0)
const total = game.config.frames
const lead = online ? 6 : 3
let next = 0,
  participant,
  wire = null,
  queued = 0,
  last = 0,
  recording = null,
  mode = 'idle',
  roomDone = false
const format = n => n.toLocaleString('ru-RU')
function render() {
  next = 0
  const snap = participant?.snapshot() ?? initial
  const seat = participant?.seat ?? 0
  view.draw(snap, { seat, unit: 'СЕК' })
  $('score1').textContent = snap.fields['moth.score'][0]
  $('score2').textContent = snap.fields['moth.score'][1]
  $('ahead').textContent = String(snap.tick - snap.confirmed)
  $('roll').textContent = format(participant?.stats.corrections ?? 0)
  $('tick').textContent = format(snap.confirmed) + ' / ' + format(total)
  $('tick').dataset.value = snap.confirmed
  $('track').style.setProperty('--progress', (100 * snap.confirmed) / total + '%')
  $('boost').style.setProperty('--charge', 100 * (1 - snap.fields['moth.wait'][seat] / 84) + '%')
}
function queue() {
  if (!next) next = requestAnimationFrame(render)
}
function change(to, message) {
  mode = to
  document.body.dataset.mode = to
  $('message').textContent = message
  $('buttons').hidden = mode !== 'playing'
  $('play').hidden = mode === 'playing' || mode === 'waiting'
  $('leave').hidden = mode !== 'playing' && mode !== 'waiting'
  $('help').hidden = mode === 'playing'
  $('save').hidden = !recording
  $('start').firstChild.textContent = recording
    ? 'Ещё раз '
    : online
      ? 'Найти соперника '
      : 'Начать гонку '
  const seat = participant?.seat
  $('one').textContent = seat === 0 ? 'Вы' : 'Янтарь'
  $('two').textContent = seat === 1 ? 'Вы' : online ? 'Мята' : 'Пилот'
  queue()
}
function cleanup() {
  const active = wire
  wire = null
  active?.stop()
}
function clear() {
  cleanup()
  participant?.dispose()
  participant = null
  recording = null
  queued = last = 0
  roomDone = false
  delete document.body.dataset.result
}
function cancel(message) {
  clear()
  change('idle', message)
}
function advance() {
  while (participant.tick < Math.min(total, participant.confirmed + lead)) {
    const send = queued & ~last
    const cmd = participant.predict(send)
    if (!cmd) break
    last = send
    queued &= ~send
    wire.send(cmd)
  }
}
function receive(packet) {
  if (packet.type === 'fault') throw Error('Simulation failed.')
  if (packet.type === 'waiting') return
  if (packet.type === 'start') {
    if (participant) throw Error('Already playing.')
    participant = connectMatch(game, packet.welcome)
    change(
      'playing',
      participant.seat === 0 ? 'Вы — мотылёк № 1, янтарный.' : 'Вы — мотылёк № 2, мятный.',
    )
    advance()
  } else if (packet.type === 'frame') {
    participant.receive(packet.frame)
    advance()
    queue()
  } else if (packet.type === 'end') {
    const snap = participant.snapshot()
    if (
      snap.confirmed !== total ||
      snap.hash !== packet.hash ||
      snap.values.winner !== packet.winner
    )
      throw Error('Final state mismatch.')
    recording = participant.recording()
    document.body.dataset.result = String(snap.hash)
    roomDone = true
    cleanup()
    const won = snap.values.winner
    const result =
      won === 3 ? 'Ничья' : won & (1 << participant.seat) ? 'Победа!' : 'Соперник победил'
    change('done', result + ' · ' + format(total) + ' шагов подтверждены')
  }
}
function play() {
  clear()
  change(
    'waiting',
    online
      ? 'Ждём второго игрока. Откройте этот же адрес в другой вкладке.'
      : 'Готовим гонку с пилотом…',
  )
  const fail = () => {
    if (wire === current && !roomDone) cancel('Матч прервался. Начните новую гонку.')
  }
  let current
  const read = e => {
    if (wire !== current) return
    try {
      receive(typeof e.data === 'string' ? JSON.parse(e.data) : e.data)
    } catch (error) {
      console.error(error)
      fail()
    }
  }
  try {
    if (online) {
      const socket = new WebSocket('ws://' + location.host + '/match/' + game.game)
      wire = current = {
        send: value => socket.send(JSON.stringify(value)),
        stop: () => socket.close(),
      }
      socket.onmessage = read
      socket.onerror = socket.onclose = fail
    } else {
      const src = URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }))
      let worker
      try {
        worker = new Worker(src)
      } finally {
        URL.revokeObjectURL(src)
      }
      wire = current = { send: value => worker.postMessage(value), stop: () => worker.terminate() }
      worker.onmessage = read
      worker.onerror = fail
      worker.postMessage({ ...__CONFIG__, bytes })
    }
  } catch {
    cancel('Не удалось запустить матч. Проверьте доступ к WebAssembly и Web Worker.')
  }
}
$('start').onclick = play
$('leave').onclick = () => cancel('Вы вышли из матча.')
$('help').onclick = () => $('guide').showModal()
$('close').onclick = () => $('guide').close()
$('save').onclick = () => {
  if (!recording) return
  const src = URL.createObjectURL(
    new Blob([JSON.stringify(recording)], { type: 'application/json' }),
  )
  const a = document.body.appendChild(document.createElement('a'))
  a.href = src
  a.download = 'Lantern-Circuit.rollback.json'
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(src), 30000)
}
const hit = bit => {
  if (mode === 'playing') queued |= bit
}
$('shift').onclick = () => hit(1)
$('boost').onclick = () => hit(2)
window.addEventListener('keydown', e => {
  if (mode !== 'playing' || e.altKey || e.ctrlKey || e.metaKey) return
  const key = { KeyW: 1, ArrowUp: 1, Space: 2 }[e.code]
  if (!key) return
  if (e.code === 'Space' && e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible'))
    return
  e.preventDefault()
  if (!e.repeat) hit(key)
})
$('transport').textContent = online ? 'Сервер · WebSocket' : 'Тренировка · без сети'
$('pair').textContent = online
  ? 'Откройте этот адрес в двух окнах и нажмите «Найти соперника» в каждом.'
  : 'Сейчас вы играете против пилота в отдельном потоке. Для двух игроков запустите из папки движка команду node examples/rooms/server.mjs и откройте адрес из терминала в двух вкладках.'
change(
  'idle',
  online
    ? 'Откройте этот адрес в двух вкладках для парной игры.'
    : '20 секунд · Вы и компьютерный пилот',
)
const size = new ResizeObserver(queue)
size.observe($('stage'))
window.addEventListener('pagehide', e => {
  clear()
  if (!e.persisted) {
    size.disconnect()
    cancelAnimationFrame(next)
    view.clear()
  } else change('idle', 'Начните новую гонку.')
})
document.body.dataset.ready = 'true'
