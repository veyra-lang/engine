import test from 'node:test'
import assert from 'node:assert/strict'
import { GamepadState, Pad, characterControls } from '../packages/engine/gamepad/index.mjs'
import {
  createCharacter,
  replayCharacter,
  readRecording,
  standaloneCharacter,
} from '../packages/engine/character/index.mjs'
import { load } from '@veyra-lang/veyra'
import { controls as K, machine } from '../web/wheel/runtime.mjs'
import { driveWheel } from '../web/wheel/input.mjs'
import { compileWheel } from '../web/wheel/compile.mjs'
import { rehearsals } from '../tools/wheel-routes.mjs'

const sample = (axes, down = 0, lt = 0, rt = 0) => ({
  mapping: 'standard',
  connected: true,
  axes,
  buttons: Array.from({ length: 16 }, (_, i) => ({
    pressed: !!(down & (1 << i)),
    value: i === 6 ? lt : i === 7 ? rt : Number(!!(down & (1 << i))),
  })),
})

test('all six wheel lines finish at the keyboard tick with the same contacts, flags and awards', () => {
  const wasm = compileWheel()
  const keyboard = machine(wasm),
    controller = machine(wasm)
  for (const plan of rehearsals(keyboard)) {
    const state = new GamepadState()
    keyboard.start(plan.id)
    controller.start(plan.id)
    for (const [ticks, mask] of plan.actions) {
      const x = Number(!!(mask & K.right)) - Number(!!(mask & K.left))
      const lean = Number(!!(mask & K.leanRight)) - Number(!!(mask & K.leanLeft))
      const button = mask & K.jump ? Pad.south : 0
      const packet = sample(
        [x, 0, lean, 0],
        button,
        Number(!!(mask & K.brake)),
        Number(!!(mask & K.forward)),
      )
      // Vary display-to-tick ratios while the same analogue positions are held.
      for (let j = 0; j < ticks; j++) {
        if (j % 3 === 0) state.sample(packet)
        keyboard.e.advance(mask)
        driveWheel(controller.e, 0, 0, state.read())
      }
      for (const field of [
        'cx',
        'cs',
        'cy',
        'lean',
        'grounded',
        'phase',
        'found',
        'clock',
        'flags',
        'falls',
        'bumps',
        'result',
      ])
        assert.equal(controller.s[field], keyboard.s[field], field + ' on ' + plan.id)
    }
    assert.equal(controller.s.result, plan.ticks)
    assert.equal(controller.s.skipPath, plan.short)
    assert.equal(controller.e.awards(), 7)
  }
})

test('both analogue shoulders can blend with steering and a simultaneous jump', () => {
  const s = new GamepadState({ deadzone: 0.2, triggerZone: 0 })
  s.sample(sample([-0.6, 0, 0.4, 0], Pad.south, 0.35, 0.7))
  const calls = []
  const motor = {
    drive(...p) {
      calls.push(p)
    },
    advance(k) {
      calls.push(k)
    },
  }
  driveWheel(motor, 0, 0, s.read())
  const [roll, x, lean, brake, air] = calls[0]
  assert.ok(Math.abs(roll - 0.7) < 1e-6 && Math.abs(brake - 0.35) < 1e-6)
  assert.ok(Math.abs(x + 0.5) < 1e-6 && Math.abs(lean - 0.25) < 1e-6)
  assert.equal(air, true)
  driveWheel(motor, K.forward | K.left | K.brake | K.leanRight, -0.5, s.read())
  assert.deepEqual(calls[1], [1, -1, 1, 1, true])
  driveWheel(motor, K.forward, 0)
  assert.equal(calls[2], K.forward)
  driveWheel(motor, K.retry, 0.4, s.read())
  assert.equal(calls[3], K.retry)
})

test('a standard pad flies the courier through the gate and exports an ordinary deterministic take', () => {
  const player = createCharacter()
  const pad = new GamepadState()
  const poses = new Set()
  for (let i = 0; i < 1150 && !player.s.victory; i++) {
    const s = player.s
    const low = s.pz < 2.1 && s.pz > -0.7
    const wing = s.pz < -8.1 && s.pz > -24 && !s.grounded && s.hangTime > 12
    pad.sample(sample([0, -1], (low ? Pad.east : 0) | (wing ? Pad.south : 0)))
    player.step(characterControls(pad.read()))
    poses.add(player.pose)
  }
  assert.ok(poses.has('low') && poses.has('glide') && poses.has('land'))
  assert.ok(player.s.victory > 0)
  assert.equal(player.s.deaths, 0)
  assert.equal(player.s.collected, 3)
  const raw = JSON.stringify(player.recording())
  assert.doesNotMatch(raw, /gamepad|inputDevice|mapping|deadzone/i)
  const recording = readRecording(JSON.parse(raw))
  assert.equal(recording.format, 'veyra.character.take.1')
  const replay = replayCharacter(recording)
  for (const key of [
    'tick',
    'px',
    'py',
    'pz',
    'collected',
    'victory',
    'birdX',
    'birdY',
    'lensX',
    'lensY',
    'poseCode',
  ])
    assert.equal(replay.s[key], player.s[key], key)
  const program = load(standaloneCharacter(recording))
  assert.equal(program.call('performTake'), player.s.tick)
})

test('camera, trigger and chord inputs keep the same motion through a JSON round trip', () => {
  const player = createCharacter()
  const control = new GamepadState()
  for (let tick = 0; tick < 200; tick++) {
    const bend = Math.sin(tick / 14)
    const buttons = tick === 25 ? Pad.south : tick > 170 ? Pad.north : 0
    control.sample(
      sample(
        [0.3, -0.62, 0.45, bend],
        buttons,
        tick > 112 && tick < 160 ? 0.76 : 0,
        tick < 60 ? 0.9 : 0,
      ),
    )
    const input = characterControls(control.read())
    if (tick === 0) {
      assert.ok(input.right > 0 && input.forward > 0 && input.turn < 0)
      assert.ok(input.run)
    }
    if (tick === 25) assert.ok(input.jump && input.glide)
    if (tick === 147) assert.ok(input.crouch)
    if (tick === 190) assert.ok(input.track)
    player.step(input)
  }
  const take = player.recording()
  assert.ok(take.segments.some(row => row[3] !== 0 && row[4] !== 0))
  const saved = replayCharacter(JSON.parse(JSON.stringify(take)))
  assert.deepEqual(saved.point(), player.point())
  assert.deepEqual(saved.camera(), player.camera())
  assert.deepEqual(saved.recording().segments, take.segments)
})
