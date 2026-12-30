import { Mat4, Quat, Vec3 } from '../render/math.mjs'
import { workspace } from '../render/kernel.mjs'
import { bytes, layout } from './skin-bytes.mjs'
import { fail } from './bounds.mjs'

const sources = new WeakMap()
const firstRotation = new Quat(),
  lastRotation = new Quat()
function exact(target, track, index) {
  const at = keyOffset(track, index)
  for (let k = 0; k < track.width; k++) target[k] = track.data[at + k]
  return target
}
const keyOffset = (track, i) => track.width * (track.method === 'CUBICSPLINE' ? 3 * i + 1 : i)

// The time search does not depend on the previously sampled frame. Each
// track has its own key times and clamps independently at its two ends.
function evaluate(track, time, target) {
  const { times, data, width, method, path } = track
  let i = 0,
    j = times.length - 1
  if (time <= times[i]) return exact(target, track, i)
  if (time >= times[j]) return exact(target, track, j)
  while (j - i > 1) {
    const mid = (i + j) >>> 1
    if (times[mid] <= time) i = mid
    else j = mid
  }
  const a = keyOffset(track, i),
    b = keyOffset(track, j)
  if (method === 'STEP' || times[i] === time) return exact(target, track, i)
  const duration = times[j] - times[i]
  const u = (time - times[i]) / duration
  if (method === 'LINEAR') {
    if (path === 'rotation') {
      firstRotation.fromArray(data, a).slerp(lastRotation.fromArray(data, b), u).toArray(target)
      return target
    }
    for (let k = 0; k < width; k++) target[k] = data[a + k] * (1 - u) + data[b + k] * u
    return target
  }
  const q = u * u,
    c = q * u
  const p0 = 2 * c - 3 * q + 1,
    p1 = 3 * q - 2 * c,
    m0 = (c - 2 * q + u) * duration,
    m1 = (c - q) * duration
  for (let k = 0; k < width; k++)
    target[k] =
      p0 * data[a + k] + m0 * data[a + width + k] + p1 * data[b + k] + m1 * data[b - width + k]
  return target
}
function animated(track, time, node, tmp) {
  // Convert the selected key or interpolated values into a reusable TRS.
  evaluate(track, time, tmp)
  const value = node[track.path]
  value.fromArray(tmp)
  if (track.path === 'rotation') {
    // A malformed spline can pass through an all-zero quaternion. Keep its
    // rest direction instead of producing NaNs or a random orientation.
    if (value.dot(value) < 1e-20) value.fromArray(node.rest.rotation)
    value.normalize()
  }
}
function makeTransforms(rig) {
  const nodes = []
  for (const n of rig.nodes) {
    const row = {
      parent: n.parent,
      world: new Mat4(),
      rest: n,
      translation: new Vec3(),
      rotation: new Quat(),
      scale: new Vec3(),
    }
    nodes[n.index] = row
  }
  const palettes = rig.skins.map(s => s.joints.map(() => new Mat4()))
  const tmp = new Float64Array(4)
  function update(clip, time) {
    for (const n of rig.nodes) {
      if (n.fixed) continue
      const state = nodes[n.index]
      state.translation.fromArray(n.translation)
      state.rotation.fromArray(n.rotation)
      state.scale.fromArray(n.scale)
    }
    if (clip) for (const track of clip.tracks) animated(track, time, nodes[track.node], tmp)
    for (const n of rig.nodes) {
      const row = nodes[n.index]
      if (n.fixed || !clip) row.world.copy(n.local)
      else row.world.compose(row.translation, row.rotation, row.scale)
      if (n.parent !== null) row.world.premultiply(nodes[n.parent].world)
    }
    for (let i = 0; i < rig.skins.length; i++) {
      const s = rig.skins[i],
        output = palettes[i]
      for (let j = 0; j < s.joints.length; j++)
        output[j].multiplyMatrices(nodes[s.joints[j]].world, s.inverse[j])
    }
  }
  return { nodes, palettes, update }
}

