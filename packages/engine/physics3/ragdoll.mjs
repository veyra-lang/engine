import { Mat4, Quat, Vec3 } from '../render/math.mjs'
import { poseAccess } from '../assets/pose-access.mjs'
import { own, owned } from './ownership.mjs'

const up = new Vec3(0, 1, 0),
  one = new Vec3(1, 1, 1)
const owners = new WeakMap()
function nodeLookup(rig) {
  const keys = new Map()
  for (const n of rig.nodes) {
    keys.set(n.index, n)
    if (n.name) keys.set(n.name, keys.has(n.name) ? null : n)
  }
  return id => {
    const n = keys.get(id)
    if (!n) throw RangeError('Choose a unique node name or a glTF node index.')
    return n
  }
}
function conformal(matrix) {
  const e = matrix.elements
  const x = new Vec3().fromArray(e),
    y = new Vec3().fromArray(e, 4),
    z = new Vec3().fromArray(e, 8)
  const r = x.lengthSq(),
    tol = r * 1e-4
  return (
    r > 1e-12 &&
    matrix.signedVolume() > 0 &&
    Math.abs(y.lengthSq() - r) < tol &&
    Math.abs(z.lengthSq() - r) < tol &&
    Math.abs(x.dot(y)) < tol &&
    Math.abs(x.dot(z)) < tol &&
    Math.abs(y.dot(z)) < tol
  )
}
function configuration(access, options) {
  const { rig, nodes } = access
  if (
    !options ||
    typeof options !== 'object' ||
    Object.keys(options).some(
      key =>
        ![
          'bones',
          'velocity',
          'friction',
          'restitution',
          'layer',
          'accepts',
          'angularDamping',
          'linearDamping',
        ].includes(key),
    )
  )
    throw TypeError('Use a list of bones and chassis material settings.')
  const { bones, ...common } = options
  if (!Array.isArray(bones) || !bones.length || bones.length > 128)
    throw RangeError('Use 1–128 bones.')
  const lookup = nodeLookup(rig),
    parts = new Map()
  for (const item of bones) {
    if (
      !item ||
      typeof item !== 'object' ||
      Object.keys(item).some(k => !['from', 'to', 'radius', 'mass', 'hinge'].includes(k))
    )
      throw TypeError('Invalid bone.')
    const { from, to, radius = 0.08, mass = 1, hinge } = item
    const a = lookup(from),
      b = lookup(to)
    if (b.parent !== a.index || parts.has(a.index))
      throw RangeError('Use a distinct parent and one direct child per segment.')
    if (!Number.isFinite(radius) || radius <= 0.0001 || !Number.isFinite(mass) || mass < 0.001)
      throw RangeError('Expected positive bone radius and mass.')
    const start = nodes[a.index].world
    if (!conformal(start)) throw RangeError('Use a uniform positive scale for a physical bone.')
    const p = new Vec3().setFromMatrixPosition(start),
      q = new Vec3().setFromMatrixPosition(nodes[b.index].world)
    const axis = q.clone().sub(p)
    const length = axis.length()
    if (length < 1e-5) throw RangeError('A physical segment needs a nonzero length.')
    const rotation = new Quat().setFromUnitVectors(up, axis.normalize())
    const centre = q.lerp(p, 0.5)
    // Local bone orientation is generally different from the capsule basis.
    const bind = new Mat4().compose(centre, rotation, one).invert().multiply(start)
    if (hinge && (!hinge.axis || Object.keys(hinge).some(k => !['axis', 'limits'].includes(k))))
      throw TypeError('Use a world hinge axis and optional limits.')
    const body = {
      ...common,
      radius,
      mass,
      height: length + 2 * radius,
      position: centre.toArray(),
      rotation: rotation.toArray(),
    }
    parts.set(a.index, { bone: a, anchor: p.toArray(), body, bind, hinge })
  }
  let roots = 0
  for (const row of parts.values()) {
    let parent = row.bone.parent
    while (parent !== null && !parts.has(parent)) parent = lookup(parent).parent
    row.parent = parts.get(parent)
    if (!row.parent) {
      roots++
      if (row.hinge) throw RangeError('The root has no parent for a hinge.')
    }
  }
  if (roots !== 1) throw RangeError('Connect all physical segments to one skeleton root.')
  return parts
}
export function createRagdoll(world, pose, options) {
  const access = poseAccess.get(pose)
  if (!access || !world?.vm?.exports?.p3Step)
    throw TypeError('Supply a 3D physics world and a decoded model pose.')
  if (owners.has(pose)) throw Error('This pose already has a physical driver.')
  const parts = configuration(access, options)
  const identity = {}
  const start = world.snapshot()
  const ids = Object.create(null),
    joints = []
  try {
    for (const [n, row] of parts) {
      row.id = world.capsule(row.body)
      own(world.vm, row.id, identity)
      ids[n] = row.id
    }
    for (const row of parts.values()) {
      if (!row.parent) continue
      const { id, anchor, hinge } = row
      const joint = hinge
        ? world.hinge(row.parent.id, id, { ...hinge, anchor })
        : world.ball(row.parent.id, id, { anchor })
      joints.push(joint)
    }
  } catch (error) {
    world.restore(start)
    throw error
  }
  owners.set(pose, identity)
  const { rig } = access
  const p = new Vec3(),
    q = new Quat(),
    s = new Vec3(),
    bp = new Vec3(),
    bq = new Quat(),
    bs = new Vec3(),
    matrix = new Mat4()
  let closed = false,
    amount = 0
  const touched = new Uint8Array(access.nodes.length)
  function driver(nodes) {
    const a = world.lanes
    for (const n of rig.nodes) {
      const row = nodes[n.index],
        part = parts.get(n.index)
      if (!part) {
        if (n.parent !== null && touched[n.parent]) {
          touched[n.index] = 1
          if (n.fixed) row.world.copy(n.local)
          else row.world.compose(row.translation, row.rotation, row.scale)
          row.world.premultiply(nodes[n.parent].world)
        }
        continue
      }
      touched[n.index] = 1
      const i = part.id
      bp.set(a.x[i], a.y[i], a.z[i])
      bq.set(a.qx[i], a.qy[i], a.qz[i], a.qw[i]).normalize()
      matrix.compose(bp, bq, one).multiply(part.bind)
      if (amount === 1) row.world.copy(matrix)
      else {
        row.world.decompose(p, q, s)
        matrix.decompose(bp, bq, bs)
        row.world.compose(p.lerp(bp, amount), q.slerp(bq, amount).normalize(), s.lerp(bs, amount))
      }
    }
  }
  const present = row => owned(world.vm, row.id, identity) && world.lanes.alive[row.id] === 1
  return {
    bodies: Object.freeze(ids),
    joints: Object.freeze(joints),
    sync(weight = 1) {
      if (closed) throw Error('This ragdoll was disposed.')
      if (!Number.isFinite(weight) || weight < 0 || weight > 1)
        throw RangeError('Use a physical weight between zero and one.')
      for (const row of parts.values())
        if (!present(row)) throw Error('A physical bone is missing or has been replaced.')
      amount = weight
      access.apply(weight ? driver : null)
    },
    dispose() {
      if (closed) return
      for (const row of parts.values()) if (present(row)) world.remove(row.id)
      if (owners.get(pose) === identity) {
        owners.delete(pose)
        access.apply(null)
      }
      closed = true
    },
  }
}
