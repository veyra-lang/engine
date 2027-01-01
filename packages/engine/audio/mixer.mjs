import { level } from './settings.mjs'
import { renderPCM, webAudio } from './output.mjs'

// A bus is a presentation decision, never a simulation command. Apply the
// same integer gains before voice allocation on the device and offline.
export function createMixer(groups, output = webAudio()) {
  if (
    !groups ||
    typeof groups !== 'object' ||
    Array.isArray(groups) ||
    typeof output?.play !== 'function'
  )
    throw TypeError('Expected named event groups and a sound output.')
  const channels = Object.entries(groups)
  if (!channels.length || channels.length > 64) throw RangeError('Use 1 to 64 sound groups.')
  const names = new Map(),
    routes = new Map()
  for (const [name, events] of channels) {
    if (!name.trim() || !Array.isArray(events) || !events.length)
      throw TypeError('Each group needs a name and events.')
    const bus = { gain: 1, muted: false }
    names.set(name, bus)
    for (const event of events) {
      if (typeof event !== 'string' || !event.trim() || routes.has(event))
        throw TypeError('Give each event to one group only.')
      if (routes.size >= 4096) throw RangeError('Use at most 4096 routed events.')
      routes.set(event, bus)
    }
  }
  const group = name => {
    const bus = names.get(name)
    if (!bus) throw RangeError('Unknown sound group.')
    return bus
  }
  let closed = false
  function mix(cue) {
    const bus = routes.get(cue.event)
    if (!bus) return cue
    if (bus.muted || !bus.gain) return null
    if (bus.gain === 1) return cue
    const left = Math.round(cue.left * bus.gain),
      right = Math.round(cue.right * bus.gain)
    return left || right ? Object.freeze({ ...cue, left, right }) : null
  }
  function* stream(cues) {
    for (const cue of cues) {
      const item = mix(cue)
      if (item) yield item
    }
  }
  return {
    setVolume(name, value) {
      group(name).gain = level(value)
    },
    mute(name, value = true) {
      if (typeof value !== 'boolean') throw TypeError('Mute takes a boolean.')
      group(name).muted = value
    },
    state(name) {
      return { ...group(name) }
    },
    mix,
    renderPCM(cues, frames) {
      return renderPCM(stream(cues), frames)
    },
    resume() {
      return closed ? false : output.resume?.()
    },
    clear() {
      if (!closed) return output.clear?.()
    },
    play(cue) {
      if (!closed) {
        const item = mix(cue)
        if (item) return output.play(item)
      }
    },
    dispose() {
      if (closed) return
      closed = true
      return output.dispose?.()
    },
  }
}
