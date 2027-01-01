import { createSpatialAudio } from '@veyra-lang/engine/spatial'

// Water noise and an uneven low motor pulse. Re-use one period of
// turbulence, with the filter history carried over the loop boundary.
export function wakeBuffer() {
  const rate = 24000
  const samples = new Float32Array(4 * rate)
  let low = 0,
    mid = 0,
    air = 0,
    body = 0,
    dc = 0
  for (let pass = 0; pass < 2; pass++) {
    let seed = 1940
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const noise = seed / 2147483648 - 1
      const u = (2 * Math.PI * i) / samples.length
      const blade =
        (0.5 + 0.5 * Math.sin(292 * u + 0.25 * Math.sin(13 * u) + 0.6 * Math.sin(3 * u))) ** 3
      const wash = 0.6 + 0.3 * Math.sin(3 * u) + 0.1 * Math.cos(7 * u)
      low += 0.035 * (noise - low)
      mid += 0.11 * (low - mid)
      air += 0.48 * (noise - air)
      body += 0.09 * (blade - body)
      dc += 0.006 * (body - dc)
      samples[i] = Math.tanh(0.88 * (body - dc) + 1.35 * mid + 0.035 * wash * (air - low)) * 0.68
    }
  }
  return { rate, samples }
}
export function wakeControl(camera, world, button, notify) {
  const sound = createSpatialAudio(camera, { smoothing: 0.025, volume: 0 })
  let enabled = false,
    active = false,
    voice,
    fade,
    clip,
    request = 0,
    pending = false,
    closed = false
  function refresh() {
    if (closed) return
    button.setAttribute('aria-pressed', String(enabled))
    button.setAttribute('aria-busy', String(pending))
    button.title = enabled ? 'Выключить звук катера' : 'Включить звук катера'
    clearTimeout(fade)
    if (enabled && active && !pending) {
      try {
        if (!voice)
          voice = sound.play((clip ??= wakeBuffer()), world.boat, {
            loop: true,
            referenceDistance: 14,
            volume: 0.8,
          })
        sound.volume = 0.68
      } catch {
        fail()
      }
    } else {
      sound.volume = 0
      if (voice)
        fade = setTimeout(() => {
          voice?.stop()
          voice = null
        }, 180)
    }
  }
  function fail() {
    if (closed) return
    sound.clear()
    voice = null
    enabled = false
    pending = false
    refresh()
    notify('Звук недоступен. Управление катером работает.')
  }
  button.onclick = async () => {
    const token = ++request
    enabled = !enabled
    pending = enabled
    refresh()
    if (!enabled) return
    try {
      const ok = await sound.resume()
      if (closed || token !== request) return
      if (!ok) return fail()
      pending = false
      refresh()
      if (!active) notify('Звук катера включится после снятия паузы.')
    } catch {
      if (token === request) fail()
    }
  }
  refresh()
  return {
    activity(next) {
      if (next === active) return
      active = next
      refresh()
    },
    update() {
      if (!voice || !enabled || closed) return
      try {
        voice.rate = world.moving ? 1 : 0.56
        voice.volume = world.moving ? 0.85 : 0.42
        sound.update()
      } catch {
        fail()
      }
    },
    dispose() {
      closed = true
      clearTimeout(fade)
      button.onclick = null
      sound.dispose().catch(() => {})
    },
  }
}
