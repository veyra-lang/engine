import { limit, node, ordered, readScene, schema, types } from '../scene.mjs'
import { assetLimits, readAssets } from '../assets/index.mjs'

export const projectFormat = 'veyra.scene-project.1'
export const prefabFormat = 'veyra.prefab.1'
export const prefabLimits = Object.freeze({
  templates: 48,
  parts: 2048,
  links: 4096,
  copies: 64,
  channels: 16,
  metadataBytes: 1024 * 1024,
  fileBytes: assetLimits.sceneBytes,
  projectBytes: 8 * 1024 * 1024,
})
export class PrefabError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'PrefabError'
    this.code = code
  }
}
export function fail(code, message) {
  throw new PrefabError(code, message)
}
export function invalid() {
  fail('format', 'Invalid component data. Open a component or linked Studio project.')
}
function overBudget() {
  fail('budget', 'Keep the library within 48 components, 2,048 parts and 1 MiB of linking data.')
}
function object(item, allowed) {
  if (
    !item ||
    typeof item !== 'object' ||
    Array.isArray(item) ||
    Object.keys(item).some(k => !allowed.includes(k))
  )
    invalid()
}
function entries(list, max) {
  if (!Array.isArray(list) || list.length > max) invalid()
  return list
}
export function identifier(id) {
  if (typeof id !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(id)) invalid()
  return id
}
export function label(name) {
  if (typeof name !== 'string' || !name.trim() || name.length > 64 || /[\0-\x1f\x7f]/.test(name))
    fail('name', 'Use a name with 1 to 64 printable characters.')
  return name.trim()
}
export function fresh(set, prefix) {
  for (let n = 1; n < 10000; n++) {
    const id = prefix + n
    if (set.has(id)) continue
    set.add(id)
    return id
  }
  overBudget()
}
function byteCount(input, max) {
  if (input.length > max || new TextEncoder().encode(input).length > max)
    fail('size', 'This file is too large for the component library.')
}
function parse(input, max) {
  if (typeof input !== 'string') return input
  byteCount(input, max)
  try {
    return JSON.parse(input)
  } catch {
    invalid()
  }
}
export function channel(n) {
  if (!Number.isInteger(n) || n < 0 || n >= prefabLimits.channels)
    fail('channel', 'Use a channel from 0 to 15.')
  return n
}
export const wired = node => node.kind === 'door' || node.kind === 'switch'
export function channelsIn({ nodes, actions }) {
  const used = new Set()
  for (const n of nodes) if (wired(n)) used.add(n.channel)
  for (const a of actions) if (a.do === 'open') used.add(a.value)
  return [...used].sort((a, b) => a - b)
}
export function links(rows, keys, read = identifier, distinct = true) {
  if (!Array.isArray(rows) || rows.length !== keys.length) invalid()
  const map = new Map(),
    claimed = new Set()
  for (const pair of rows) {
    if (!Array.isArray(pair) || pair.length !== 2 || map.has(pair[0])) invalid()
    const value = read(pair[1])
    if (distinct && value !== null && claimed.has(value)) invalid()
    claimed.add(value)
    map.set(pair[0], value)
  }
  return keys.map(k => {
    if (!map.has(k)) invalid()
    return [k, map.get(k)]
  })
}

const nodeKeys = [
  'id',
  'kind',
  'name',
  'parent',
  'x',
  'y',
  'z',
  'width',
  'height',
  'depth',
  'color',
  'axis',
  'travel',
  'duration',
  'phase',
  'force',
  'channel',
  'track',
  'transform',
  'asset',
  'scale',
  'rotationX',
  'rotationY',
  'rotationZ',
  'clip',
]
// Components contain geometry and event rules only. Materialise external
// targets as dummy nodes solely to reuse the scene validator. Their local
// names never resolve against an existing scene during import.
function readTemplate(raw, assets) {
  object(raw, ['id', 'name', 'version', 'nodes', 'ports', 'actions'])
  const id = identifier(raw.id),
    name = label(raw.name),
    version = raw.version
  if (!Number.isInteger(version) || version < 1 || version > 2147483647) invalid()
  const full = entries(raw.nodes, limit - 1)
  if (!full.length || full[0].parent != null) invalid()
  const ids = new Set()
  for (const item of full) {
    object(item, nodeKeys)
    if (item.kind === 'player' || ids.has(item.id) || (ids.size && !ids.has(item.parent))) invalid()
    ids.add(identifier(item.id))
    if (item.track != null) {
      object(item.track, ['keys', 'mode'])
      for (const key of entries(item.track.keys, 64)) object(key, ['frame', 'x', 'y', 'z', 'ease'])
    }
  }
  if (['x', 'y', 'z'].some(k => full[0][k] !== 0)) invalid()
  const portIds = new Set()
  const ports = entries(raw.ports, 128).map(p => {
    object(p, ['key', 'name', 'kind'])
    const key = identifier(p.key)
    if (ids.has(key) || portIds.has(key) || !types.includes(p.kind)) invalid()
    portIds.add(key)
    return { key, kind: p.kind, name: label(p.name) }
  })
  const used = new Set()
  for (const a of entries(raw.actions, 128)) {
    object(a, ['source', 'when', 'do', 'value', 'target'])
    if (!ids.has(a.source)) invalid()
    if (a.target != null && !ids.has(a.target)) {
      if (!portIds.has(a.target)) invalid()
      used.add(a.target)
    }
  }
  if (portIds.size !== used.size) invalid()
  const standIns = ports.map(p => node(p.kind, { id: p.key }))
  if (!standIns.some(v => v.kind === 'player'))
    standIns.push(node('player', { id: fresh(new Set([...ids, ...portIds]), 'actor') }))
  const scene = readScene({
    format: schema,
    nodes: [...full, ...standIns],
    actions: raw.actions,
    assets,
  })
  return {
    id,
    name,
    version,
    nodes: scene.nodes.slice(0, full.length),
    actions: scene.actions,
    ports,
  }
}

