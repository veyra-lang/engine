import { poseAccess } from './pose-access.mjs'
import { Mat3, Mat4, Quat, Vec3 } from '../render/math.mjs'
import { fail } from './bounds.mjs'
import { describeRig, retarget, constraints, applyConstraints } from './rig.mjs'
import { deform } from './morph.mjs'

const sources = new WeakMap()
const identity = new Mat4()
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
  if (track.path === 'weights') {
    evaluate(track, time, node.weights)
    return
  }
  evaluate(track, time, tmp)
  const value = node[track.path]
  value.fromArray(tmp)
  if (track.path === 'rotation') {
    // A malformed spline can pass through an all-zero quaternion. Keep its
    // rest direction instead of producing NaNs or a random orientation.
    if (value.dot(value) < 1e-20) value.fromArray(node.rest.rotation)
    else if (track.offset) value.premultiply(track.offset)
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
      weights: n.weights?.slice(),
      translation: new Vec3(),
      rotation: new Quat(),
      scale: new Vec3(),
    }
    nodes[n.index] = row
  }
  const palettes = rig.skins.map(s => s.joints.map(() => new Mat4()))
  const tmp = new Float64Array(4)
  let target
  function channels(set, clip, time) {
    for (const n of rig.nodes) {
      const state = set[n.index]
      if (n.weights) state.weights.set(n.weights)
      if (n.fixed) continue
      state.translation.fromArray(n.translation)
      state.rotation.fromArray(n.rotation)
      state.scale.fromArray(n.scale)
    }
    if (clip) for (const track of clip.tracks) animated(track, time, set[track.node], tmp)
  }
  function update(clip, time, other, otherTime, amount, overrides, limbs, driver) {
    channels(nodes, clip, time)
    if (other) {
      // Both clips start from rest, including properties that only one
      // clip animates. Blend in local space before applying parents, inverse
      // bind matrices or vertex weights. Skin each vertex exactly once.
      target ??= nodes.map(row => ({
        rest: row.rest,
        weights: row.weights?.slice(),
        translation: new Vec3(),
        rotation: new Quat(),
        scale: new Vec3(),
      }))
      channels(target, other, otherTime)
      for (const n of rig.nodes) {
        if (n.fixed) continue
        const a = nodes[n.index],
          b = target[n.index]
        a.translation.lerp(b.translation, amount)
        a.rotation.slerp(b.rotation, amount).normalize()
        a.scale.lerp(b.scale, amount)
        if (a.weights)
          for (let i = 0; i < a.weights.length; i++)
            a.weights[i] += amount * (b.weights[i] - a.weights[i])
      }
    }
    for (const n of rig.nodes) {
      const row = nodes[n.index]
      if (overrides?.has(n.index)) row.weights.set(overrides.get(n.index))
      if (n.fixed || !clip) row.world.copy(n.local)
      else row.world.compose(row.translation, row.rotation, row.scale)
      if (n.parent !== null) row.world.premultiply(nodes[n.parent].world)
    }
    if (limbs?.length) applyConstraints(nodes, rig, limbs)
    if (driver) driver(nodes)
    for (let i = 0; i < rig.skins.length; i++) {
      const s = rig.skins[i],
        output = palettes[i]
      for (let j = 0; j < s.joints.length; j++)
        output[j].multiplyMatrices(nodes[s.joints[j]].world, s.inverse[j])
    }
  }
  return { nodes, palettes, update }
}

