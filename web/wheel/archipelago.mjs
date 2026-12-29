import * as R from '@veyra-lang/engine/render'
import { machine } from './runtime.mjs'
import { chart } from './archipelago-data.mjs'
import { makeCoast } from './archipelago-coast.mjs'

const within = (value, low, high) => {
  if (!Number.isInteger(value) || value < low || value > high)
    throw new RangeError('Expected an integer between ' + low + ' and ' + high)
  return value
}
const bounded = (n, low, high) => (Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : low)

// All indices are local to the current sea. The app owns the render surface,
// the rider group, button layout, saves and the clock. An arriving rider sends
// 0..1 over 1.2 seconds, then -1. No scene animation ever moves a touch target.
export function createArchipelago({ renderer, reduced = false, seed = 29 }) {
  const scene = new R.Scene()
  const camera = new R.Orthographic()
  const map = machine(Uint8Array.from(atob(chart), c => c.charCodeAt(0)))
  const { e, s } = map
  const screen = new R.Vec3()
  let width = 1280,
    height = 720,
    top = 0,
    bottom = 0,
    chapter = 0,
    dirty = true
  let coast,
    previousCount,
    disposed = false

  function layout() {
    e.arrange(width, height, top, bottom, chapter)
    const w = width / (2 * s.density)
    const h = height / (2 * s.density)
    const distance = 90 + h / Math.sin(s.slope)
    Object.assign(camera, { left: -w, right: w, top: h, bottom: -h, near: 0.1, far: distance * 2 })
    camera.position.set(0, distance * Math.sin(s.slope), distance * Math.cos(s.slope))
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    dirty = true
  }

  function resize(w, h, { top: t = 0, bottom: b = 0 } = {}) {
    if (!(Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0)) return false
    t = bounded(t, 0, h - 1)
    b = bounded(b, 0, h - 1)
    // Keep an actual play area during a transient resize of a hidden panel.
    const ratio = Math.min(1, (h * 0.82) / Math.max(t + b, 0.001))
    t *= ratio
    b *= ratio
    if (w === width && h === height && t === top && b === bottom) return false
    width = w
    height = h
    top = t
    bottom = b
    layout()
    return true
  }

  function setChapter(next) {
    within(next, 0, 4)
    if (chapter === next) return false
    chapter = next
    layout()
    return true
  }

  function path(i, j, t) {
    within(i, 0, 9)
    within(j, 0, 9)
    e.sail(i + bounded(t, 0, 1) * (j - i), j < i ? -1 : 1)
    return { x: s.px, y: s.py, z: s.pz, yaw: s.heading }
  }
  function anchor(i) {
    return path(i, i, 0)
  }
  function project(i, lift = 0) {
    const target = anchor(i)
    screen.set(target.x, target.y + lift, target.z).project(camera)
    return {
      x: (screen.x + 1) * width * 0.5,
      y: (1 - screen.y) * height * 0.5,
      z: screen.z,
      visible: Math.abs(screen.x) <= 1 && Math.abs(screen.y) <= 1 && Math.abs(screen.z) <= 1,
    }
  }

  function draw({
    time = 0,
    selected = 0,
    unlocked = 10,
    spotlight = -1,
    arrival = -1,
    pressure = 0,
    rider,
    beforeRender,
  } = {}) {
    if (disposed) throw Error('This map has been disposed')
    within(selected, 0, 9)
    within(unlocked, 0, 10)
    within(spotlight, -1, 9)
    coast ??= makeCoast(scene, map, seed)
    if (dirty || previousCount !== unlocked) {
      coast.build(chapter, unlocked, camera)
      previousCount = unlocked
      dirty = false
    }
    const shadows = pressure < 3
    coast.animate({
      time: reduced || !Number.isFinite(time) ? 0 : time,
      selected,
      spotlight,
      pressure,
      arrival: !reduced && arrival >= 0 && arrival < 1 ? arrival : -1,
    })
    const mounted = beforeRender?.(api) ?? rider
    coast.contact(mounted?.position ?? mounted)
    const switches = renderer.shadowMap
    const { enabled, autoUpdate, needsUpdate } = switches
    try {
      switches.enabled = shadows
      switches.autoUpdate = true
      renderer.render(scene, camera)
    } finally {
      Object.assign(switches, { enabled, autoUpdate, needsUpdate })
    }
  }
  function dispose() {
    if (disposed) return
    coast?.dispose()
    coast = null
    disposed = true
  }

  layout()
  const api = {
    scene,
    camera,
    anchor,
    project,
    path,
    setChapter,
    resize,
    draw,
    dispose,
    get actorScale() {
      return s.size
    },
    get pixelsPerMetre() {
      return s.density
    },
  }
  return api
}
