import { level } from './settings.mjs'
import { sample, sampleRate, voiceLimit } from './pcm.mjs'

// The camera looks down local -Z. Remove inherited scale and shear before
// measuring distance or projecting onto the listener's horizontal plane.
// Sources and listeners may also be plain application-owned positions.
const forward = Object.freeze({ x: 0, y: 0, z: -1 })
const up = Object.freeze({ x: 0, y: 1, z: 0 })
function point(x, y, z) {
  if (![x, y, z].every(v => Number.isFinite(v) && Math.abs(v) <= 1e12))
    throw RangeError('Expected finite XYZ coordinates in world units.')
  return { x, y, z }
}
function unit(x, y, z) {
  const n = Math.hypot(x, y, z)
  if (!(n > 1e-10 && Number.isFinite(n)))
    throw RangeError('Sound orientation must have independent forward and up axes.')
  return { x: x / n, y: y / n, z: z / n }
}
const cross = (a, b) => unit(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
const dot = (a, x, y, z) => a.x * x + a.y * y + a.z * z
function pose(target, axes) {
  if (!target || typeof target !== 'object')
    throw TypeError('Expected a sound position or scene node.')
  let position, f, u
  if (typeof target.updateWorldMatrix === 'function') {
    target.updateWorldMatrix(true, false)
    const m = target.matrixWorld.elements
    position = point(m[12], m[13], m[14])
    if (axes) {
      f = unit(-m[8], -m[9], -m[10])
      u = unit(m[4], m[5], m[6])
    }
  } else {
    const p = target.position ?? target
    position = point(p.x, p.y, p.z)
    if (axes) {
      const a = target.forward ?? forward,
        b = target.up ?? up
      f = unit(a.x, a.y, a.z)
      u = unit(b.x, b.y, b.z)
    }
  }
  if (!axes) return position
  const r = cross(f, u)
  return { ...position, f, r, u: cross(r, f) }
}
function positive(v, name, max) {
  if (!Number.isFinite(v) || v < 1e-6 || v > max) throw RangeError('Invalid ' + name + '.')
  return v
}
function settings({ referenceDistance = 1, rolloff = 1, cone } = {}) {
  const cfg = {
    referenceDistance: positive(referenceDistance, 'reference distance', 1e9),
    rolloff: level(rolloff, 'Rolloff', 100),
    cone: null,
  }
  if (cone !== undefined) {
    const { inner, outer, outerGain = 0 } = cone
    if (level(inner, 'Inner angle', 360) > level(outer, 'Outer angle', 360))
      throw RangeError('Inner angle must not exceed outer angle.')
    cfg.cone = { inner, outer, outerGain: level(outerGain) }
  }
  return cfg
}
function project(l, source, cfg) {
  const p = pose(source, !!cfg.cone)
  const dx = p.x - l.x,
    dy = p.y - l.y,
    dz = p.z - l.z
  const distance = Math.hypot(dx, dy, dz)
  const x = dot(l.r, dx, dy, dz),
    y = dot(l.u, dx, dy, dz),
    z = -dot(l.f, dx, dy, dz)
  const rho = Math.hypot(x, z)
  const pan = rho > distance * 1e-9 ? Math.min(1, Math.max(-1, x / rho)) : 0
  let gain = 1 / (1 + cfg.rolloff * Math.max(0, distance / cfg.referenceDistance - 1))
  if (cfg.cone && distance > 0) {
    const { inner, outer, outerGain } = cfg.cone
    const cosine = -dot(p.f, dx, dy, dz) / distance
    const angle = (Math.acos(Math.max(-1, Math.min(1, cosine))) * 360) / Math.PI
    if (angle > inner)
      gain *= angle >= outer ? outerGain : 1 + ((outerGain - 1) * (angle - inner)) / (outer - inner)
  }
  return {
    x,
    y,
    z,
    distance,
    pan,
    gain,
    left: gain * Math.sqrt((1 - pan) * 0.5),
    right: gain * Math.sqrt((1 + pan) * 0.5),
  }
}
export function spatialLevels(listener, source, options) {
  return project(pose(listener, true), source, settings(options))
}

// Convert the gain of an existing cue to the new listener frame instead
// of applying a second pan. Use with renderPCM or any SoundOutput.
export function positionCue(cue, listener, source, options) {
  const { left, right } = spatialLevels(listener, source, options)
  for (const gain of [cue.left, cue.right])
    if (!Number.isInteger(gain) || gain < 0 || gain > 32768)
      throw RangeError('Invalid stereo gain.')
  const power = Math.min(32768, Math.hypot(cue.left, cue.right))
  return Object.freeze({ ...cue, left: Math.round(left * power), right: Math.round(right * power) })
}

function audioBuffer(ctx, clip) {
  if (typeof clip === 'string') {
    const pcm = sample(clip)
    const buffer = ctx.createBuffer(1, pcm.length, sampleRate)
    const out = buffer.getChannelData(0)
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768
    return buffer
  }
  if (
    !(clip?.samples instanceof Float32Array) ||
    !Number.isInteger(clip.rate) ||
    clip.rate < 8000 ||
    clip.rate > 96000 ||
    !clip.samples.length ||
    clip.samples.length > clip.rate * 30
  )
    throw TypeError('Use mono Float32 samples of up to 30 seconds at 8000 to 96000 Hz.')
  if (!clip.samples.every(v => v >= -1 && v <= 1)) throw RangeError('Expected normalized samples.')
  const buffer = ctx.createBuffer(1, clip.samples.length, clip.rate)
  buffer.getChannelData(0).set(clip.samples)
  return buffer
}

// A board owns a bounded number of voices. All timing and movement here
// are presentation-only. Never mutate a shared context's AudioListener.
export function createSpatialAudio(
  listener,
  {
    context,
    model = 'equalpower',
    groups = ['effects'],
    limit = voiceLimit,
    smoothing = 0.012,
    volume = 1,
  } = {},
) {
  pose(listener, true)
  if (!['equalpower', 'HRTF'].includes(model)) throw RangeError('Choose equalpower or HRTF.')
  if (!Number.isInteger(limit) || limit < 1 || limit > 64)
    throw RangeError('Expected 1 to 64 voices.')
  if (
    !Array.isArray(groups) ||
    !groups.length ||
    groups.length > 32 ||
    new Set(groups).size !== groups.length ||
    Array.from(groups).some(k => typeof k !== 'string' || !k.trim() || k.length > 64)
  )
    throw RangeError('Use 1 to 32 unique sound group names.')
  level(smoothing, 'Smoothing', 1)
  let ctx = context,
    closed = false,
    master,
    enabled = false
  const cache = new Map(),
    voices = new Set(),
    targets = new WeakMap()
  const main = { gain: level(volume) }
  const buses = new Map(groups.map(name => [name, { gain: 1 }]))
  const primary = groups[0]
  function check() {
    if (closed) throw Error('Spatial audio is disposed.')
  }
  function change(param, value, snap = false) {
    if (!param || targets.get(param) === value) return
    const now = ctx.currentTime
    if (!smoothing || snap) param.setValueAtTime(value, now)
    else param.setTargetAtTime(value, now, smoothing)
    targets.set(param, value)
  }
  const group = name => {
    const bus = buses.get(name)
    if (!bus) throw RangeError('Unknown spatial sound group.')
    return bus
  }
  function control(bus, value) {
    check()
    bus.gain = level(value)
    change(bus.node?.gain, bus.gain)
  }
  async function resume() {
    if (closed) return false
    if (!ctx) {
      const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext
      if (!Audio) return false
      ctx = new Audio({ latencyHint: 'interactive' })
    }
    if (ctx.state === 'closed') return false
    if (!master) {
      master = main.node = ctx.createGain()
      change(master.gain, main.gain, true)
      master.connect(ctx.destination)
      for (const bus of buses.values()) {
        bus.node = ctx.createGain()
        change(bus.node.gain, bus.gain, true)
        bus.node.connect(master)
      }
    }
    if (ctx.state === 'suspended' && !ctx.startRendering) await ctx.resume()
    enabled = !closed && (ctx.state === 'running' || typeof ctx.startRendering === 'function')
    return enabled
  }
  function detach(v, stop) {
    if (!voices.delete(v)) return
    v.source.onended = null
    if (stop) v.source.stop()
    for (const node of v.nodes) node.disconnect()
    v.target = null
    v.nodes.length = 0
    v.input = v.source = v.left = v.right = v.panner = v.trim = null
  }
  function clear() {
    for (const v of voices) detach(v, true)
  }
  function place(v, levels, first) {
    v.levels = levels
    if (model === 'equalpower') {
      change(v.left.gain, levels.left, first)
      change(v.right.gain, levels.right, first)
    } else {
      // Use unit directions. Inverse-distance and source directivity
      // are identical to the equal-power and offline paths.
      const distance = levels.distance
      const x = distance ? levels.x / distance : 0,
        y = distance ? levels.y / distance : 0,
        z = distance ? levels.z / distance : -1
      const p = v.panner
      if (p.positionX) {
        change(p.positionX, x, first)
        change(p.positionY, y, first)
        change(p.positionZ, z, first)
      } else p.setPosition(x, y, z)
      change(v.trim.gain, levels.gain, first)
    }
  }
  function play(clip, target, options = {}) {
    check()
    if (!enabled || ctx.state === 'closed')
      throw Error('Resume spatial audio before playing sounds.')
    const { loop = false, volume = 1, group: name = primary, rate = 1 } = options
    if (typeof loop !== 'boolean') throw TypeError('Expected a boolean loop flag.')
    level(volume)
    if (rate < 0.125) throw RangeError('Playback rate must be at least 0.125.')
    level(rate, 'Playback rate', 8)
    const bus = group(name),
      cfg = settings(options)
    const levels = project(pose(listener, true), target, cfg)
    let buffer = cache.get(clip)
    if (!buffer) {
      buffer = audioBuffer(ctx, clip)
      if (typeof clip === 'string') cache.set(clip, buffer)
    }
    const nodes = []
    const track = node => {
      nodes.push(node)
      return node
    }
    const v = { target, cfg, nodes, volume, rate }
    try {
      const source = (v.source = track(ctx.createBufferSource()))
      source.buffer = buffer
      source.loop = loop
      change(source.playbackRate, rate, true)
      const input = (v.input = track(ctx.createGain()))
      change(input.gain, volume, true)
      source.connect(input)
      if (model === 'HRTF') {
        const p = (v.panner = track(ctx.createPanner()))
        p.panningModel = 'HRTF'
        p.rolloffFactor = 0
        v.trim = track(ctx.createGain())
        input.connect(v.trim)
        v.trim.connect(p)
        p.connect(bus.node)
      } else {
        const merge = track(ctx.createChannelMerger(2))
        v.left = track(ctx.createGain())
        v.right = track(ctx.createGain())
        input.connect(v.left)
        input.connect(v.right)
        v.left.connect(merge, 0, 0)
        v.right.connect(merge, 0, 1)
        merge.connect(bus.node)
      }
      place(v, levels, true)
      source.onended = () => detach(v, false)
      source.start()
    } catch (error) {
      if (v.source) v.source.onended = null
      for (const node of nodes) node.disconnect()
      throw error
    }
    if (voices.size === limit) detach(voices.values().next().value, true)
    voices.add(v)
    const live = () => {
      if (!voices.has(v)) throw Error('Sound has already ended.')
    }
    return {
      get active() {
        return voices.has(v)
      },
      get levels() {
        return { ...v.levels }
      },
      get volume() {
        return v.volume
      },
      set volume(value) {
        live()
        change(v.input.gain, level(value))
        v.volume = value
      },
      get rate() {
        return v.rate
      },
      set rate(value) {
        live()
        if (value < 0.125) throw RangeError('Playback rate must be at least 0.125.')
        change(v.source.playbackRate, level(value, 'Playback rate', 8))
        v.rate = value
      },
      stop() {
        detach(v, true)
      },
    }
  }
  return {
    resume,
    play,
    clear,
    get active() {
      return voices.size
    },
    get volume() {
      return main.gain
    },
    set volume(value) {
      control(main, value)
    },
    setVolume(name, value) {
      control(group(name), value)
    },
    getVolume(name) {
      return group(name).gain
    },
    update() {
      check()
      if (!voices.size) return
      const frame = pose(listener, true)
      for (const v of voices) v.next = project(frame, v.target, v.cfg)
      for (const v of voices) place(v, v.next, false)
    },
    async dispose() {
      if (closed) return
      closed = true
      enabled = false
      clear()
      cache.clear()
      for (const bus of buses.values()) {
        bus.node?.disconnect()
        bus.node = null
      }
      master?.disconnect()
      master = main.node = null
      if (ctx && !context && ctx.state !== 'closed') await ctx.close()
    },
  }
}