function blend(attrs, palette, index, scratch) {
  const { JOINTS_0: joints, WEIGHTS_0: weights, JOINTS_1: extra, WEIGHTS_1: other } = attrs
  const first = index * 4
  if (weights[first] === 1) return palette[joints[first]]
  const e = scratch.elements
  e.fill(0)
  for (let k = 0; k < (extra ? 8 : 4); k++) {
    const offset = first + (k & 3)
    const w = (k < 4 ? weights : other)[offset]
    if (!w) continue
    const a = palette[(k < 4 ? joints : extra)[offset]].elements
    for (let j = 0; j < 12; j += 4) {
      e[j] += w * a[j]
      e[j + 1] += w * a[j + 1]
      e[j + 2] += w * a[j + 2]
    }
    e[12] += w * a[12]
    e[13] += w * a[13]
    e[14] += w * a[14]
  }
  e[15] = 1
  return scratch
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
  for (const key of ['JOINTS_0', 'WEIGHTS_0', 'JOINTS_1', 'WEIGHTS_1']) delete attrs[key]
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
function projector(rig) {
  const point = new Vec3(),
    mixed = new Mat4(),
    normal = new Mat3()
  const transform = makeTransforms(rig)
  const parts = rig.parts.map(makePart)
  const bounds = { min: new Vec3(), max: new Vec3() }
  const side = []
  function sample(clip, time, other, otherTime, amount, overrides, limbs, driver) {
    transform.update(clip, time, other, otherTime, amount, overrides, limbs, driver)
    bounds.min.setScalar(Infinity)
    bounds.max.setScalar(-Infinity)
    for (let i = 0; i < parts.length; i++) {
      const { node, skin, targets } = rig.bindings[i]
      const palette = transform.palettes[skin]
      // glTF skins map straight from mesh-local to scene space. The mesh
      // node's own transform must not be multiplied in a second time.
      const fixed = palette ? identity : transform.nodes[node].world
      const mirrored = !palette && fixed.signedVolume() < 0
      const { attrs, order } = parts[i]
      const base = rig.parts[i].attrs
      const source = targets ? deform(base, attrs, targets, transform.nodes[node].weights) : base
      if (side[i] !== mirrored) {
        winding(rig.parts[i].order, order, mirrored)
        side[i] = mirrored
      }
      let previous = null
      if (attrs.NORMAL && !palette) normal.getNormalMatrix(fixed)
      for (let j = 0, v = 0; j < source.POSITION.length; j += 3, v++) {
        const matrix = palette ? blend(base, palette, v, mixed) : fixed
        point.fromArray(source.POSITION, j).applyMatrix4(matrix)
        point.toArray(attrs.POSITION, j)
        bounds.min.min(point)
        bounds.max.max(point)
        if (attrs.NORMAL) {
          // Adjacent rigid vertices often follow the same bone. A blended
          // matrix is mutable scratch and must always recompute its inverse.
          if (palette && (matrix === mixed || matrix !== previous)) normal.getNormalMatrix(matrix)
          previous = matrix
          point.fromArray(source.NORMAL, j).applyMatrix3(normal).normalize()
          if (point.lengthSq() === 0) point.set(0, 1, 0)
          point.toArray(attrs.NORMAL, j)
        }
        if (attrs.TANGENT) {
          const offset = v * 4
          point
            .fromArray(source.TANGENT, offset)
            .transformDirection(matrix)
            .toArray(attrs.TANGENT, offset)
          attrs.TANGENT[offset + 3] = source.TANGENT[offset + 3] * (mirrored ? -1 : 1)
        }
      }
    }
  }
  return { sample, parts, bounds, nodes: transform.nodes }
}

export function embedRig(model, rig) {
  rig.parts = model.parts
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
  const morphs = rig.nodes.filter(n => n.weights)
  if (morphs.length) {
    model.morphs = Object.freeze(
      morphs.map(n =>
        Object.freeze({ node: n.index, weights: Object.freeze(Array.from(n.weights)) }),
      ),
    )
    // Live values, an optional second clip, and an optional manual override.
    model.poseBytes += 3 * morphs.reduce((sum, n) => sum + n.weights.byteLength, 0)
  }
  sources.set(model, rig)
}

// A player owns its own mutable frame and palettes. Static UVs, colours
// and materials are shared with the decoded model. Allocate one per view
// or playback schedule, never one per rendered frame.
function rigFor(model) {
  const rig = sources.get(model)
  if (!rig) fail('Choose a decoded GLB with a skin, animation clips or morph targets.')
  return rig
}
export function rigNodes(model) {
  return describeRig(rigFor(model))
}
export function createRetargetedPose(source, destination, options) {
  return poseForRig(retarget(rigFor(source), rigFor(destination), options))
}
export function createPose(model) {
  return poseForRig(rigFor(model))
}
function poseForRig(rig) {
  let limbs = []
  const { parts, bounds, sample: project, nodes } = projector(rig)
  let driven = false
  function sample(clip, time, other, otherTime, amount, overrides, limbs, driver) {
    project(clip, time, other, otherTime, amount, overrides, limbs, driver)
    driven = !!driver
  }
  const overrides = new Map()
  let current = -1,
    at = 0,
    second = -1,
    nextTime = 0,
    weight = 0
  function clamped(index, seconds) {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= rig.clips.length ||
      !Number.isFinite(seconds)
    )
      fail('Use a valid clip number and time in seconds.')
    return Math.fround(Math.max(0, Math.min(seconds, rig.clips[index].duration)))
  }
  function seek(index, seconds) {
    const t = clamped(index, seconds)
    if (!driven && current === index && at === t && !weight) return false
    sample(rig.clips[index], t, null, 0, 0, overrides, limbs)
    weight = 0
    second = -1
    current = index
    at = t
    return true
  }
  function mix(from, seconds, to, toSeconds, amount) {
    const a = clamped(from, seconds),
      b = clamped(to, toSeconds)
    if (!Number.isFinite(amount) || amount < 0 || amount > 1)
      fail('Use a blend weight from 0 to 1.')
    if (amount === 0 || (from === to && a === b)) return seek(from, a)
    if (amount === 1) return seek(to, b)
    if (
      !driven &&
      current === from &&
      at === a &&
      second === to &&
      nextTime === b &&
      weight === amount
    )
      return false
    sample(rig.clips[from], a, rig.clips[to], b, amount, overrides, limbs)
    current = from
    at = a
    second = to
    nextTime = b
    weight = amount
    return true
  }
  function rest() {
    if (!driven && current === -1 && !overrides.size && !limbs.length) return false
    overrides.clear()
    limbs = []
    sample(null, 0)
    current = -1
    second = -1
    weight = 0
    at = 0
    return true
  }
  function weights(node) {
    if (!Number.isInteger(node) || !nodes[node]?.weights) fail('Choose a node with morph targets.')
    return nodes[node].weights
  }
  function setMorph(node, values) {
    const size = weights(node).length
    if (values === null) {
      if (!overrides.delete(node)) return false
    } else {
      if (!values || values.length !== size) fail('Provide one weight per target.')
      let same = true
      const old = overrides.get(node)
      const updated = new Float64Array(size)
      for (let i = 0; i < size; i++) {
        const value = values[i]
        if (!Number.isFinite(value) || Math.abs(value) > 1)
          fail('Manual morph weights must be between -1 and 1.')
        if (value !== old?.[i]) same = false
        updated[i] = value
      }
      if (same) return false
      overrides.set(node, updated)
    }
    sample(rig.clips[current], at, rig.clips[second], nextTime, weight, overrides, limbs)
    return true
  }
  sample(null, 0)
  const api = {
    parts,
    bounds,
    get index() {
      return current
    },
    get seconds() {
      return at
    },
    get blend() {
      return weight ? { index: second, seconds: nextTime, weight } : null
    },
    setMorph,
    setIK(list) {
      const next = constraints(rig, list)
      limbs = next
      sample(rig.clips[current], at, rig.clips[second], nextTime, weight, overrides, limbs)
      return limbs.map(x => x.status)
    },
    get ikStatus() {
      return limbs.map(x => x.status)
    },
    nodePosition(index) {
      if (!Number.isSafeInteger(index) || !nodes[index]) fail('Unknown node index.')
      return Array.from(nodes[index].world.elements.slice(12, 15))
    },
    morphWeights(node) {
      return Array.from(weights(node))
    },
    seek,
    mix,
    rest,
  }
  poseAccess.set(api, {
    rig,
    nodes,
    apply(driver) {
      sample(rig.clips[current], at, rig.clips[second], nextTime, weight, overrides, limbs, driver)
    },
  })
  return api
}