// Nested definitions are expanded into a single template. A scene object
// still has exactly one owner. Each member adds a stable prefix; generated
// scene ids and display names never participate in resolving a dependency.
function nestedKey(member, local) {
  const key = member + '_' + local
  if (key.length > 48) fail('nest-depth', 'Use shorter component keys or fewer levels of nesting.')
  return identifier(key)
}
export function materialize(templates, source, assets) {
  const { id, name, version } = source
  const members = [],
    nodes = [],
    ports = [],
    actions = []
  const seen = new Map()
  for (const raw of entries(source.members, 64)) {
    object(raw, ['key', 'template', 'parent', 'part', 'at', 'channels'])
    if (
      typeof raw.key !== 'string' ||
      !/^[a-zA-Z][a-zA-Z0-9]{0,11}$/.test(raw.key) ||
      seen.has(raw.key)
    )
      fail(
        'member',
        'Use distinct member keys of at most 12 letters and digits, starting with a letter.',
      )
    const template = templates.get(raw.template)
    if (!template || template.id === id)
      fail('dependency', 'Each member needs a different, existing component definition.')
    if (nodes.length + template.nodes.length > prefabLimits.parts) overBudget()
    if (
      actions.length + template.actions.length > 128 ||
      ports.length + template.ports.length > 128
    )
      fail('budget', 'Keep a nested component within 128 events and 128 targets.')
    const member = { key: raw.key, template: template.id }
    const key = value => nestedKey(raw.key, value)
    let attachment = {}
    if (!members.length) {
      if (raw.parent !== undefined || raw.part !== undefined || raw.at !== undefined) invalid()
    } else {
      const parent = seen.get(raw.parent)
      if (!parent) fail('parent', 'Attach a nested member to an earlier member of this component.')
      const anchor = raw.part === undefined ? parent.nodes[0].id : identifier(raw.part)
      if (!parent.nodes.some(n => n.id === anchor))
        fail(
          'member-part',
          'Another component is attached to a missing part. Keep the attachment point.',
        )
      const at = raw.at === undefined ? {} : raw.at
      object(at, ['x', 'y', 'z'])
      const point = {}
      for (const k of ['x', 'y', 'z']) {
        const x = at[k] === undefined ? 0 : at[k]
        if (!Number.isFinite(x) || Math.abs(x) > 4096)
          fail('position', 'Choose local coordinates between −4,096 and 4,096.')
        point[k] = x
      }
      Object.assign(member, { parent: raw.parent, part: anchor, at: point })
      attachment = { parent: nestedKey(raw.parent, anchor), ...point }
    }
    if (raw.channels !== undefined)
      member.channels = links(raw.channels, channelsIn(template), channel)
    const map = new Map(member.channels ?? [])
    const wire = k => map.get(k) ?? k
    for (const n of template.nodes) {
      nodes.push({
        ...n,
        id: key(n.id),
        ...(n.parent ? { parent: key(n.parent) } : attachment),
        ...(wired(n) ? { channel: wire(n.channel) } : {}),
      })
    }
    for (const p of template.ports)
      ports.push({ ...p, key: key(p.key), name: (raw.key + ' · ' + p.name).slice(0, 64) })
    for (const a of template.actions)
      actions.push({
        ...a,
        source: key(a.source),
        target: a.target == null ? null : key(a.target),
        ...(a.do === 'open' ? { value: wire(a.value) } : {}),
      })
    members.push(member)
    seen.set(raw.key, template)
  }
  if (members.length < 2) fail('member', 'A nested component needs at least two members.')
  const result = readTemplate({ id, name, version, nodes, actions, ports }, assets)
  return { ...result, members }
}

export function dependencyOrder(templates) {
  const state = new Map(),
    order = []
  function visit(t) {
    if (!t) fail('dependency', 'A component used by this library is missing.')
    if (state.get(t.id) === 1) fail('dependency', 'Nested components must not form a cycle.')
    if (state.has(t.id)) return
    state.set(t.id, 1)
    if (t.members !== undefined) {
      for (const row of entries(t.members, 64)) visit(templates.get(row?.template))
      order.push(t)
    }
    state.set(t.id, 2)
  }
  for (const t of templates.values()) visit(t)
  return order
}

