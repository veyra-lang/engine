// Entry for wheel-plates.mjs only. Fresh in-memory documents hold one
// viewer. No inspection hook is added to the playable page.
import { moonView } from '../web/wheel/view.mjs'
import { machine } from '../web/wheel/runtime.mjs'

const canvas = document.querySelector('canvas')
const vm = machine(Uint8Array.from(atob(__FRAME_WASM__), c => c.charCodeAt(0)))
const { s, e } = vm
const routes = __FRAME_ROUTES__
const mode = __FRAME_QUALITY__
let view

function frame(id, name, lossless, hour = null) {
  const route = routes[id]
  if (!route) throw Error('Missing course ' + id)
  vm.start(id)
  if (!view) {
    view = moonView(canvas, vm, { mode })
    view.renderer.info.autoReset = false
  } else if (view.loaded !== id) view.reset()
  view.loaded = id
  view.setHour(hour)
  const stop = {
    opening: 0,
    start: 0,
    rear: 380,
    bend: Math.floor(route.ticks * 0.28),
    middle: Math.floor(route.ticks * 0.53),
    descent: Math.floor(route.ticks * 0.801),
    landing: Math.floor(route.ticks * 0.947),
    goal: route.ticks,
    salute: route.ticks + 390,
  }[name]
  if (!Number.isInteger(stop)) throw Error('Unknown shot ' + name)
  let ticks = 0
  for (const [count, mask] of route.actions) {
    if (ticks >= stop) break
    for (let i = 0; i < count && ticks < stop; i++) {
      e.advance(mask)
      ticks++
      if (stop - ticks < 140 && ticks % 4 === 0) view.trace(s.time)
    }
  }
  for (; ticks < stop; ticks++) e.advance(0)
  let custom = null
  if (name === 'opening') {
    e.idle(1.7)
    e.openingView(canvas.clientWidth / canvas.clientHeight, 0)
    custom = Array.from(vm.a.framing.v)
  }
  if (name === 'goal' && (s.phase !== 2 || s.result !== route.ticks || e.awards() !== 7))
    throw Error('Playback did not finish course ' + id)
  view.renderer.info.reset()
  view.draw(s.time, custom)
  const gl = view.renderer.getContext()
  if (gl.isContextLost() || gl.getError()) throw Error('WebGL error on course ' + id)
  if (s.scenicFault) throw Error('Scenery budget exceeded')
  const format = lossless ? 'image/png' : 'image/jpeg'
  const rgb = canvas.toDataURL(format, 0.959).split(',')[1]
  const sample = document.createElement('canvas')
  sample.width = 42
  sample.height = 26
  const ctx = sample.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, 0, 0, 42, 26)
  const pixels = ctx.getImageData(0, 0, 42, 26).data
  let lo = 255,
    hi = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const luma = 0.22 * pixels[i] + 0.706 * pixels[i + 1] + 0.074 * pixels[i + 2]
    lo = Math.min(lo, luma)
    hi = Math.max(hi, luma)
  }
  if (hi - lo < 32) throw Error('Blank or unresolved frame on course ' + id)
  return {
    rgb,
    id,
    name,
    theme: s.theme,
    chapter: s.chapter,
    mode,
    ticks,
    stage: s.phase,
    distance: +s.cs.toFixed(3),
    speed: +s.pace.toFixed(3),
    width: canvas.width,
    height: canvas.height,
    contrast: +(hi - lo).toFixed(2),
    pressure: view.quality.pressure,
    draw: { ...view.renderer.info.render },
    memory: { ...view.renderer.info.memory },
  }
}
function dispose() {
  view.dispose()
  const counts = view.renderer.info.memory
  if (Object.values(counts).some(n => n !== 0)) throw Error('Live renderer objects after disposal')
  return counts
}
globalThis.plateCamera = { frame, dispose }
