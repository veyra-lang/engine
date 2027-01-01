import { Quat, Vec3 } from '../render/math.mjs'
import { fail } from './bounds.mjs'
import { verifyEnvelope } from './gltf-motion.mjs'

// Only unique nonempty names can be used implicitly. Numeric glTF node
// indices are always available, including on rigs with duplicate names.
function lookup(rig) {
  const byIndex = new Map(),
    byName = new Map()
  for (const row of rig.nodes) {
    byIndex.set(row.index, row)
    if (row.name) byName.set(row.name, byName.has(row.name) ? null : row)
  }
  return {
    byName,
    get(key) {
      const row = typeof key === 'string' ? byName.get(key) : byIndex.get(key)
      if (!row) fail('Unknown or ambiguous rig node. Use a unique name or a glTF node index.')
      return row
    },
  }
}
export function describeRig(rig) {
  const joints = new Set(rig.skins.flatMap(s => s.joints))
  return Object.freeze(
    rig.nodes.map(({ name, index, parent, fixed }) =>
      Object.freeze({ name, index, parent, fixed, joint: joints.has(index) }),
    ),
  )
}
export function retarget(source, target, options = {}) {
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    Object.keys(options).some(k => !['links', 'rootMotion'].includes(k))
  )
    fail('Expected links and optional rootMotion.')
  const { links, rootMotion = 0 } = options
  if (!Number.isFinite(rootMotion) || rootMotion < 0 || rootMotion > 1000)
    fail('Choose a root-motion multiplier from 0 to 1000.')
  const src = lookup(source),
    dst = lookup(target)
  const pairs = new Map(),
    used = new Set()
  function connect(a, b) {
    if (pairs.has(a.index) || used.has(b.index)) fail('Map each node at most once.')
    if (a.fixed || b.fixed) fail('Use rotation, translation and scale nodes in a retarget map.')
    pairs.set(a.index, b)
    used.add(b.index)
  }
  if (links !== undefined) {
    if (!Array.isArray(links) || !links.length || links.length > source.nodes.length)
      fail('Supply a list of source/target links.')
    for (const entry of links) {
      if (!Array.isArray(entry) || entry.length !== 2)
        fail('Use pairs of source and target node IDs.')
      connect(src.get(entry[0]), dst.get(entry[1]))
    }
  } else {
    for (const [name, row] of src.byName) {
      const dest = dst.byName.get(name)
      if (row && dest && !row.fixed && !dest.fixed) connect(row, dest)
    }
  }
  // Mapped ancestors must correspond in both directions. Unmapped helper
  // joints may occur between them. Rest translations stay on the target.
  for (const [index, dest] of pairs) {
    let a = src.get(index).parent,
      b = dest.parent
    while (a !== null && !pairs.has(a)) a = src.get(a).parent
    while (b !== null && !used.has(b)) b = dst.get(b).parent
    if ((a === null ? null : pairs.get(a).index) !== b)
      fail('The mapped hierarchies are incompatible.')
  }
  let channels = 0
  const clips = source.clips.map(clip => {
    const tracks = []
    for (const track of clip.tracks) {
      const b = pairs.get(track.node)
      if (!b) continue
      const a = src.get(track.node)
      if (track.path === 'rotation') {
        const offset = new Quat()
          .fromArray(b.rotation)
          .multiply(new Quat().fromArray(a.rotation).invert())
          .normalize()
        tracks.push({ ...track, node: b.index, offset })
      } else if (
        track.path === 'translation' &&
        a.parent === null &&
        b.parent === null &&
        rootMotion
      ) {
        const data = new Float32Array(track.data.length)
        for (let k = 0; k < data.length; k++) {
          const j = k % 3
          const tangent = track.method === 'CUBICSPLINE' && Math.floor(k / 3) % 3 !== 1
          data[k] = tangent
            ? track.data[k] * rootMotion
            : b.translation[j] + rootMotion * (track.data[k] - a.translation[j])
          if (!Number.isFinite(data[k])) fail('Root motion exceeds the supported range.')
        }
        tracks.push({ ...track, node: b.index, data })
      }
    }
    channels += tracks.length
    return { ...clip, tracks }
  })
  if (!channels) fail('No rotation or root motion track matched this rig.')
  const rig = { ...target, clips, bindings: target.bindings.map(b => ({ ...b })) }
  verifyEnvelope(rig, rig.bindings)
  return rig
}