const joining = ['JOINTS_0', 'WEIGHTS_0', 'JOINTS_1', 'WEIGHTS_1']
// Four or eight joints per vertex, side by side. A skin has up to 128.
function influences({ JOINTS_0: a, WEIGHTS_0: u, JOINTS_1: b, WEIGHTS_1: v }) {
  if (!a) return null
  if (!b) return { width: 4, joints: Uint8Array.from(a), weights: u }
  const joints = new Uint8Array(2 * a.length),
    weights = new Float32Array(2 * a.length)
  for (let i = 0; i < a.length; i += 4) {
    joints.set(a.subarray(i, i + 4), 2 * i)
    joints.set(b.subarray(i, i + 4), 2 * i + 4)
    weights.set(u.subarray(i, i + 4), 2 * i)
    weights.set(v.subarray(i, i + 4), 2 * i + 4)
  }
  return { width: 8, joints, weights }
}
function makePart(part) {
  const attrs = { ...part.attrs }
  let bytes = part.order.byteLength
  for (const key of ['POSITION', 'NORMAL', 'TANGENT'])
    if (attrs[key]) {
      attrs[key] = new Float32Array(attrs[key].length)
      bytes += attrs[key].byteLength
    }
  // Joint indices and original weights remain private. A rendered pose
  // needs only regular vertex attributes.
  for (const key of joining) delete attrs[key]
  const order = new part.order.constructor(part.order.length)
  return { ...part, attrs, order, bytes }
}
function winding(source, order, mirrored) {
  if (!mirrored) order.set(source)
  else
    for (let j = 0; j < order.length; j += 3) {
      order[j] = source[j]
      order[j + 1] = source[j + 2]
      order[j + 2] = source[j + 1]
    }
}
const streams = [
  ['POSITION', 'points', 3],
  ['NORMAL', 'normals', 3],
  ['TANGENT', 'tangents', 4],
]
let shared
function projector(rig) {
  const transform = makeTransforms(rig)
  const parts = rig.parts.map(makePart)
  const bounds = { min: new Vec3(), max: new Vec3() }
  const side = []
  function sample(clip, time) {
    transform.update(clip, time)
    const kernel = (shared ??= workspace(bytes, layout)),
      { api, bones, joints, weights } = kernel
    const room = joints.length / 8
    api.empty()
    for (let i = 0; i < parts.length; i++) {
      const { node, skin } = rig.bindings[i],
        joined = rig.joined[i]
      // glTF skins map straight from mesh-local to scene space. The mesh
      // node's own transform must not be multiplied in a second time.
      let mirrored = false
      if (joined) transform.palettes[skin].forEach((m, j) => bones.set(m.elements, 16 * j))
      else {
        const fixed = transform.nodes[node].world
        mirrored = fixed.signedVolume() < 0
        kernel.matrix.set(fixed.elements)
        api.orient()
      }
      const { attrs, order } = parts[i]
      const source = rig.parts[i].attrs
      if (side[i] !== mirrored) {
        winding(rig.parts[i].order, order, mirrored)
        side[i] = mirrored
      }
      const count = source.POSITION.length / 3,
        width = joined?.width ?? 0
      for (let first = 0; first < count; first += room) {
        const n = Math.min(room, count - first)
        for (const [name, column, size] of streams)
          if (attrs[name])
            kernel[column].set(source[name].subarray(size * first, size * (first + n)))
        if (joined) {
          joints.set(joined.joints.subarray(width * first, width * (first + n)))
          weights.set(joined.weights.subarray(width * first, width * (first + n)))
        }
        api.place(n, width, !!attrs.NORMAL, !!attrs.TANGENT, mirrored ? -1 : 1)
        for (const [name, column, size] of streams)
          attrs[name]?.set(kernel[column].subarray(0, size * n), size * first)
      }
    }
    bounds.min.fromArray(kernel.low)
    bounds.max.fromArray(kernel.high)
  }
  return { sample, parts, bounds }
}

export function embedRig(model, rig) {
  rig.parts = model.parts
  rig.joined = rig.parts.map(part => influences(part.attrs))
  const base = projector(rig)
  base.sample(null, 0)
  model.parts = base.parts
  model.bounds = base.bounds
  model.geometryBytes += rig.bytes + base.parts.reduce((n, p) => n + p.bytes, 0)
  model.clips = Object.freeze(
    rig.clips.map(({ name, index, duration, tracks }) =>
      Object.freeze({ name, index, duration, channels: tracks.length }),
    ),
  )
  model.skins = rig.skins.length
  model.joints = rig.skins.reduce((n, skin) => n + skin.joints.length, 0)
  model.poseNodes = rig.nodes.length + model.joints
  model.poseBytes = base.parts.reduce((n, p) => n + p.bytes, 0)
  if (rig.clips.length) sources.set(model, rig)
}

// A player owns its own mutable frame and palettes. Static UVs, colours
// and materials are shared with the decoded model. Allocate one per view
// or playback schedule, never one per rendered frame.
export function createPose(model) {
  const rig = sources.get(model)
  if (!rig) fail('Choose a decoded GLB with animation clips.')
  const { parts, bounds, sample } = projector(rig)
  let current = -1,
    at = 0
  function seek(index, seconds) {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= rig.clips.length ||
      !Number.isFinite(seconds)
    )
      fail('Use a valid clip number and time in seconds.')
    const clip = rig.clips[index]
    const t = Math.fround(Math.max(0, Math.min(seconds, clip.duration)))
    if (current === index && at === t) return false
    sample(clip, t)
    current = index
    at = t
    return true
  }
  function rest() {
    if (current === -1) return false
    sample(null, 0)
    current = -1
    at = 0
    return true
  }
  sample(null, 0)
  return {
    parts,
    bounds,
    get index() {
      return current
    },
    get seconds() {
      return at
    },
    seek,
    rest,
  }
}
