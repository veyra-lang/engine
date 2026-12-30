// The band follows the wheel. A soft bed starts with the ride. Bass, shaker,
// mallets and a tune join as the thread grows, and leave after a bump.
// Every note comes from a seed, so one course always has the same song.
const songs = [
  { root: 60, bpm: 112, chords: [0, 5, 3, 4], scale: 'day' },
  { root: 57, bpm: 104, chords: [0, 3, 1, 4], scale: 'day' },
  { root: 62, bpm: 120, chords: [0, 5, 1, 4], scale: 'late' },
  { root: 65, bpm: 108, chords: [0, 2, 3, 4], scale: 'day' },
  { root: 60, bpm: 116, chords: [0, 4, 5, 3], scale: 'day' },
  { root: 57, bpm: 106, chords: [0, 5, 2, 4], scale: 'late' },
  { root: 67, bpm: 124, chords: [0, 3, 0, 4], scale: 'day' },
  { root: 62, bpm: 98, chords: [0, 2, 5, 3], scale: 'reef' },
  { root: 64, bpm: 114, chords: [0, 3, 5, 4], scale: 'paper' },
  { root: 59, bpm: 102, chords: [0, 5, 3, 1], scale: 'reef' },
]
const scales = {
  day: [0, 2, 4, 5, 7, 9, 11],
  late: [0, 2, 3, 5, 7, 8, 10],
  reef: [0, 2, 4, 6, 7, 9, 11],
  paper: [0, 2, 3, 5, 7, 9, 10],
}
const pentatonic = [0, 1, 2, 4, 5]
const hertz = note => 440 * 2 ** ((note - 69) / 12)
const hash = n => {
  let x = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39)
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296
}

// Pure arrangement. Returns the notes of one sixteenth.
export function arrange(song, step, energy, seed) {
  const scale = scales[song.scale]
  const degree = (n, octave = 0) =>
    song.root + 12 * (octave + Math.floor(n / 7)) + scale[((n % 7) + 7) % 7]
  const bar = Math.floor(step / 16),
    at = step % 16,
    chord = song.chords[bar % 4],
    phrase = Math.floor(bar / 4)
  const notes = []
  if (at === 0)
    for (const n of [0, 2, 4, 6].slice(0, energy > 0.35 ? 4 : 3))
      notes.push({ voice: 'pad', note: degree(chord + n, -1), beats: 4, level: 0.13 })
  if (energy > 0.12) {
    const pattern = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0]
    if (pattern[at])
      notes.push({
        voice: 'bass',
        note: degree(at === 14 ? chord + 4 : chord, -2),
        beats: 0.45,
        level: at ? 0.27 : 0.34,
      })
  }
  if (energy > 0.04 && at % 2 === 0) {
    const n = Math.floor(hash(seed * 31 + (step % 64) + (phrase % 2) * 97) * 6)
    if (hash(seed + (step % 32) * 7) < 0.42 + 0.4 * energy)
      notes.push({
        voice: 'mallet',
        note: degree(chord + [0, 2, 4, 7, 9, 11][n]),
        beats: 0.6,
        level: 0.12 + 0.05 * Number(at % 4 === 0),
      })
  }
  if (energy > 0.3) {
    if (at % 4 === 2) notes.push({ voice: 'hat', level: 0.09 })
    else if (energy > 0.55 && at % 2 === 1) notes.push({ voice: 'hat', level: 0.035 })
  }
  if (energy > 0.42) {
    if (at === 0 || at === 8 || (energy > 0.75 && at === 11))
      notes.push({ voice: 'kick', level: 0.5 })
    if (at === 4 || at === 12) notes.push({ voice: 'clap', level: 0.17 })
  }
  if (energy > 0.62 && [0, 3, 6, 8, 11, 14].includes(at)) {
    const line = Math.floor(hash(seed * 17 + (step % 32) + Math.floor(phrase / 2) * 53) * 5)
    if (hash(seed * 5 + (step % 32)) < 0.74)
      notes.push({
        voice: 'lead',
        note: degree(pentatonic[line] + (chord > 3 ? 0 : chord > 1 ? 1 : 0), 1),
        beats: 0.7,
        level: 0.1,
      })
  }
  return notes
}

