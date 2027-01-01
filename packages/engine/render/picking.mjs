import { Vec2, Vec3, Mat4, Ray } from './math.mjs'
import { Layers } from './scene.mjs'
import { PickIndex, traverse } from './pick-index.mjs'

function identity(world) {
  const m = world.elements
  return (
    m[0] === 1 &&
    m[5] === 1 &&
    m[10] === 1 &&
    m[15] === 1 &&
    m[1] === 0 &&
    m[2] === 0 &&
    m[3] === 0 &&
    m[4] === 0 &&
    m[6] === 0 &&
    m[7] === 0 &&
    m[8] === 0 &&
    m[9] === 0 &&
    m[11] === 0 &&
    m[12] === 0 &&
    m[13] === 0 &&
    m[14] === 0
  )
}

// Work in mesh coordinates to preserve meaningful face normals even with
// nonuniform parent scales. Compute the distance in world units only on hits.
export class Raycaster {
  constructor(origin, direction, near = 0, far = Infinity) {
    this.ray = new Ray(origin, direction)
    this.layers = new Layers()
    this.near = near
    this.far = far
    this.inverse = new Mat4()
    this.world = new Mat4()
    this.local = new Ray()
    this.groupRay = new Ray()
    this.indexed = true
    this.index = null
    this.corner = [new Vec3(), new Vec3(), new Vec3()]
    this.spot = new Vec3()
    this.screen = new Vec3()
  }
  set(origin, direction) {
    this.ray.set(origin, direction)
    return this
  }
  setFromCamera(uv, camera) {
    camera.updateWorldMatrix(true, false)
    const { origin, direction } = this.ray
    if (camera.isPerspectiveCamera) {
      origin.setFromMatrixPosition(camera.matrixWorld)
      direction.set(uv.x, uv.y, 0).unproject(camera).sub(origin).normalize()
    } else if (camera.isOrthographicCamera) {
      origin.set(uv.x, uv.y, camera.projectionMatrix.elements[14]).unproject(camera)
      direction.set(0, 0, -1).transformDirection(camera.matrixWorld)
    } else throw TypeError('Expected a perspective or orthographic camera')
    return this
  }
  get indexBytes() {
    return this.index?.bytes ?? 0
  }
  clearIndex() {
    this.index = null
    return this
  }
  prepare(roots, recursive = true) {
    const index = (this.index ??= new PickIndex())
    let shared = null
    if (!recursive && Array.isArray(roots) && roots.length >= 4) {
      for (const root of roots) root.updateWorldMatrix(true, false)
      shared = index.list(roots, true)
    }
    function visit(node) {
      if (node.isMesh && node.geometry?.attributes.position) {
        node.geometry.ensureBounds()
        index.get(node.geometry, false, true)
        if (!shared && node.instanceMatrix) index.get(node, true, true)
      }
      if (recursive) for (const child of node.children) visit(child)
    }
    if (Array.isArray(roots)) for (const root of roots) visit(root)
    else visit(roots)
    return this
  }
  intersectObject(root, recursive = true, hits = []) {
    return this.intersectObjects([root], recursive, hits)
  }
  intersectObjects(roots, recursive = true, hits = []) {
    const combined = !recursive && this.indexed && this.index?.lists?.has(roots)
    if (combined) {
      let parent
      for (const root of roots) {
        root.updateWorldMatrix(root.parent !== parent, false)
        parent = root.parent
      }
    }
    const tree = combined && this.index.list(roots)
    if (tree) this.testList(roots, tree, hits)
    else
      for (const root of roots) {
        if (!combined) root.updateWorldMatrix(true, recursive)
        this.visit(root, recursive, hits)
      }
    hits.sort((a, b) => a.distance - b.distance)
    return hits
  }
  testList(roots, tree, hits) {
    const candidates = []
    traverse(tree, this.ray, id => candidates.push(id))
    candidates.sort((a, b) => a - b)
    let last, faces, plain
    for (const id of candidates) {
      const i = tree.owners[id],
        node = roots[i]
      if (!node.visible || !this.layers.test(node.layers)) continue
      if (last !== node) {
        last = node
        faces = this.index.get(node.geometry, false, false)
        plain = identity(node.matrixWorld)
      }
      const first = hits.length
      if (node.instanceMatrix) this.instance(node, id - tree.starts[i], hits, faces, plain)
      else this.test(node, node.matrixWorld, undefined, hits, faces, plain)
      if (faces && hits.length > first + 1) this.restoreOrder(hits, first)
    }
  }
  restoreOrder(hits, first) {
    const batch = hits
      .slice(first)
      .sort((a, b) => (a.instanceId ?? 0) - (b.instanceId ?? 0) || a.faceIndex - b.faceIndex)
    for (let i = 0; i < batch.length; i++) hits[first + i] = batch[i]
  }
  visit(node, recursive, hits) {
    if (!node.visible) return
    if (node.isMesh && this.layers.test(node.layers) && node.geometry?.attributes.position) {
      const geo = node.geometry
      geo.ensureBounds()
      const first = hits.length
      const pool = this.indexed ? (this.index ??= new PickIndex()) : null
      const faces = pool?.get(geo, false, false)
      const untransformed = identity(node.matrixWorld)
      if (node.instanceMatrix) {
        const tree = pool?.get(node, true, false)
        if (tree && node.matrixWorld.signedVolume()) {
          const local = untransformed
            ? this.ray
            : this.groupRay
                .copy(this.ray)
                .applyMatrix4(this.inverse.copy(node.matrixWorld).invert())
          traverse(tree, local, i => this.instance(node, i, hits, faces, untransformed))
        } else
          for (let i = 0; i < node.count; i++) this.instance(node, i, hits, faces, untransformed)
      } else this.test(node, node.matrixWorld, undefined, hits, faces, untransformed)
      // Restore input order before the public stable distance sort. A ray
      // through a shared edge or coincident instances may hit several faces.
      if (pool && hits.length > first + 1) this.restoreOrder(hits, first)
    }
    if (recursive) for (const child of node.children) this.visit(child, true, hits)
  }
  instance(node, i, hits, faces, untransformed) {
    node.getMatrixAt(i, this.world)
    if (!untransformed) this.world.premultiply(node.matrixWorld)
    this.test(node, this.world, i, hits, faces, false)
  }
  test(node, world, instanceId, hits, faces, untransformed) {
    if (!world.signedVolume()) return
    const ray = this.local.copy(this.ray)
    if (untransformed) ray.direction.normalize()
    else ray.applyMatrix4(this.inverse.copy(world).invert())
    const geo = node.geometry
    if (!ray.intersectBox(geo.boundingBox ?? geo.computeBoundingBox(), this.spot)) return
    const index = geo.index?.array,
      attrs = geo.attributes,
      position = attrs.position
    const { start, count } = geo.drawRange,
      end = Math.min(start + count, index?.length ?? position.count)
    const a = this.corner[0],
      b = this.corner[1],
      c = this.corner[2]
    const caster = this
    if (faces && start >= 0 && start % 3 === 0) {
      traverse(faces, ray, id => {
        const j = id * 3
        if (j >= start && j + 2 < end) triangle(j)
      })
    } else {
      for (let j = start; j + 2 < end; j += 3) triangle(j)
    }
    function triangle(j) {
      const u = index ? index[j] : j,
        v = index ? index[j + 1] : j + 1,
        w = index ? index[j + 2] : j + 2
      let mat = node.material,
        slot = 0
      if (Array.isArray(mat)) {
        const group = geo.groups.find(g => j >= g.start && j < g.start + g.count)
        if (!group) return
        slot = group.materialIndex
        mat = mat[slot]
      }
      if (!mat?.visible) return
      a.fromBufferAttribute(position, u)
      b.fromBufferAttribute(position, v)
      c.fromBufferAttribute(position, w)
      const hit =
        mat.side === 'back'
          ? ray.intersectTriangle(a, c, b, true, caster.spot)
          : ray.intersectTriangle(a, b, c, mat.side !== 'both', caster.spot)
      if (!hit) return
      const point = hit.clone().applyMatrix4(world),
        distance = point.distanceTo(caster.ray.origin)
      if (distance < caster.near || distance > caster.far) return
      const ab = b.clone().sub(a),
        ac = c.clone().sub(a),
        ap = hit.sub(a)
      const normal = new Vec3().crossVectors(ab, ac).normalize()
      const record = {
        distance,
        point,
        object: node,
        instanceId,
        faceIndex: Math.floor(j / 3),
        face: { a: u, b: v, c: w, normal, materialIndex: slot },
      }
      for (const key of ['uv', 'uv1']) {
        const uv = attrs[key]
        if (!uv) continue
        const x = ab.dot(ab),
          y = ab.dot(ac),
          z = ac.dot(ac)
        const g = ap.dot(ab),
          h = ap.dot(ac),
          area = x * z - y * y
        const t = (z * g - y * h) / area,
          s = (x * h - y * g) / area
        record[key] = new Vec2(
          uv.getX(u) * (1 - t - s) + uv.getX(v) * t + uv.getX(w) * s,
          uv.getY(u) * (1 - t - s) + uv.getY(v) * t + uv.getY(w) * s,
        )
      }
      hits.push(record)
    }
  }
}
