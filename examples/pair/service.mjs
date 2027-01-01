import { createSceneRoom } from '@veyra-lang/engine/coedit'
import { sampleScene } from '@veyra-lang/engine/templates'

export function garden() {
  const level = sampleScene('orchard')
  level.name = 'Абрикосовый сад'
  const names = [
    'Пип',
    'Роща',
    'Западный берег',
    'Абрикос',
    'Кипарис',
    'Луговая трава',
    'Первый огонь',
    'Флюгер',
    'Причал',
    'Терраса',
    'Маячок',
    'Второй огонь',
    'Трамплин',
    'Осока',
    'Холм',
    'Восточный берег',
    'Третий огонь',
    'Обсерватория',
    'Красный клён',
    'Тополь',
    'Трава на холме',
    'Мачта',
  ]
  for (let i = 0; i < names.length; i++) level.nodes[i].name = names[i]
  return level
}
// A reliable, ordered transport. Only the first message contains the full
// project. Never broadcast a draft, rejected change or history to a peer.
export function createDesk(input = garden()) {
  const room = createSceneRoom(input)
  const clients = new Map()
  function broadcast(message, skip) {
    for (const [peer, send] of clients)
      if (peer !== skip) send({ ...message, size: room.size, history: peer.state() })
  }
  function connect(send) {
    const peer = room.join()
    clients.set(peer, send)
    const sync = () =>
      send({
        type: 'ready',
        id: peer.id,
        size: room.size,
        history: peer.state(),
        snapshot: room.snapshot(),
      })
    sync()
    broadcast({ type: 'presence' }, peer)
    function receive(request) {
      if (!clients.has(peer)) return
      let result
      try {
        if (request?.type === 'sync') return sync()
        if (request?.type === 'edit') result = peer.commit(request)
        else if (request?.type === 'undo') result = peer.undo()
        else if (request?.type === 'redo') result = peer.redo()
        else throw TypeError('Invalid request.')
      } catch {
        send({ type: 'invalid' })
        return
      }
      if (!result.ok)
        send({
          type: 'conflict',
          action: request.type,
          revision: result.revision,
          conflicts: result.conflicts,
        })
      else if (!result.patch) send({ type: 'same' })
      else broadcast({ type: 'patch', patch: result.patch })
    }
    function leave() {
      if (!clients.delete(peer)) return
      peer.leave()
      broadcast({ type: 'presence' })
    }
    return { receive, leave }
  }
  return {
    connect,
    snapshot: room.snapshot,
    get size() {
      return room.size
    },
  }
}