function vector(point) {
  if (
    !point ||
    point.length !== 3 ||
    ![point[0], point[1], point[2]].every(v => Number.isFinite(v) && Math.abs(v) <= 1e8)
  )
    fail('Use finite XYZ coordinates in model space.')
  return new Vec3().fromArray(point)
}
function uniform(row) {
  const s = row.scale
  return (
    !row.rest.fixed &&
    s.x > 1e-8 &&
    Math.abs(s.x - s.y) < 1e-6 * s.x &&
    Math.abs(s.x - s.z) < 1e-6 * s.x
  )
}
// Shortest arc and a pole vector solve one two-bone limb. Keep the
// animated twist, clamp unreachable positions and preserve both lengths.
function limb(nodes, limb) {
  const { first, middle, end, target, pole, weight } = limb
  if (!weight) return 'disabled'
  const base = nodes[first],
    elbow = nodes[middle],
    tip = nodes[end]
  for (let row = elbow; row; row = row.parent === null ? null : nodes[row.parent])
    if (!uniform(row)) return 'unsupported'
  const r = new Vec3().setFromMatrixPosition(base.world)
  const mid = new Vec3().setFromMatrixPosition(elbow.world)
  const foot = new Vec3().setFromMatrixPosition(tip.world)
  const upper = mid.clone().sub(r),
    lower = foot.clone().sub(mid)
  const a = upper.length(),
    b = lower.length()
  if (Math.min(a, b) < 1e-7) return 'degenerate'
  upper.divideScalar(a)
  lower.divideScalar(b)
  const direction = target.clone().sub(r)
  const distance = direction.length()
  if (distance < 1e-8) direction.copy(upper)
  else direction.divideScalar(distance)
  const normal = pole.clone().sub(r)
  normal.addScaledVector(direction, -normal.dot(direction))
  if (normal.lengthSq() < 1e-14)
    normal.copy(upper).addScaledVector(direction, -upper.dot(direction))
  if (normal.lengthSq() < 1e-14) {
    if (Math.abs(direction.x) < 0.7) normal.set(1, 0, 0)
    else normal.set(0, 1, 0)
    normal.addScaledVector(direction, -normal.dot(direction))
  }
  normal.normalize()
  const d = Math.min(a + b, Math.max(Math.abs(a - b), distance))
  const along = d > 1e-10 ? Math.min(a, Math.max(-a, (a * a + d * d - b * b) / (2 * d))) : 0
  const wanted = normal
    .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
    .addScaledVector(direction, along)
  const following = direction.multiplyScalar(d).sub(wanted).normalize()
  const turn = new Quat().setFromUnitVectors(upper, wanted.normalize())
  const nextTurn = new Quat().setFromUnitVectors(lower.applyQuaternion(turn), following)
  const world = new Quat()
  base.world.decompose(mid, world, foot)
  world.normalize()
  const nextWorld = turn.multiply(world).normalize()
  const local = base.rotation.clone().multiply(world.invert()).multiply(nextWorld).normalize()
  const child = nextWorld
    .clone()
    .invert()
    .multiply(nextTurn)
    .multiply(nextWorld)
    .multiply(elbow.rotation)
    .normalize()
  base.rotation.slerp(local, weight).normalize()
  elbow.rotation.slerp(child, weight).normalize()
  return Math.abs(d - distance) > 1e-6 ? 'clamped' : 'solved'
}
export function constraints(rig, config) {
  if (!Array.isArray(config) || config.length > 8) fail('Use up to eight two-bone constraints.')
  const index = lookup(rig),
    written = new Set()
  const list = []
  for (const spec of config) {
    if (
      !spec ||
      typeof spec !== 'object' ||
      Object.keys(spec).some(k => !['chain', 'target', 'pole', 'weight'].includes(k)) ||
      !Array.isArray(spec.chain) ||
      spec.chain.length !== 3
    )
      fail('Use a three-node limb, target and pole.')
    const [a, b, c] = spec.chain.map(index.get)
    const weight = spec.weight ?? 1
    if (b.parent !== a.index || c.parent !== b.index || a.fixed || b.fixed)
      fail('Use three consecutive nodes with movable first and middle joints.')
    if (written.has(a.index) || written.has(b.index))
      fail('Do not assign a joint to two constraints.')
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) fail('Use a limb weight from 0 to 1.')
    written.add(a.index)
    written.add(b.index)
    list.push({
      first: a.index,
      middle: b.index,
      end: c.index,
      weight,
      target: vector(spec.target),
      pole: vector(spec.pole),
    })
  }
  return list
}
export function applyConstraints(nodes, rig, list) {
  for (const item of list) {
    item.status = limb(nodes, item)
    if (item.status !== 'solved' && item.status !== 'clamped') continue
    // Refresh descendants before solving another chain and before skinning.
    for (const n of rig.nodes) {
      const row = nodes[n.index]
      if (n.fixed) row.world.copy(n.local)
      else row.world.compose(row.translation, row.rotation, row.scale)
      if (n.parent !== null) row.world.premultiply(nodes[n.parent].world)
    }
  }
}
