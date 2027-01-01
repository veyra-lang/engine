// Capture fixed-size columns instead of retaining jobs, scenes or frames.
// IDs never repeat, including after reset. Late device results can therefore
// be discarded without contaminating a new frame that reuses the same slot.
export class FrameProfiler {
  #capacity
  #id = 0
  #frames = 0
  #stamp
  #pending = 0
  #start = 0
  #last = 0
  #clock
  #columns = new Map()
  constructor(capacity = 120, clock = () => performance.now()) {
    if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 4096)
      throw RangeError('Profile between 1 and 4096 frames.')
    if (typeof clock !== 'function') throw TypeError('Expected a clock in milliseconds.')
    this.#capacity = capacity
    this.#clock = clock
    this.#stamp = new Float64Array(capacity)
    this.#column('cpu')
    this.#column('gpu')
  }
  get capacity() {
    return this.#capacity
  }
  get count() {
    return this.#frames
  }
  get latest() {
    return this.#frames ? this.#stamp[(this.#cursor - 1 + this.#capacity) % this.#capacity] : 0
  }
  #cursor = 0
  #column(name) {
    let column = this.#columns.get(name)
    if (column) return column
    if (
      typeof name !== 'string' ||
      !/^[a-zA-Z][a-zA-Z0-9_.-]{0,47}$/.test(name) ||
      this.#columns.size >= 34
    )
      throw RangeError('Use up to 32 named frame phases.')
    column = { values: new Float64Array(this.#capacity).fill(NaN), current: NaN }
    this.#columns.set(name, column)
    return column
  }
  begin() {
    this.#pending = ++this.#id
    for (const col of this.#columns.values()) col.current = NaN
    this.#last = this.#start = this.#clock()
    return this.#pending
  }
  mark(name) {
    if (!this.#pending) throw Error('Begin a profile before marking a phase.')
    if (name === 'cpu' || name === 'gpu')
      throw RangeError('cpu and gpu are reserved timing columns.')
    const now = this.#clock()
    const col = this.#column(name)
    col.current = (col.current || 0) + Math.max(0, now - this.#last)
    this.#last = now
  }
  end() {
    if (!this.#pending) throw Error('Begin a profile before ending a frame.')
    const ms = this.#clock() - this.#start
    if (!Number.isFinite(ms) || ms < 0)
      throw RangeError('Expected a monotonic clock in milliseconds.')
    this.#columns.get('cpu').current = ms
    const id = this.#pending
    this.#pending = 0
    this.#stamp[this.#cursor] = id
    for (const col of this.#columns.values()) col.values[this.#cursor] = col.current
    this.#frames = Math.min(this.#capacity, this.#frames + 1)
    this.#cursor = (this.#cursor + 1) % this.#capacity
    return id
  }
  #slot(id) {
    if (!Number.isSafeInteger(id) || id <= 0 || id > this.latest) return -1
    // Constant time on complete sequences. A failed render may leave gaps.
    const i =
      (this.#cursor - 1 - ((this.latest - id) % this.#capacity) + this.#capacity) % this.#capacity
    return this.#stamp[i] === id ? i : this.#stamp.indexOf(id)
  }
  recordGPU(id, ms) {
    if (!(ms >= 0) || !Number.isFinite(ms)) return false
    const i = this.#slot(id)
    if (i === -1) return false
    this.#columns.get('gpu').values[i] = ms
    return true
  }
  sample(id = this.latest) {
    const i = this.#slot(id)
    if (i === -1) return null
    const row = {}
    for (const [name, col] of this.#columns)
      if (Number.isFinite(col.values[i])) row[name] = col.values[i]
    return row
  }
  summary() {
    const out = {}
    for (const [name, col] of this.#columns) {
      const values = col.values.filter(Number.isFinite).sort()
      const count = values.length
      if (count)
        out[name] = {
          count,
          median: values[Math.ceil(count * 0.5) - 1],
          p95: values[Math.ceil(count * 0.95) - 1],
          max: values[count - 1],
        }
    }
    return out
  }
  reset() {
    this.#frames = this.#pending = this.#cursor = 0
    this.#stamp.fill(0)
    this.#columns.clear()
    this.#column('cpu')
    this.#column('gpu')
  }
}
