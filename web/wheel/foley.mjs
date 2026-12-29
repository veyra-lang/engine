// A filtered, non-pitched noise bed follows the wheel speed. The small
// bursts reuse the same buffer for the landing, a spring and a soft bump.
export function foley() {
  let ctx,
    volume,
    noise,
    rolling,
    gain,
    enabled = false
  function prepare() {
    if (!enabled) return
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      return
    }
    if (!globalThis.AudioContext) return
    try {
      ctx = new AudioContext()
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const wave = noise.getChannelData(0)
      for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1
      volume = ctx.createGain()
      volume.gain.value = 0.31
      volume.connect(ctx.destination)
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 532
      gain = ctx.createGain()
      gain.gain.value = 0
      rolling = ctx.createBufferSource()
      rolling.buffer = noise
      rolling.loop = true
      rolling.connect(filter).connect(gain).connect(volume)
      rolling.start()
    } catch {
      enabled = false
    }
  }
  function fire(kind) {
    if (!enabled || !volume || ctx.state !== 'running') return
    const params = {
      1: [2801, 4288, 0.079, 0.26],
      2: [571, 4013, 0.163, 0.307],
      3: [1704, 674, 0.114, 0.34],
      4: [495, 191, 0.237, 0.56],
      5: [1412, 128, 0.377, 0.284],
      6: [933, 1642, 0.11, 0.286],
      7: [1653, 3114, 0.379, 0.372],
      8: [472, 137, 0.139, 0.581],
      9: [4081, 6843, 0.056, 0.132],
    }[kind]
    if (!params) return
    const [a, b, time, level] = params,
      begin = ctx.currentTime
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      amp = ctx.createGain()
    src.buffer = noise
    filter.type = 'bandpass'
    filter.Q.value = 1.44
    filter.frequency.setValueAtTime(a, begin)
    filter.frequency.exponentialRampToValueAtTime(b, begin + time)
    amp.gain.setValueAtTime(0.0001, begin)
    amp.gain.linearRampToValueAtTime(level, begin + 0.008)
    amp.gain.exponentialRampToValueAtTime(0.0001, begin + time)
    src.connect(filter).connect(amp).connect(volume)
    src.start(begin, 0.17)
    src.stop(begin + time + 0.025)
  }
  function roll(speed) {
    if (!gain) return
    gain.gain.setTargetAtTime(enabled ? Math.min(0.087, speed * 0.014) : 0, ctx.currentTime, 0.037)
    rolling.playbackRate.setTargetAtTime(0.73 + speed * 0.116, ctx.currentTime, 0.039)
  }
  function set(on) {
    enabled = !!on
    if (volume) volume.gain.value = enabled ? 0.31 : 0
    if (enabled) prepare()
  }
  function destroy() {
    if (ctx) ctx.close().catch(() => {})
  }
  return { set, prepare, fire, roll, destroy }
}
