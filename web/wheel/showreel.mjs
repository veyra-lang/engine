// The replay is another run of the motor with a camera operator beside it.
// Each shot follows a beat of the ride, so the cut lands on the jump.
const mix = (a, b, t) => a + (b - a) * t
const ease = t => t * t * (3 - 2 * t)
const shots = [
  // side, height, ahead, aim side, aim height, aim ahead, lens
  {
    name: 'chase',
    from: [1.1, 2.2, -5.2, 0, 0.9, 2.2, 50],
    to: [-0.9, 1.7, -4.2, 0, 0.85, 2.4, 55],
  },
  {
    name: 'low',
    from: [2.1, 0.1, 5.2, 0, 0.95, 0, 40],
    to: [1.4, 0.35, 3.9, 0, 0.95, -0.3, 45],
  },
  {
    name: 'side',
    from: [-4.7, 1, 2.2, 0, 0.8, 0.4, 41],
    to: [-4.3, 1.5, -0.9, 0, 0.8, 0.8, 43],
  },
  {
    name: 'crane',
    from: [2.8, 5.6, -5, 0, 0.3, 2.6, 46],
    to: [1.4, 3.9, -5.6, 0, 0.5, 3.4, 50],
  },
  {
    name: 'wheel',
    from: [2.3, -0.1, 1.7, 0, 0.35, 0.1, 46],
    to: [2.5, 0.5, -0.4, 0, 0.75, 0.2, 44],
  },
  {
    name: 'front',
    from: [-0.9, 1.5, 6, 0, 0.9, 0, 36],
    to: [0.7, 1.2, 4.7, 0, 0.92, 0, 41],
  },
]
const flight = {
  name: 'flight',
  from: [3.3, -0.2, 4.4, 0, 1, 0.3, 46],
  to: [2.9, 0.5, 1.8, 0, 0.9, 0.7, 49],
}
export function director(vm) {
  const { s, e } = vm
  let shot = shots[0],
    born = 0,
    length = 300,
    turn = 0,
    air = false,
    mirror = 1,
    focus = null
  const frame = new Float32Array(7)
  function cut(next, ticks) {
    shot = next
    born = s.lap
    length = ticks
    mirror = turn % 2 ? -1 : 1
    turn++
    focus = null
  }
  return {
    reset() {
      turn = 0
      air = false
      cut(shots[0], 230)
    },
    get shot() {
      return shot.name
    },
    frame(dt = 1 / 60) {
      const flying = !s.grounded && s.airTime > 3 && s.popSpeed > 3
      if (flying && !air && s.lap - born > 90) cut(flight, 190)
      air = flying
      if (s.lap - born > length) cut(shots[turn % shots.length], 210 + 45 * (turn % 3))
      const t = ease(Math.min(1, Math.max(0, (s.lap - born) / length)))
      const p = shot.from.map((v, i) => mix(v, shot.to[i], t))
      const yaw = s.yaw * 0.8,
        cos = Math.cos(yaw),
        sin = Math.sin(yaw)
      if (!focus) focus = { x: s.cx, y: s.cy, s: s.cs, yaw }
      const k = Math.min(1, dt * 9)
      focus.x += (s.cx - focus.x) * k
      focus.y += (s.cy - focus.y) * k * 0.8
      focus.s += (s.cs - focus.s) * Math.min(1, dt * 16)
      const spot = (across, up, ahead) => [
        focus.x + (across * cos + ahead * sin) * 1,
        focus.y + up,
        focus.s + ahead * cos - across * sin,
      ]
      const eye = spot(p[0] * mirror, p[1], p[2]),
        aim = spot(p[3], p[4], p[5])
      // Never dip under the deck below the camera.
      const deck = e.surface(eye[0], eye[2])
      if (deck >= 0) eye[1] = Math.max(eye[1], e.heightAt(deck, eye[0], eye[2]) + 0.22)
      frame.set([...eye, ...aim, p[6]])
      return frame
    },
  }
}

// MediaRecorder writes the clip in the browser. Nothing is uploaded.
export function clipRecorder(canvas, audio) {
  const kinds = [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ]
  const type =
    typeof MediaRecorder === 'function' && canvas.captureStream
      ? kinds.find(k => MediaRecorder.isTypeSupported(k))
      : null
  let recorder = null,
    chunks = []
  return {
    supported: !!type,
    get busy() {
      return !!recorder
    },
    start() {
      if (!type || recorder) return false
      const stream = canvas.captureStream(60)
      const sound = audio?.()
      if (sound) for (const track of sound.getAudioTracks()) stream.addTrack(track)
      chunks = []
      try {
        recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 14_000_000 })
      } catch {
        recorder = null
        return false
      }
      recorder.ondataavailable = event => event.data.size && chunks.push(event.data)
      recorder.start(1000)
      return true
    },
    stop(name) {
      if (!recorder) return
      const job = recorder
      recorder = null
      job.onstop = () => {
        for (const track of job.stream.getVideoTracks()) track.stop()
        if (!name || !chunks.length) return
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob(chunks, { type }))
        link.download = name + (type.includes('mp4') ? '.mp4' : '.webm')
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 20000)
      }
      job.stop()
    },
  }
}
