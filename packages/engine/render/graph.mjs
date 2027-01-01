import { Target, DepthTexture } from './paint.mjs'
import { Vec2 } from './math.mjs'

// Every pass has one output. Reads always name the producing pass. This
// removes implicit write ordering and feedback within the same frame.
function record(value, allowed) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some(k => !allowed.includes(k))
  )
    throw TypeError('Invalid render graph declaration.')
}
function surface(options = {}) {
  record(options, ['scale', 'depth', 'samples', 'type', 'filter', 'format', 'colorSpace'])
  const {
    scale = 1,
    depth = true,
    samples = 0,
    type = 'byte',
    filter = 'linear',
    format = 'rgba',
    colorSpace = 'linear',
  } = options
  if (
    !(Number.isFinite(scale) && scale > 0 && scale <= 4) ||
    ![false, true, 'texture'].includes(depth) ||
    ![0, 2, 4, 8].includes(samples) ||
    !['byte', 'half', 'float'].includes(type) ||
    !['linear', 'nearest'].includes(filter) ||
    !['red', 'rg', 'rgba'].includes(format) ||
    !['linear', 'srgb'].includes(colorSpace) ||
    (colorSpace === 'srgb' && (type !== 'byte' || format !== 'rgba'))
  )
    throw RangeError('Unsupported graph target settings.')
  return { scale, depth, samples, type, filter, format, colorSpace }
}
function plan(passes, output) {
  if (!Array.isArray(passes) || !passes.length || passes.length > 256)
    throw RangeError('Declare 1–256 render passes.')
  const map = new Map()
  for (const pass of passes) {
    record(pass, ['name', 'reads', 'target', 'draw'])
    const { name, reads = [], draw } = pass
    if (typeof name !== 'string' || !/^[a-zA-Z][\w.-]{0,62}$/.test(name) || map.has(name))
      throw RangeError('Use a distinct name for each pass.')
    if (!Array.isArray(reads) || reads.length > 256 || new Set(reads).size !== reads.length)
      throw TypeError('Pass inputs must be a list of unique names.')
    if (typeof draw !== 'function' || draw.constructor?.name === 'AsyncFunction')
      throw TypeError('Use a synchronous draw function.')
    if (name === output && pass.target !== undefined)
      throw TypeError('The final pass writes to the current target.')
    map.set(name, {
      name,
      reads: [...reads],
      draw,
      target: name === output ? null : surface(pass.target),
      status: 0,
      slot: -1,
      last: -1,
    })
  }
  const ordered = []
  function visit(key) {
    const node = map.get(key)
    if (!node) throw RangeError('Missing render pass ' + String(key))
    if (node.status === 1) throw RangeError('Cycle at render pass ' + key)
    if (node.status === 2) return
    node.status = 1
    for (const read of node.reads) {
      if (read === output) throw RangeError('The final pass cannot be sampled.')
      visit(read)
    }
    node.status = 2
    ordered.push(node)
  }
  visit(output)
  const useful = ordered.length
  // Even unreachable declarations must be valid. No target is reserved
  // for these nodes and their callbacks never run.
  for (const name of map.keys()) visit(name)
  const skipped = ordered.splice(useful).map(row => row.name)
  ordered.forEach(({ reads }, index) => {
    for (const k of reads) map.get(k).last = index
  })
  const pool = []
  for (const [index, node] of ordered.entries()) {
    if (!node.target) continue
    const key = JSON.stringify(node.target)
    let slot = pool.findIndex(s => s.key === key && s.last < index)
    if (slot < 0) {
      slot = pool.length
      pool.push({ key, settings: node.target, last: 0, refs: 0 })
    }
    pool[slot].refs++
    pool[slot].last = node.last
    node.slot = slot
  }
  for (const node of ordered) node.sources = node.reads.map(k => map.get(k).slot)
  return { ordered, pool, skipped }
}
function dimensions({ settings }, width, height) {
  const { scale, format, type, depth, samples } = settings
  const w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale))
  const color = { red: 1, rg: 2, rgba: 4 }[format] * { byte: 1, half: 2, float: 4 }[type]
  // Reserve requested samples even when the driver negotiates fewer. The
  // depth resolve exists only for a depth texture. Excludes driver overhead.
  const d = depth ? 4 : 0
  const bpp = samples ? color + (depth === 'texture' ? 4 : 0) + samples * (color + d) : color + d
  return { w, h, bytes: w * h * bpp }
}
function make(settings, { w, h }) {
  const { depth, type, samples, filter, format, colorSpace } = settings
  return new Target(w, h, {
    type,
    samples,
    format,
    colorSpace,
    minFilter: filter,
    magFilter: filter,
    depthBuffer: !!depth,
    depthTexture: depth === 'texture' ? new DepthTexture(w, h) : null,
  })
}
export class RenderGraph {
  #plan
  #budget
  #targets = []
  #bindings = []
  #width = 0
  #height = 0
  #bytes = 0
  #busy = false
  #closed = false
  #size = new Vec2()
  #renderer
  constructor(passes, { output = 'present', maxBytes = 128 * 1024 * 1024 } = {}) {
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 1)
      throw RangeError('Choose a positive byte budget.')
    this.#plan = plan(passes, output)
    this.#budget = maxBytes
  }
  get bytes() {
    return this.#bytes
  }
  describe(width, height) {
    if (this.#closed) throw Error('Render graph was disposed.')
    if (![width, height].every(v => Number.isSafeInteger(v) && v >= 1 && v <= 65536))
      throw RangeError('Expected render dimensions 1–65536.')
    const { ordered, pool, skipped } = this.#plan
    const sizes = pool.map(slot => dimensions(slot, width, height))
    return {
      passes: ordered.map(row => ({ name: row.name, reads: row.reads.slice(), slot: row.slot })),
      skipped: skipped.slice(),
      targets: sizes.length,
      bytes: sizes.reduce((n, d) => n + d.bytes, 0),
      separateBytes: sizes.reduce((n, d, i) => n + d.bytes * pool[i].refs, 0),
      sizes,
    }
  }
  #fit(renderer, w, h) {
    if (this.#width === w && this.#height === h) return
    const info = this.describe(w, h)
    if (info.bytes > this.#budget)
      throw RangeError('Render graph exceeds the target budget: ' + info.bytes + ' bytes.')
    const limit = renderer.capabilities.maxTextureSize
    if (info.sizes.some(d => Math.max(d.w, d.h) > limit))
      throw RangeError('A render graph target exceeds the device limit.')
    if (!renderer.capabilities.halfFloat && this.#plan.pool.some(s => s.settings.type !== 'byte'))
      throw RangeError('The device cannot render to floating point targets.')
    const targets = this.#plan.pool.map((slot, j) => make(slot.settings, info.sizes[j]))
    const bindings = this.#plan.ordered.map(node => {
      const textures = Object.create(null),
        depths = Object.create(null)
      for (let i = 0; i < node.sources.length; i++) {
        const input = targets[node.sources[i]],
          name = node.reads[i]
        textures[name] = input.texture
        if (input.depthTexture) depths[name] = input.depthTexture
      }
      return [node.draw, Object.freeze(textures), Object.freeze(depths), targets[node.slot] ?? null]
    })
    for (const t of this.#targets) t.dispose()
    this.#targets = targets
    this.#bindings = bindings
    this.#width = w
    this.#height = h
    this.#bytes = info.bytes
    this.#renderer = renderer
  }
  render(renderer, data) {
    if (this.#closed) throw Error('Render graph was disposed.')
    if (this.#busy) throw Error('Recursive graph render.')
    if (this.#renderer && renderer !== this.#renderer)
      throw Error('Use one render graph per renderer.')
    if (renderer.lost || renderer.disposed) throw Error('Render device is unavailable.')
    const before = renderer.getRenderTarget()
    if (before && this.#targets.includes(before))
      throw Error('A transient target cannot be the output.')
    if (before) this.#size.set(before.width, before.height)
    else renderer.getDrawingBufferSize(this.#size)
    this.#fit(renderer, this.#size.x, this.#size.y)
    this.#busy = true
    try {
      for (const [draw, textures, depths, temporary] of this.#bindings) {
        const output = temporary ?? before
        renderer.setRenderTarget(output)
        const result = draw({
          renderer,
          textures,
          depths,
          output,
          width: output?.width ?? this.#width,
          height: output?.height ?? this.#height,
          data,
        })
        if (result?.then) throw TypeError('A render graph callback must complete synchronously.')
        if (renderer.getRenderTarget() !== output)
          throw Error('Restore the pass target before returning.')
      }
    } finally {
      try {
        renderer.setRenderTarget(before)
      } finally {
        this.#busy = false
      }
    }
  }
  dispose() {
    if (this.#busy) throw Error('Cannot dispose a graph inside a pass.')
    for (const target of this.#targets) target.dispose()
    this.#targets = []
    this.#bindings = []
    this.#bytes = 0
    this.#renderer = null
    this.#plan = null
    this.#closed = true
  }
}