export function band(ctx, output, noise) {
  const bus = ctx.createGain(),
    warm = ctx.createBiquadFilter(),
    room = ctx.createDelay(0.6),
    echo = ctx.createGain()
  bus.gain.value = 0
  warm.type = 'lowpass'
  warm.frequency.value = 1400
  room.delayTime.value = 0.31
  echo.gain.value = 0.24
  warm.connect(bus).connect(output)
  warm.connect(room)
  room.connect(echo)
  echo.connect(room)
  echo.connect(bus)
  let song = songs[0],
    seed = 1,
    step = 0,
    next = 0,
    energy = 0,
    playing = false,
    enabled = true
  function voice(type, frequency, at, attack, hold, level, out = warm) {
    const osc = ctx.createOscillator(),
      amp = ctx.createGain()
    osc.type = type
    osc.frequency.value = frequency
    amp.gain.setValueAtTime(0.0001, at)
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), at + attack)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, hold))
    osc.connect(amp).connect(out)
    osc.start(at)
    osc.stop(at + Math.max(attack + 0.02, hold) + 0.03)
    osc.onended = () => {
      osc.disconnect()
      amp.disconnect()
    }
    return osc
  }
  function hiss(at, length, level, low) {
    const src = ctx.createBufferSource(),
      tone = ctx.createBiquadFilter(),
      amp = ctx.createGain()
    src.buffer = noise
    tone.type = low ? 'bandpass' : 'highpass'
    tone.frequency.value = low || 7400
    amp.gain.setValueAtTime(level, at)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length)
    src.connect(tone).connect(amp).connect(bus)
    src.start(at, (step * 0.137) % 1.2, length + 0.02)
    src.onended = () => {
      src.disconnect()
      tone.disconnect()
      amp.disconnect()
    }
  }
  function strike(n, at, beat) {
    const f = n.note === undefined ? 0 : hertz(n.note),
      hold = (n.beats ?? 0) * beat
    if (n.voice === 'pad') {
      voice('triangle', f, at, 0.32, hold * 1.12, n.level * 0.62)
      voice('sawtooth', f * 1.004, at, 0.5, hold * 1.1, n.level * 0.13)
    } else if (n.voice === 'bass') {
      voice('triangle', f, at, 0.008, hold + 0.09, n.level)
      voice('sine', f * 2, at, 0.006, 0.09, n.level * 0.24)
    } else if (n.voice === 'mallet') {
      voice('sine', f, at, 0.004, hold + 0.24, n.level)
      voice('sine', f * 3.98, at, 0.003, 0.07, n.level * 0.32)
    } else if (n.voice === 'lead') {
      const osc = voice('triangle', f, at, 0.028, hold + 0.13, n.level)
      osc.detune?.setValueAtTime(-22, at)
      osc.detune?.linearRampToValueAtTime(0, at + 0.06)
      voice('sine', f * 2, at, 0.03, hold, n.level * 0.32)
    } else if (n.voice === 'kick') {
      const osc = voice('sine', 128, at, 0.003, 0.19, n.level, bus)
      osc.frequency.setValueAtTime(134, at)
      osc.frequency.exponentialRampToValueAtTime(43, at + 0.1)
    } else if (n.voice === 'clap') hiss(at, 0.12, n.level, 1750)
    else if (n.voice === 'hat') hiss(at, 0.035, n.level)
  }
  function level(value, time = 0.4) {
    bus.gain.setTargetAtTime(value, ctx.currentTime, time)
  }
  return {
    begin(theme, course, dusk = false) {
      song = songs[theme] ?? songs[0]
      if (dusk)
        song = { ...song, scale: song.scale === 'day' ? 'late' : song.scale, bpm: song.bpm - 4 }
      seed = course * 7 + 3
      step = 0
      energy = 0.08
      next = ctx.currentTime + 0.06
      playing = true
      room.delayTime.value = 45 / song.bpm
      if (enabled) level(0.5, 0.2)
    },
    // Call once a frame. Notes are booked a tenth of a second ahead.
    follow(target, dt = 1 / 60, ahead = 0.12) {
      if (!playing || !enabled) return
      const pace = target > energy ? 0.7 : 2.6
      energy += (target - energy) * Math.min(1, dt * pace)
      warm.frequency.setTargetAtTime(900 + 4200 * energy, ctx.currentTime, 0.12)
      const sixteenth = 15 / song.bpm
      if (next < ctx.currentTime - 0.3) next = ctx.currentTime + 0.03
      while (next < ctx.currentTime + ahead) {
        const swing = step % 2 ? sixteenth * 0.09 : 0
        for (const n of arrange(song, step, energy, seed)) strike(n, next + swing, 60 / song.bpm)
        next += sixteenth
        step++
      }
    },
    // One rising note for each flourish in a streak.
    flourish(rung, power = 0.5) {
      if (!enabled) return
      const at = ctx.currentTime + 0.005,
        scale = scales[song.scale]
      const note = song.root + 12 + 12 * Math.floor(rung / 5) + scale[pentatonic[rung % 5]]
      voice('sine', hertz(note), at, 0.005, 0.34, 0.16 + 0.1 * power, bus)
      voice('triangle', hertz(note + 7), at + 0.055, 0.005, 0.4, 0.1 + 0.08 * power, bus)
      if (power > 0.7) voice('sine', hertz(note + 12), at + 0.11, 0.005, 0.5, 0.13, bus)
    },
    fall() {
      energy = 0.05
      if (enabled && playing)
        voice('triangle', hertz(song.root - 12), ctx.currentTime, 0.01, 0.6, 0.2, bus)
    },
    cadence(good) {
      if (!enabled) return
      const at = ctx.currentTime + 0.02,
        beat = 60 / song.bpm
      const line = good ? [0, 2, 4, 7, 9, 11, 14] : [0, 2, 4, 7]
      line.forEach((n, i) => {
        const scale = scales[song.scale]
        const note = song.root + 12 * Math.floor(n / 7) + scale[n % 7]
        voice('sine', hertz(note + 12), at + (i * beat) / 4, 0.005, 0.7, 0.17, bus)
        voice('triangle', hertz(note), at + (i * beat) / 4, 0.01, 0.8, 0.12, bus)
      })
      playing = false
    },
    hush() {
      if (playing) level(0, 0.05)
    },
    wake() {
      if (playing && enabled) {
        next = ctx.currentTime + 0.05
        level(0.5, 0.12)
      }
    },
    end() {
      playing = false
      level(0, 0.12)
    },
    set(on) {
      enabled = on
      if (!on) level(0, 0.05)
      else if (playing) level(0.5, 0.2)
    },
    get energy() {
      return energy
    },
    get playing() {
      return playing
    },
  }
}
