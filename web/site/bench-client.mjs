// The twenty nights, the pictures and the playable game of the bench.
{
  const get = id => document.getElementById(id)
  const box = get('nights')
  if (box) {
    const canvas = box.querySelector('canvas')
    const pen = canvas.getContext('2d')
    const { every, scale, tracks } = JSON.parse(get('night-tracks').textContent)
    const nights = tracks.map(t => {
      const raw = atob(t)
      return Int8Array.from(raw, c => c.charCodeAt(0))
    })
    const points = nights[0].length / 2
    const seconds = ((points - 1) * every) / 60
    // The camera of the opening picture: 38 degrees, above and behind the hedgehog.
    const eye = [0, 13, 16.77]
    const aim = [0, 0, 0.17]
    const long = Math.hypot(eye[1] - aim[1], eye[2] - aim[2])
    const ahead = [0, (aim[1] - eye[1]) / long, (aim[2] - eye[2]) / long]
    const up = [0, -ahead[2], ahead[1]]
    const zoom = 450 / Math.tan((19 * Math.PI) / 180)
    const project = (x, z) => {
      const dy = 0.35 - eye[1]
      const dz = z - eye[2]
      const depth = dy * ahead[1] + dz * ahead[2]
      return [800 + (x * zoom) / depth, 450 - ((dy * up[1] + dz * up[2]) * zoom) / depth, depth]
    }
    const screen = nights.map(n => {
      const out = new Float32Array(points * 2)
      for (let i = 0; i < points; i++) {
        const [x, y] = project(n[i * 2] / scale, n[i * 2 + 1] / scale)
        out[i * 2] = x
        out[i * 2 + 1] = y
      }
      return out
    })
    const colour = i => `hsl(${(i * 360) / nights.length} 95% 72%)`
    let at = 0
    let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
    let visible = false
    let before = 0
    const slider = get('nights-at')
    const button = get('nights-play')
    const time = get('nights-time')
    function draw() {
      pen.clearRect(0, 0, 1600, 900)
      pen.lineJoin = pen.lineCap = 'round'
      const exact = Math.min(points - 1, (at * 60) / every)
      const whole = Math.floor(exact)
      const part = exact - whole
      for (const [i, s] of screen.entries()) {
        const next = Math.min(points - 1, whole + 1)
        const x = s[whole * 2] + (s[next * 2] - s[whole * 2]) * part
        const y = s[whole * 2 + 1] + (s[next * 2 + 1] - s[whole * 2 + 1]) * part
        pen.strokeStyle = pen.fillStyle = colour(i)
        for (const [from, alpha, width] of [
          [0, 0.22, 2.5],
          [Math.max(0, whole - 14), 0.95, 6],
        ]) {
          pen.globalAlpha = alpha
          pen.lineWidth = width
          pen.beginPath()
          pen.moveTo(s[from * 2], s[from * 2 + 1])
          for (let k = from + 1; k <= whole; k++) pen.lineTo(s[k * 2], s[k * 2 + 1])
          pen.lineTo(x, y)
          pen.stroke()
        }
        pen.globalAlpha = 1
        pen.beginPath()
        pen.arc(x, y, 9, 0, 7)
        pen.fill()
      }
      const whole60 = Math.floor(at)
      time.textContent = Math.floor(whole60 / 60) + ':' + String(whole60 % 60).padStart(2, '0')
    }
    function show(value) {
      at = Math.max(0, Math.min(seconds, value))
      slider.value = at
      draw()
    }
    function set(value) {
      playing = value
      button.setAttribute('aria-pressed', String(value))
      button.textContent = value ? 'Pause' : 'Play'
    }
    function frame(now) {
      const dt = Math.min(0.1, (now - before) / 1000)
      before = now
      if (playing && visible) show(at >= seconds ? 0 : at + dt * 4)
      if (visible) requestAnimationFrame(frame)
    }
    slider.max = seconds
    slider.addEventListener('input', () => {
      set(false)
      show(+slider.value)
    })
    button.addEventListener('click', () => set(!playing))
    set(playing)
    show(playing ? 11 : seconds)
    new IntersectionObserver(([e]) => {
      const was = visible
      visible = e.isIntersecting
      if (visible && !was) requestAnimationFrame(t => ((before = t), frame(t)))
    }).observe(box)
    globalThis.veyraNights = { show, set }
  }
  for (const b of document.querySelectorAll('[data-moment]'))
    b.addEventListener('click', () => {
      for (const o of document.querySelectorAll('[data-moment]'))
        o.setAttribute('aria-pressed', String(o === b))
      for (const i of document.querySelectorAll('[data-shot]'))
        i.hidden = i.dataset.shot !== b.dataset.moment
    })
  // Cards stack while the page scrolls. Bring a card back when the keyboard
  // reaches a control that a later card covers.
  const steps = [...document.querySelectorAll('.step')]
  for (const step of steps)
    step.addEventListener('focusin', ({ target }) => {
      const r = target.getBoundingClientRect()
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      if (!top || step.contains(top)) return
      const list = step.parentElement
      const gap = parseFloat(getComputedStyle(list).rowGap) || 0
      const above = steps
        .slice(0, steps.indexOf(step))
        .reduce((n, o) => n + o.offsetHeight + gap, 0)
      scrollTo({
        top: list.getBoundingClientRect().top + scrollY + above - 60,
        behavior: 'instant',
      })
    })
  get('start-hedgehog')?.addEventListener('click', e => {
    const frame = document.createElement('iframe')
    frame.src = e.currentTarget.dataset.src
    frame.title = 'Hedgehog Hour'
    frame.allow = 'fullscreen; gamepad; autoplay'
    e.currentTarget.replaceWith(frame)
    frame.addEventListener('load', () => frame.focus())
  })
}
