// A nonblocking GPU timer. Read completed queries only, discard the whole
// queue on a clock discontinuity and never touch a timer owned by the host.
export class Timer {
  constructor(gl, profile) {
    this.profile = profile
    this.frames = []
    this.gl = gl
    this.ids = []
    this.free = []
    this.running = null
    this.ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2')
  }
  begin(frame) {
    const { gl, ext, ids } = this
    if (!ext || gl.isContextLost()) return -1
    let time = -1
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      this.dispose()
      return -1
    }
    while (ids.length && gl.getQueryParameter(ids[0], gl.QUERY_RESULT_AVAILABLE)) {
      const id = ids.shift()
      time = gl.getQueryParameter(id, gl.QUERY_RESULT) * 0.000001
      if (this.profile) this.profile.recordGPU(this.frames.shift(), time)
      this.free.push(id)
    }
    if (ids.length >= 6 || this.running || gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY))
      return time
    this.running = this.free.pop() ?? gl.createQuery()
    if (this.running) {
      gl.beginQuery(ext.TIME_ELAPSED_EXT, this.running)
      if (this.profile) this.frames.push(frame)
    }
    return time
  }
  end() {
    if (!this.running) return
    if (!this.gl.isContextLost()) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)
      this.ids.push(this.running)
    }
    this.running = null
  }
  dispose() {
    this.end()
    for (const id of this.ids) this.gl.deleteQuery(id)
    for (const id of this.free) this.gl.deleteQuery(id)
    this.frames.length = this.ids.length = this.free.length = 0
  }
}