export function readPrefab(input) {
  const data = parse(input, prefabLimits.fileBytes)
  object(data, ['format', 'template', 'assets'])
  if (data.format !== prefabFormat) invalid()
  const assets = readAssets(data.assets)
  const template = readTemplate(data.template, assets)
  const used = new Set(template.nodes.map(n => n.asset).filter(Boolean))
  if (assets.some(file => !used.has(file.id))) invalid()
  return { format: prefabFormat, template, ...(assets.length ? { assets } : {}) }
}

export function descendants(nodes, root) {
  const ids = new Set([root])
  for (const n of nodes) if (ids.has(n.parent)) ids.add(n.id)
  return ids
}
export const instanceFor = (project, id) => {
  if (id == null) return null
  const index = new Map(project.level.nodes.map(n => [n.id, n]))
  const owners = new Map(project.instances.map(v => [v.root, v]))
  for (let part = index.get(id); part; part = index.get(part.parent)) {
    const instance = owners.get(part.id)
    if (instance) return instance
  }
  return null
}
export function templateFor(project, id) {
  const found = project.templates.find(t => t.id === id)
  if (!found) fail('template', 'Choose a component in this project.')
  return found
}
export function requireInstance(project, id) {
  const owner = instanceFor(project, id)
  if (!owner) fail('instance', 'Select a linked copy or one of its parts.')
  return owner
}
export function targetFor(byId, port, value, blocked) {
  const n = byId.get(value)
  if (!n || n.kind !== port.kind || blocked.has(n.id))
    fail('target', 'Connect ' + port.name + ' to an external ' + port.kind + ' in this scene.')
  return n.id
}

// Local changes live in ordinary scene fields. The sidecar only identifies
// which slots, channels and external connections belong to which copy.
export function readProject(input) {
  const data = parse(input, prefabLimits.projectBytes)
  if (data?.format === schema) {
    if (typeof input === 'string') byteCount(input, assetLimits.sceneBytes)
    return { format: projectFormat, level: readScene(data), templates: [], instances: [] }
  }
  object(data, ['format', 'level', 'templates', 'instances'])
  if (data.format !== projectFormat) invalid()
  const level = readScene(data.level)
  const ids = new Set(),
    sorted = ordered(level),
    byId = new Map(sorted.map(n => [n.id, n]))
  let total = 0,
    mapped = 0
  const templates = entries(data.templates, prefabLimits.templates).map(raw => {
    total += raw?.nodes?.length ?? 0
    if (total > prefabLimits.parts) overBudget()
    const { members, ...base } = raw ?? {}
    const template = readTemplate(base, level.assets)
    if (members !== undefined) template.members = members
    if (ids.has(template.id)) invalid()
    ids.add(template.id)
    return template
  })
  const lookup = new Map(templates.map(t => [t.id, t]))
  for (const t of dependencyOrder(lookup)) {
    const assembled = materialize(lookup, t, level.assets)
    for (const key of ['nodes', 'actions', 'ports'])
      if (JSON.stringify(assembled[key]) !== JSON.stringify(t[key]))
        fail('dependency', 'A nested component is out of date. Rebuild it from the same library.')
    t.members = assembled.members
  }
  const owned = new Set()
  const instances = entries(data.instances, limit - 1).map(entry => {
    object(entry, ['root', 'template', 'parts', 'channels', 'targets'])
    const template = lookup.get(entry.template)
    if (!template || !byId.has(entry.root)) invalid()
    const root = entry.root
    const subtree = descendants(sorted, root)
    if (!byId.has(root) || subtree.has(level.nodes.find(n => n.kind === 'player').id)) invalid()
    for (const id of subtree) {
      if (owned.has(id))
        fail('nested', 'Keep linked copies separate. Detach the inner copy before nesting it.')
      owned.add(id)
    }
    mapped += template.nodes.length
    if (mapped > prefabLimits.links) overBudget()
    const parts = links(
      entry.parts,
      template.nodes.map(n => n.id),
      v => (v === null ? null : identifier(v)),
    )
    if (parts[0][1] !== root) invalid()
    for (const [i, [, id]] of parts.entries())
      if (id !== null && (!subtree.has(id) || byId.get(id)?.kind !== template.nodes[i].kind))
        fail(
          'part',
          'A linked part must stay under its root and keep its type. Detach the copy to move it out.',
        )
    const channels = links(entry.channels, channelsIn(template), channel)
    const targets = links(
      entry.targets,
      template.ports.map(p => p.key),
      identifier,
    )
    for (const [i, [, target]] of targets.entries())
      targetFor(byId, template.ports[i], target, subtree)
    return { root, template: template.id, parts, channels, targets }
  })
  const project = { format: projectFormat, level, templates, instances }
  const text = JSON.stringify({ templates, instances })
  if (
    text.length > prefabLimits.metadataBytes ||
    new TextEncoder().encode(text).length > prefabLimits.metadataBytes
  )
    overBudget()
  return project
}

export function bakeLevel(input) {
  return readProject(input).level
}
