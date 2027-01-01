import { captureExposure, focusDepth } from '@veyra-lang/engine/optics'

const get = id => document.getElementById(id)
const decimal = n =>
  n.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

function paint(canvas, raw) {
  canvas.width = raw.width
  canvas.height = raw.height
  const rgba = new Uint8ClampedArray(
    raw.pixels.buffer,
    raw.pixels.byteOffset,
    raw.pixels.byteLength,
  )
  canvas.getContext('2d').putImageData(new ImageData(rgba, raw.width, raw.height), 0, 0)
}

// Only one job may use the renderer. Invalidate on input immediately,
// then start the last request after the previous readback has settled.
export async function darkroom(view, world, camera, distance, mode) {
  const ids = ['distance', 'aperture', 'frames']
  const [depth, aperture, frames] = ids.map(get)
  const dialog = get('darkroom'),
    stage = get('film'),
    button = get('photograph')
  const sharp = get('sharpFrame'),
    result = get('finalFrame'),
    pin = get('lensPoint')
  const save = get('savePhoto'),
    original = get('original'),
    stop = get('stopExposure')
  const progress = get('exposureProgress'),
    retry = get('retry')
  const status = value => (get('exposureStatus').textContent = value)
  const { width, height } = view.canvas
  const targetDistance = clamp(distance, camera.near, camera.far)
  let current = 0,
    job = null,
    timer,
    pinTimer,
    url,
    baseURL,
    pending = Promise.resolve()
  const lock = disabled => {
    for (const id of ids) get(id).disabled = disabled
  }
  function layout() {
    const scale = Math.min(stage.clientWidth / width, stage.clientHeight / height)
    button.style.width = Math.round(width * scale) + 'px'
    button.style.height = Math.round(height * scale) + 'px'
  }
  const watch = new ResizeObserver(layout)
  function compare(before) {
    original.setAttribute('aria-pressed', String(before))
    result.hidden = before || original.disabled
    sharp.hidden = !result.hidden
    if (!original.disabled && baseURL && url) {
      save.href = before ? baseURL : url
      save.download = before ? 'severnaya-buhta-original.png' : 'severnaya-buhta.png'
      status(before ? 'Исходный кадр без размытия' : 'Нажмите на снимок, чтобы изменить фокус')
    }
  }
  function invalidate() {
    current++
    clearTimeout(timer)
    job?.abort()
    job = null
    if (url) URL.revokeObjectURL(url)
    url = null
    save.removeAttribute('href')
    save.setAttribute('aria-disabled', 'true')
    original.disabled = true
    compare(false)
    stop.hidden = progress.hidden = retry.hidden = true
  }
  function message() {
    get('depthLabel').textContent = decimal(+depth.value) + ' м'
    get('radiusLabel').textContent = aperture.value + '%'
    depth.setAttribute('aria-valuetext', decimal(+depth.value) + ' м')
    aperture.setAttribute('aria-valuetext', aperture.value + '%')
  }
  function failed() {
    stop.hidden = progress.hidden = true
    retry.hidden = false
    status('Снимок не готов. Попробуйте ещё раз.')
  }
  async function expose(ticket) {
    if (ticket !== current || !dialog.open) return
    job = new AbortController()
    const radius = (+aperture.value / 100) * Math.min(2.1, targetDistance * 0.048)
    const samples = radius > 0 ? +frames.value : 1
    progress.max = samples
    progress.value = 0
    try {
      const image = await captureExposure(view, world.scene, camera, {
        samples,
        lensRadius: radius,
        signal: job.signal,
        focusDistance: +depth.value,
        onProgress(done, total) {
          if (ticket !== current) return
          progress.value = done
          if (done === 1 || done === total || done % 8 === 0)
            status('Кадр ' + done + ' из ' + total)
        },
      })
      if (ticket !== current || !dialog.open) return
      paint(result, image)
      const blob = await new Promise(resolve => result.toBlob(resolve, 'image/png'))
      if (!blob) throw Error('PNG export unavailable.')
      if (ticket !== current || !dialog.open) return
      url = URL.createObjectURL(blob)
      save.setAttribute('aria-disabled', 'false')
      original.disabled = false
      compare(false)
      stop.hidden = progress.hidden = true
    } catch (e) {
      if (ticket === current && dialog.open) failed()
    }
  }
  function request(delay) {
    invalidate()
    message()
    status('Готовим снимок…')
    progress.max = 1
    progress.value = 0
    stop.hidden = progress.hidden = false
    const ticket = current
    timer = setTimeout(() => {
      pending = pending.then(() => expose(ticket))
    }, delay)
  }
  function select(u, v) {
    const hit = world.pick(camera, u * 2 - 1, 1 - v * 2)
    if (!hit) {
      pin.hidden = true
      if (stop.hidden) status('Здесь небо. Нажмите на воду или берег.')
      return
    }
    depth.value = String(focusDepth(camera, hit))
    pin.style.left = 100 * u + '%'
    pin.style.top = 100 * v + '%'
    pin.hidden = false
    clearTimeout(pinTimer)
    pinTimer = setTimeout(() => {
      pin.hidden = true
    }, 850)
    request(0)
  }
  async function initial() {
    invalidate()
    message()
    lock(true)
    button.disabled = true
    status('Снимаем сцену…')
    const ticket = current
    try {
      const first = await view.capture(world.scene, camera)
      if (!dialog.open || ticket !== current) return
      paint(sharp, first)
      const blob = await new Promise(resolve => sharp.toBlob(resolve, 'image/png'))
      if (!blob) throw Error('PNG export unavailable.')
      if (ticket !== current || !dialog.open) return
      if (baseURL) URL.revokeObjectURL(baseURL)
      baseURL = URL.createObjectURL(blob)
      lock(false)
      button.disabled = false
      request(0)
    } catch {
      if (ticket === current && dialog.open) failed()
    }
  }
  const subject = world.subject(mode).project(camera)
  const onScreen = [subject.x, subject.y, subject.z].every(v => Math.abs(v) <= 1)
  const firstDepth =
    (onScreen && world.pick(camera, subject.x, subject.y)) || world.pick(camera, 0, 0)
  depth.min = String(Math.ceil(10 * camera.near) / 10)
  depth.max = String(Math.max(100, Math.ceil(distance * 2)))
  depth.value = String(firstDepth ? focusDepth(camera, firstDepth) : targetDistance)
  get('resolution').textContent = width + ' × ' + height
  pin.hidden = true
  button.onclick = e => {
    const b = button.getBoundingClientRect()
    if (!e.detail) select(0.5, 0.5)
    else
      select(
        clamp((e.clientX - b.left) / b.width, 0, 1),
        clamp((e.clientY - b.top) / b.height, 0, 1),
      )
  }
  original.onclick = () => compare(original.getAttribute('aria-pressed') !== 'true')
  stop.onclick = () => {
    invalidate()
    retry.hidden = false
    status('Обработка отменена')
    retry.focus({ preventScroll: true })
  }
  retry.onclick = () => {
    if (button.disabled) pending = pending.then(initial)
    else request(0)
  }
  get('returnToBay').onclick = () => dialog.close()
  for (const control of [depth, aperture, frames]) control.oninput = () => request(130)
  try {
    const finished = new Promise(resolve =>
      dialog.addEventListener('close', resolve, { once: true }),
    )
    dialog.showModal()
    watch.observe(stage)
    layout()
    pending = initial()
    await finished
  } finally {
    invalidate()
    clearTimeout(pinTimer)
    watch.disconnect()
    await pending
    if (baseURL) URL.revokeObjectURL(baseURL)
    sharp.width = result.width = 1
    sharp.height = result.height = 1
    for (const control of [depth, aperture, frames]) control.oninput = null
    for (const b of [button, original, stop, retry]) b.onclick = null
  }
}
