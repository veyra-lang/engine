import { readProject } from '../prefabs/format.mjs'

// The authority assigns a connection, never an author supplied by a message.
// The application is responsible for authenticating access to its transport.
const text = new Set(['name', 'color'])
const dimensions = new Set(['width', 'height', 'depth'])
const positions = new Set(['x', 'y', 'z'])
const integer = (n, max, min = 1) => {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw RangeError('Invalid scene edit limit or revision.')
  return n
}
const byId = project => new Map(project.level.nodes.map(n => [n.id, n]))
const keyOf = ({ id, field }) => id + '/' + field
const edit = ({ id, field, value }) => ({ id, field, value })
function validate(nodes, edits) {
  if (!Array.isArray(edits)) throw TypeError('Expected a batch of scene edits.')
  integer(edits.length, 32)
  const seen = new Set(),
    batch = []
  for (const item of edits) {
    const { id, field, value } = item ?? {}
    const node = nodes.get(id)
    if (
      !node ||
      !(
        text.has(field) ||
        positions.has(field) ||
        (dimensions.has(field) && node.kind !== 'player')
      )
    )
      throw TypeError('Unknown or read-only scene property.')
    const key = keyOf({ id, field })
    if (seen.has(key)) throw TypeError('Write each property once per batch.')
    seen.add(key)
    if (text.has(field) ? typeof value !== 'string' || value.length > 64 : !Number.isFinite(value))
      throw TypeError('Expected a short label, a colour or a finite coordinate.')
    batch.push({ id, field, key, value, before: node[field] })
  }
  return batch
}
// Copy-on-write. All project invariants (including linked prefab overrides)
// must hold *before* either the room or its history can change.
function updated(project, batch) {
  const level = project.level
  const copies = new Map()
  for (const { id, field, value } of batch) {
    if (!copies.has(id)) copies.set(id, {})
    copies.get(id)[field] = value
  }
  const nodes = level.nodes.map(n => (copies.has(n.id) ? { ...n, ...copies.get(n.id) } : n))
  return readProject({ ...project, level: { ...level, nodes } })
}
export function applyScenePatch(snapshot, patch) {
  const revision = integer(patch.revision, Number.MAX_SAFE_INTEGER)
  if (snapshot.revision !== revision - 1)
    throw Error('Out-of-order scene patch. Request a new snapshot.')
  const batch = validate(byId(snapshot.project), patch.edits)
  return { revision, project: updated(snapshot.project, batch) }
}

export function createSceneRoom(input, { history = 32, capacity = 8 } = {}) {
  integer(capacity, 64)
  integer(history, 256)
  let project = readProject(input),
    nodes = byId(project)
  let revision = 0,
    lastId = 0
  // lastWrite advances even on undo (detects ABA). Owner is restored on
  // undo, so earlier local actions can become safe to undo once more.
  const lastWrite = new Map(),
    owner = new Map(),
    members = new Set()
  const token = key => owner.get(key) ?? 0
  const snapshot = () => ({ revision, project: structuredClone(project) })
  function publish(author, type, batch, restore) {
    const next = updated(project, batch)
    integer(revision + 1, Number.MAX_SAFE_INTEGER)
    revision++
    project = next
    nodes = byId(next)
    for (const row of batch) {
      lastWrite.set(row.key, revision)
      owner.set(row.key, restore ? row.previous : row.ticket)
    }
    return { ok: true, revision, patch: { author, type, revision, edits: batch.map(edit) } }
  }
  function join() {
    if (members.size >= capacity) throw RangeError('Scene room full.')
    const id = integer(++lastId, Number.MAX_SAFE_INTEGER)
    const past = [],
      future = []
    members.add(id)
    function active() {
      if (!members.has(id)) throw Error('This editor left the room.')
    }
    function blocked(batch, redo) {
      return batch.filter(r => token(r.key) !== (redo ? r.previous : r.ticket))
    }
    const status = (stack, redo) =>
      !stack.length ? 'empty' : blocked(stack.at(-1), redo).length ? 'blocked' : 'ready'
    function state() {
      active()
      return { undo: status(past, false), redo: status(future, true) }
    }
    function conflict(rows) {
      return {
        ok: false,
        revision,
        conflicts: rows.map(r => ({ ...edit(r), current: nodes.get(r.id)[r.field] })),
      }
    }
    function commit({ base, edits }) {
      active()
      integer(base, revision, 0)
      const batch = validate(nodes, edits).filter(row => row.before !== row.value)
      if (!batch.length) return { ok: true, revision, patch: null }
      const collisions = batch.filter(r => (lastWrite.get(r.key) ?? 0) > base)
      if (collisions.length) return conflict(collisions)
      for (const row of batch) {
        row.previous = token(row.key)
        row.ticket = revision + 1
      }
      const result = publish(id, 'edit', batch, false)
      past.push(batch)
      if (past.length > history) past.shift()
      future.length = 0
      return result
    }
    function move(redo) {
      active()
      const [from, to] = redo ? [future, past] : [past, future]
      const entry = from.at(-1)
      if (!entry) return { ok: true, revision, patch: null }
      const batch = redo ? entry : entry.map(row => ({ ...row, value: row.before }))
      const collisions = blocked(batch, redo)
      if (collisions.length) return conflict(collisions)
      const result = publish(id, redo ? 'redo' : 'undo', batch, !redo)
      from.pop()
      to.push(entry)
      return result
    }
    return Object.freeze({
      id,
      commit,
      state,
      undo: () => move(false),
      redo: () => move(true),
      leave() {
        past.length = future.length = 0
        members.delete(id)
      },
    })
  }
  return Object.freeze({
    get revision() {
      return revision
    },
    get size() {
      return members.size
    },
    snapshot,
    join,
  })
}
