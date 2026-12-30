import { file } from './files.mjs'
import { tracks, rinds } from './foley-profiles.mjs'
import { band } from './tune.mjs'
const tau = Math.PI * 2
const sat = x => Math.max(0, Math.min(1, x))

// Original dry recordings in files/foley. Mono, 22,050 Hz, logarithmic 8-bit
// samples. Always decode locally: sound stays available in a single-file game.
function sample(ctx, name) {
  const bytes = file('foley/' + name + '.bin')
  const buffer = ctx.createBuffer(1, bytes.length, 22050)
  const pcm = buffer.getChannelData(0)
  for (let i = 0; i < bytes.length; i++) {
    const v = bytes[i] - 128
    pcm[i] = (Math.sign(v) * (256 ** (Math.abs(v) / 127) - 1)) / 255
  }
  return buffer
}

// The dirt under the rind is continuous. Two shared noise channels and a
// separate scrape channel avoid queuing a fresh rolling source each frame.
function rolling(ctx, bed, mix, q) {
  const src = ctx.createBufferSource(),
    tone = ctx.createBiquadFilter(),
    level = ctx.createGain()
  tone.type = 'bandpass'
  tone.Q.value = q
  level.gain.value = 0
  src.buffer = bed
  src.loop = true
  src.connect(tone).connect(level).connect(mix)
  src.start(0, (q * 0.307) % 1)
  return { src, tone, level }
}

