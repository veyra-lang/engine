import assert from 'node:assert/strict'
import test from 'node:test'
import { createInputMap } from '@veyra-lang/engine/input'
import { Pad, GamepadState } from '@veyra-lang/engine/gamepad'
import { encodeInput } from '@veyra-lang/engine/play'

const actions = [
  { id: 'jump', keys: ['KeyJ', 'Space'], pad: ['south', 'leftY-'], touches: ['one'] },
  { id: 'turn', keys: ['KeyA'], pad: ['west', 'leftX-'], touches: ['two'] },
]
const idle = { down: 0, pressed: 0, released: 0 }
test('aliases and multiple pointers release the last owner only, retaining fast taps', () => {
  const game = createInputMap(actions)
  assert.equal(game.key('KeyZ', true), false)
  game.key('KeyJ', true)
  game.touch(23, 'one')
  game.touch(24, 'one')
  game.gamepad({ down: Pad.south })
  assert.deepEqual(game.read(), { ...idle, down: 1, pressed: 1 })
  game.key('KeyJ', false)
  game.touch(23, null)
  game.gamepad(null)
  assert.deepEqual(game.read(), { ...idle, down: 1 })
  game.touch(24, 'two')
  assert.deepEqual(game.read(), { down: 2, pressed: 2, released: 1 })
  game.touch(24, null)
  game.key('KeyJ', true)
  game.key('KeyJ', false)
  assert.deepEqual(game.read(false), { ...idle, pressed: 1, released: 3 })
  assert.deepEqual(game.read(), { ...idle, pressed: 1, released: 3 })
  assert.deepEqual(game.read(), idle)
})
test('swaps are atomic and held inputs stay inert until physical release', () => {
  const game = createInputMap(actions)
  game.key('KeyJ', true)
  game.gamepad({ down: Pad.south, leftX: -1 })
  game.touch(12, 'two')
  assert.equal(game.read(false).down, 3)
  assert.throws(() => game.bind('turn', 'keys', 0, 'KeyJ'), /in use/)
  assert.equal(game.read(false).down, 3)
  game.bind('turn', 'keys', 0, 'KeyJ', { swap: true })
  game.bind('turn', 'pad', 0, 'south', { swap: true })
  game.bind('jump', 'touch', 0, 'two', { swap: true })
  assert.deepEqual(game.owner('pad', 'west'), { id: 'jump', slot: 0 })
  assert.deepEqual(game.owner('keys', 'KeyA'), { id: 'jump', slot: 0 })
  game.key('KeyJ', true)
  game.gamepad({ down: Pad.south, leftX: -0.4 })
  game.touch(12, 'two')
  assert.deepEqual(game.read(), idle)
  game.key('KeyJ', false)
  game.gamepad({ down: 0 })
  game.touch(12, null)
  game.key('KeyJ', true)
  game.gamepad({ down: Pad.south })
  assert.deepEqual(game.read(), { ...idle, down: 2, pressed: 2 })
  game.touch(13, 'two')
  assert.equal(game.read().down, 3)
})
test('stick hysteresis and unconsumed standard controller taps survive a slow fixed clock', () => {
  const g = createInputMap(actions)
  for (const [x, down] of [
    [-0.54, 0],
    [-0.55, 2],
    [-0.42, 2],
    [-0.35, 0],
    [-1, 2],
    [1, 0],
  ]) {
    g.gamepad({ down: 0, leftX: x })
    assert.equal(g.read().down, down)
  }
  const pad = new GamepadState()
  const sample = pressed =>
    pad.sample({ mapping: 'standard', buttons: [{ pressed, value: +pressed }], axes: [] })
  sample(true)
  sample(false)
  g.gamepad(pad.read())
  assert.deepEqual(g.read(), { ...idle, pressed: 1, released: 1 })
  g.gamepad(pad.read())
  assert.deepEqual(g.read(), idle)
  g.gamepad({ down: Pad.south })
  g.read()
  g.gamepad(null)
  assert.deepEqual(g.read(), { ...idle, released: 1 })
})
test('a saved map changes the device, keeping the recorded command stable', () => {
  const g = createInputMap(actions)
  const play = key => {
    g.key(key, true)
    const word = g.read().down
    g.key(key, false)
    g.read()
    return word
  }
  const old = play('Space')
  g.bind('jump', 'keys', 1, 'KeyF')
  const copy = JSON.parse(JSON.stringify(g.snapshot()))
  g.defaults()
  assert.equal(play('Space'), old)
  g.restore(copy)
  copy.actions[0].keys.splice(0)
  assert.equal(play('Space'), 0)
  assert.equal(play('KeyF'), old)
  assert.equal(old, encodeInput({ actions }, { actions: ['jump'] }))
  g.bind('turn', 'keys', 1, 'KeyG')
  assert.equal(play('KeyG'), 2)
  g.bind('turn', 'keys', 1, null)
  assert.equal(play('KeyG'), 0)
})
test('invalid imports and mutations preserve all controls and pending edges', () => {
  const g = createInputMap(actions)
  const s = g.snapshot()
  g.key('Space', true)
  const actionsBefore = g.read(false)
  for (const change of [
    data => (data.format = 'unrelated'),
    data => data.actions.reverse(),
    data => data.actions[0].keys.push('KeyA'),
    data => data.actions[1].pad.push('missing'),
    data => data.actions[1].touch.push('__proto__'),
    data => (data.actions[1].keys.length = 99),
    data => (data.actions.length = 1),
    data => (data.actions[0].id = 'changed'),
  ]) {
    const bad = structuredClone(s)
    change(bad)
    assert.throws(() => g.restore(bad))
  }
  for (const fn of [
    () => g.bind('unknown', 'keys', 1, 'KeyX'),
    () => g.bind('jump', 'pad', -1, 'east'),
    () => g.bind('turn', 'pad', 2, 'south', { swap: true }),
    () => g.bind('turn', 'touch', 0, '__proto__'),
    () => g.touch(0, 'unknown'),
    () => g.gamepad({ down: 0, leftX: NaN }),
    () => g.gamepad({ down: 65536 }),
    () => createInputMap(actions, { release: 0.71 }),
    () => createInputMap([...actions, ...actions]),
  ])
    assert.throws(fn)
  assert.deepEqual(g.snapshot(), s)
  assert.deepEqual(g.read(), actionsBefore)
})
test('32 contacts and the 30th action are bounded', () => {
  const g = createInputMap(
    Array.from({ length: 30 }, (_, i) => ({ id: 'a' + i, touches: ['id' + i] })),
  )
  for (let i = 0; i < 32; i++) g.touch(i, 'id29')
  assert.equal(g.read().pressed, 1 << 29)
  assert.throws(() => g.touch(33, 'id29'))
  g.reset(true)
  assert.throws(() => g.touch(33, 'id29'))
  for (let i = 0; i < 32; i++) g.touch(i, null)
  g.touch(33, 'id29')
  assert.equal(g.read().down, 1 << 29)
})