export function foley(make = () => new AudioContext()) {
  let ctx,
    bus,
    output,
    grain,
    core,
    scrape,
    enabled = false,
    closed = false
  let seq = -1,
    lastCoins = 0,
    previous = -1,
    lastBoard = -1,
    floor = tracks[16],
    rind = rinds[0]
  let wheel = 0,
    oldSide = 0,
    lastSpin = 0,
    lastCS = 0,
    joint = 0,
    turn = 0,
    velocity = 0,
    wash = 0
  let lastBump = -1,
    lastTrim = -1,
    impulse = 0,
    weight = 0
  let noise,
    players = null,
    musicOn = false,
    tap = null
  const samples = new Map(),
    alive = new Set()
  const voices = []
  const playing = () =>
    enabled &&
    !closed &&
    !!ctx &&
    (ctx.state === 'running' || (!!ctx.startRendering && ctx.state === 'suspended'))
  function prepare() {
    if ((!enabled && !musicOn) || closed) return
    if (!ctx) {
      try {
        ctx = make()
        output = ctx.createDynamicsCompressor()
        output.threshold.value = -16
        output.ratio.value = 5
        output.attack.value = 0.003
        output.release.value = 0.15
        output.connect(ctx.destination)
        bus = ctx.createGain()
        bus.gain.value = 0.796
        bus.connect(output)
        const bed = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.829), ctx.sampleRate)
        noise = bed
        const pcm = bed.getChannelData(0)
        let seed = 33974
        for (let i = 0; i < pcm.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
          pcm[i] = seed / 2147483648 - 1
        }
        grain = rolling(ctx, bed, bus, 0.833)
        core = rolling(ctx, bed, bus, 1.773)
        scrape = rolling(ctx, bed, bus, 0.653)
        voices.push(grain, core, scrape)
      } catch {
        enabled = false
        ctx?.close?.()?.catch(() => {})
        ctx = null
        return
      }
    }
    if (!ctx.startRendering && (ctx.state === 'suspended' || ctx.state === 'interrupted'))
      ctx.resume().catch(() => {})
  }
  function hit(name, pitch, level, time, delay = 0) {
    if (!playing() || level <= 0.0001 || (!ctx.startRendering && alive.size >= 24)) return
    if (!samples.has(name)) samples.set(name, sample(ctx, name))
    const part = ctx.createBufferSource(),
      amp = ctx.createGain()
    part.buffer = samples.get(name)
    // Slight, repeatable changes in contact angle. No randomness enters the motor.
    impulse = (impulse + 1) % 29
    part.playbackRate.value = pitch * (0.962 + 0.006 * ((impulse * 7) % 13))
    amp.gain.value = level
    part.connect(amp).connect(bus)
    alive.add(part)
    part.onended = () => {
      alive.delete(part)
      part.disconnect()
      amp.disconnect()
    }
    part.start(time + delay)
  }

  function fire(kind, power = 0, at = ctx?.currentTime) {
    if (!playing()) return
    switch (kind) {
      case 1:
        hit('clink', 1.72, 0.41, at)
        break
      case 2:
        hit('creak', 1.06, 0.28, at)
        hit('pop', 1.32, 0.37, at, 0.048)
        break
      case 3:
        hit('wood', 1.43, 0.44, at)
        hit('glass', 1.23, 0.316, at, 0.071)
        break
      case 4:
        hit('clack', 0.53, 0.61, at)
        hit('nut', 0.888, 0.377, at, 0.069)
        break
      case 5:
        hit('brush', 0.44, 0.516, at)
        hit('pop', 0.36, 0.41, at, 0.127)
        break
      case 6:
        hit('felt', 0.95, 0.36, at)
        break
      case 7:
        hit('rattle', 0.93, 0.36, at)
        hit('glass', 1.182, 0.372, at, 0.203)
        break
      case 9:
        hit('porcelain', 1.82, 0.169, at)
        break
      case 10:
        if (power === 10) hit('brush', 1.4, 0.51, at)
        else if (power === 11) hit('peel', 1.053, 0.45, at)
        else if (power === 12) hit('glass', 1.062, 0.314, at)
        else hit('knock', 0.833, 0.493, at)
        hit('clink', 1.42, 0.248, at, 0.038)
        break
    }
  }

  // Read every simulation contact, even on a frame which contains several
  // ticks. Quantize impacts to distance travelled and an angle on the wheel.
  function observe(s, d, at = ctx?.currentTime) {
    if (!playing()) return
    const id = s.grounded && s.phase === 0 ? s.support : -1
    const surface = id < 0 ? -1 : d.kind[id]
    if (seq !== s.sequence) {
      seq = s.sequence
      if (s.signal) fire(s.signal, s.lastPower, at)
    }
    if (s.pocket !== lastCoins) {
      if (s.pocket > lastCoins && s.prizeAge < 23) fire(9, 0, at)
      lastCoins = s.pocket
    }
    if (surface < 0 || !tracks[surface]) {
      if (previous >= 0 && s.phase === 0 && s.vy > 1) hit(rind[1], rind[2] * 1.17, 0.145, at)
      velocity = 0
      wash = 0
      previous = -1
      lastBoard = -1
      oldSide = 0
      return
    }
    floor = tracks[surface]
    const dropping = previous < 0 && s.touchdown > 0
    const tipping = !!s.side && !oldSide
    const speed = Math.hypot(s.pace, s.slip)
    const angular = Math.abs(s.spin)
    velocity = sat(speed / 9.6)
    wash = sat(Math.abs(s.slip) * 0.483 + (s.side ? 0.692 : 0) + sat(s.brakeTime / 22) * 0.381)
    weight = sat(s.charge)
    if (dropping || tipping) {
      const force = tipping ? 0.704 : 0.19 + 0.81 * sat(s.impact)
      hit(floor[2], floor[3] * (1.041 - 0.292 * force), (0.28 + 0.55 * force) * floor[4], at)
      hit(rind[1], rind[2] * (1.088 - 0.23 * force), rind[4] * (0.385 + 0.633 * force), at, 0.013)
      hit('wood', 0.416, 0.453 * force, at)
      lastBump = lastTrim = at
      joint = 0
    } else if (previous >= 0 && id !== lastBoard && speed > 0.35) {
      hit(floor[2], floor[3], floor[4] * (0.08 + 0.261 * velocity), at)
      joint = 0
      lastBump = at
    }
    if (previous >= 0) {
      const ds = Math.abs(s.cs - lastCS)
      const da = Math.abs(s.rolling - lastSpin)
      // Respawns and angle wraps are not real distances. Slow lateral
      // slides disturb loose crumbs but need not sound like a full rotation.
      if (ds < 0.5) joint += ds
      if (da < 0.5 && !s.side) turn += da
    }
    if (joint >= floor[5]) {
      joint %= floor[5]
      if (at - lastBump > 0.079 && velocity > 0.047) {
        hit(
          floor[2],
          floor[3] * (0.836 + 0.336 * velocity),
          floor[4] * (0.041 + 0.108 * velocity),
          at,
        )
        lastBump = at
      }
    }
    if (turn >= tau / rind[3]) {
      turn %= tau / rind[3]
      if (at - lastTrim > 0.133 && angular > 0.55 && velocity > 0.066) {
        hit(
          rind[1],
          rind[2] * (0.88 + 0.264 * velocity),
          rind[4] * (0.114 + 0.295 * velocity),
          at,
          0.009,
        )
        lastTrim = at
      }
    }
    lastBoard = id
    previous = surface
    oldSide = s.side
    lastSpin = s.rolling
    lastCS = s.cs
  }
  function layer(voice, frequency, level, q, at) {
    voice.tone.frequency.setTargetAtTime(Math.min(frequency, ctx.sampleRate * 0.425), at, 0.026)
    voice.tone.Q.setTargetAtTime(q, at, 0.027)
    voice.level.gain.setTargetAtTime(level, at, level > 0 ? 0.031 : 0.009)
  }
  function mix(at = ctx?.currentTime) {
    if (!playing()) return
    const v = velocity,
      pressure = Math.sqrt(v) * (0.736 + v * 0.328) * floor[4]
    const low = 1 - 0.231 * weight,
      cycle = 0.898 + 0.102 * Math.cos(lastSpin * rind[3])
    layer(grain, low * floor[0] * (0.643 + 1.092 * v), 0.073 * pressure * cycle, floor[1], at)
    layer(
      core,
      low * rind[0] * (0.775 + 0.772 * v),
      0.102 * pressure * (0.74 + rind[4]) * (1.9 - cycle),
      1.85 + 1.03 * rind[4],
      at,
    )
    layer(
      scrape,
      Math.max(926, floor[6] * floor[0]) * (0.73 + 0.825 * v),
      0.151 * pressure * wash,
      0.86,
      at,
    )
  }
  function stop() {
    velocity = wash = joint = turn = 0
    previous = -1
    lastBoard = -1
    oldSide = 0
    lastBump = lastTrim = -1
    if (!ctx) return
    for (const v of voices) {
      v.level.gain.cancelScheduledValues(ctx.currentTime)
      v.level.gain.setTargetAtTime(0, ctx.currentTime, 0.009)
    }
  }
  function set(on) {
    enabled = !!on
    if (enabled) prepare()
    else stop()
    if (ctx && bus) {
      bus.gain.setTargetAtTime(enabled ? 0.796 : 0, ctx.currentTime, 0.009)
      if (!enabled) for (const part of alive) part.stop(ctx.currentTime + 0.042)
    }
  }
  // Music has its own switch and shares one limiter with the effects.
  function tune() {
    if (!musicOn || closed) return null
    prepare()
    if (!ctx) return null
    players ??= band(ctx, output, noise)
    return players
  }
  function setMusic(on) {
    musicOn = !!on
    if (musicOn) tune()?.set(true)
    else players?.set(false)
  }
  // The clip recorder listens after the limiter.
  function stream() {
    if (!ctx?.createMediaStreamDestination) return null
    if (!tap) {
      tap = ctx.createMediaStreamDestination()
      output.connect(tap)
    }
    return tap.stream
  }
  function equip(id) {
    stop()
    wheel = rinds[id] ? id : 0
    rind = rinds[wheel]
    seq = 0
    lastCoins = 0
  }
  function audition(id) {
    if (!playing() || !rinds[id]) return
    const [, type, rate, , level] = rinds[id]
    hit(type, rate, 0.346 + level * 0.38, ctx.currentTime)
  }
  function destroy() {
    if (closed) return
    stop()
    closed = true
    for (const source of alive) source.stop()
    for (const v of voices) v.src.stop()
    alive.clear()
    voices.length = 0
    samples.clear()
    ctx?.close?.()?.catch(() => {})
  }
  return {
    set,
    prepare,
    fire,
    observe,
    mix,
    stop,
    equip,
    audition,
    destroy,
    tune,
    setMusic,
    stream,
    get ready() {
      return playing()
    },
    get id() {
      return wheel
    },
    get surface() {
      return previous
    },
    get voices() {
      return voices.length + alive.size
    },
  }
}
