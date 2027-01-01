import { referenceField } from './object-reference.mjs'
import { soundFields } from './sounds.mjs'
import { appearancePanel } from './appearance.mjs'
import { icon } from './icons.mjs'
import { family } from './document.mjs'
import {
  events,
  actionSource,
  hasDepthMotion,
  hasDepthTransform,
} from '../../packages/engine/scene.mjs'
import { veyraCode } from '../lab/highlight.mjs'
import { assetInfo } from '../../packages/engine/assets/index.mjs'

export const labels = {
  group: 'Group',
  player: 'Player',
  floor: 'Platform',
  light: 'Light',
  portal: 'Goal',
  hazard: 'Spikes',
  pad: 'Spring',
  flag: 'Checkpoint',
  switch: 'Switch',
  door: 'Gate',
  tree: 'Tree',
  grass: 'Grass',
  wall: 'Wall',
  decor: 'Wind vane',
}
export const effectNames = {
  JUMPED: 'Jump',
  LANDED: 'Landing',
  COLLECTED: 'Light collected',
  RESPAWNED: 'Return to checkpoint',
  LAUNCHED: 'Spring launch',
  SAVED: 'Checkpoint reached',
  OPENED: 'Switch pressed',
  FINISHED: 'Goal reached',
  LOCKED: 'Lights missing',
}
export const hints = {
  group: 'Move, rotate or scale the group to change every child and its path.',
  player: 'Move with A and D. Hold Space for a longer jump. In 3D, W and S change depth.',
  floor: 'Y marks the top. Add motion to carry the player or a group of objects.',
  light: 'The player must collect every light to unlock the goal.',
  portal: 'Reach this arch after collecting all the lights.',
  hazard: 'Touching a spike returns the player to the last checkpoint.',
  pad: 'Step on the spring to launch upwards. Force sets the takeoff speed.',
  flag: 'After a fall, start here with all collected lights.',
  switch: 'Step on this switch to open all gates on its channel.',
  door: 'Blocks passage until a switch on the same channel is pressed.',
  tree: 'Scenery. The player can walk through its branches.',
  grass: 'Scenery. Place it next to a path or a ledge.',
  wall: 'Solid on every side. Y marks the bottom of the wall.',
  decor: 'A spinning marker for a windy ledge.',
}
const actions = {
  award: 'Add points',
  open: 'Open channel',
  launch: 'Launch upwards',
  speed: 'Set speed',
  gravity: 'Set gravity',
  enable: 'Show object',
  disable: 'Hide object',
  win: 'Win level',
}
const sourceKinds = {
  JUMPED: ['player'],
  LANDED: ['floor', 'wall', 'door'],
  COLLECTED: ['light'],
  RESPAWNED: ['player', 'flag'],
  LAUNCHED: ['pad'],
  SAVED: ['flag'],
  OPENED: ['switch'],
  FINISHED: ['portal'],
  LOCKED: ['portal'],
}
const $ = id => document.getElementById(id)
export function element(tag, text, cls) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (cls) node.className = cls
  return node
}
export function button(text, action, glyph, cls) {
  const b = element('button', text, cls)
  if (glyph) b.prepend(icon(glyph))
  b.type = 'button'
  b.onclick = action
  return b
}
export function panels(api) {
  const { doc, tr, commit } = api
  const mobile = () => matchMedia('(pointer:coarse),(max-width:860px)').matches
  function section(host, title) {
    const box = element('div', null, 'block')
    if (title) box.append(element('h3', tr(title)))
    host.append(box)
    return box
  }
  function field(key, label, value, onChange, options = {}) {
    const el = element('label')
    el.append(element('span', tr(label)))
    const input = element(options.choices ? 'select' : 'input')
    input.id = 'prop-' + key
    if (options.choices) {
      for (const [id, title] of options.choices) input.append(new Option(title, id))
    } else if (typeof value === 'number') {
      input.type = 'number'
      input.step = options.step ?? 0.25
      input.inputMode = 'decimal'
      input.min = options.min ?? -4096
      input.max = options.max ?? 4096
    } else {
      input.type = options.type ?? 'text'
      input.maxLength = 64
    }
    input.value = typeof value === 'number' ? String(+value.toFixed(5)) : value
    input.onchange = () => {
      const next = typeof value === 'number' ? input.valueAsNumber : input.value
      if (next === value) return
      try {
        if (typeof value === 'number' && !Number.isFinite(next)) throw Error('Enter a number.')
        if (onChange(next) === false) input.value = value
        else value = next
      } catch (err) {
        input.value = value
        api.message(api.errorText(err), true)
      }
    }
    input.disabled = api.playing
    el.append(input)
    return el
  }
  function inspect() {
    const host = $('properties')
    const scroll = host.scrollTop
    host.replaceChildren()
    const n = doc.selection,
      l = doc.level
    const art = n.asset && l.assets?.find(file => file.id === n.asset)
    const handle = (key, label, settings) =>
      field(
        key,
        label,
        n[key],
        v =>
          commit(obj => {
            obj[key] = v
          }),
        settings,
      )
    const global = (key, label, settings) =>
      field(
        key,
        label,
        l[key],
        v =>
          commit((_, level) => {
            level[key] = v
          }),
        settings,
      )
    const first = section(host)
    const kind = element('div', tr(labels[n.kind]), 'prop-name')
    kind.prepend(icon(art ? (art.kind === 'glb' ? 'model' : 'art') : n.kind))
    kind.style.setProperty('--node', n.color)
    const rename = handle('name', 'Name')
    const note =
      art && n.kind === 'decor'
        ? 'Scenery. The player can pass through it.'
        : mobile() && n.kind === 'player'
          ? 'Use the on-screen pad to move. Hold Jump to clear a longer gap.'
          : hints[n.kind]
    if (art && n.kind === 'decor')
      kind.lastChild.textContent = art.kind === 'glb' ? 'Model' : 'Sprite'
    first.append(kind, rename, referenceField(n.id, tr), element('p', tr(note), 'note'))
    if (n.kind !== 'group') {
      const install = button(
        art ? 'Change artwork' : 'Use PNG, GLB, glTF or FBX',
        () => api.artwork(true),
        'art',
        'bordered',
      )
      install.id = 'chooseArt'
      install.disabled = api.playing
      if (art) {
        const actions = element('div', null, 'actions')
        const detach = button('Restore original', api.detachArtwork, 'reset')
        detach.id = 'detachArt'
        detach.disabled = api.playing
        actions.append(install, detach)
        first.append(element('strong', art.name, 'attachedName'), actions)
        const clips = assetInfo(art).clips
        if (clips.length) {
          const edit = button(
            n.clip ? 'Edit animation' : 'Enable animation',
            api.editClip,
            null,
            'bordered',
          )
          edit.id = 'editClip'
          edit.disabled = api.playing
          first.append(edit)
        }
        const box = section(host, 'Artwork transform')
        const change = (key, label, fallback, limits) =>
          field(
            key,
            label,
            n[key] ?? fallback,
            value =>
              commit(o => {
                o[key] = value
              }),
            limits,
          )
        box.append(change('scale', 'Scale', 1, { min: 0.05, max: 12, step: 0.05 }))
        const angles = element('div', null, 'vector')
        const flat = l.mode === '2d' && art.kind === 'png'
        if (flat) angles.style.gridTemplateColumns = '1fr'
        for (const axis of flat ? ['Z'] : ['X', 'Y', 'Z'])
          angles.append(
            change('rotation' + axis, flat ? 'Angle °' : axis + ' °', 0, {
              min: -360,
              max: 360,
              step: 5,
            }),
          )
        box.append(
          angles,
          element(
            'p',
            'Rotation and scale affect only the artwork. Collision bounds stay fixed.',
            'note',
          ),
        )
      } else first.append(install)
    }
    const jump = button(
      'Background and camera',
      () => {
        const area = $('sceneLook')
        host.scrollTop += area.getBoundingClientRect().top - host.getBoundingClientRect().top
        $('prop-backdrop').focus({ preventScroll: true })
      },
      'brush',
    )
    jump.id = 'jumpAppearance'
    jump.disabled = api.playing
    first.append(jump)
    const box = section(host, 'Position in metres')
    function vector(fields) {
      const v = element('div', null, 'vector')
      if (l.mode === '2d') v.style.gridTemplateColumns = '1fr 1fr'
      for (const [key, title] of fields.slice(0, l.mode === '2d' ? 2 : 3))
        v.append(handle(key, title))
      return v
    }
    box.append(
      vector([
        ['x', 'X'],
        ['y', 'Y'],
        ['z', 'Z'],
      ]),
    )
    const exclude = family(doc.objects, n.id)
    const parents = doc.objects.filter(o => !exclude.has(o.id) && o.kind !== 'player')
    if (parents.length)
      box.append(
        field('parent', 'Parent', n.parent ?? '', v => api.reparent(v || null), {
          choices: [['', 'Scene'], ...parents.map(o => [o.id, o.name + ' · ' + o.id])],
        }),
      )
    if (n.kind !== 'player') {
      const transform = section(host, 'Node transform')
      const side = l.mode === '2d'
      for (const rotation of [true, false]) {
        const row = element('div', null, 'vector')
        const axes = side ? (rotation ? ['Z'] : ['X', 'Y']) : ['X', 'Y', 'Z']
        row.style.gridTemplateColumns = 'repeat(' + axes.length + ',minmax(0,1fr))'
        for (const axis of axes) {
          const key = (rotation ? 'rotation' : 'scale') + axis
          row.append(
            field(
              'node-' + key,
              axis + (rotation ? ' °' : ' ×'),
              n.transform?.[key] ?? (rotation ? 0 : 1),
              v =>
                commit(obj => {
                  obj.transform = { ...obj.transform, [key]: v }
                }),
              rotation ? { min: -360, max: 360, step: 1 } : { min: 0.05, max: 16, step: 0.05 },
            ),
          )
        }
        transform.append(row)
      }
      const note =
        side && hasDepthTransform(n)
          ? 'X and Y angles are saved. Switch to 3D to use them.'
          : 'Rotates and scales this object, its contacts and all children.'
      transform.append(element('p', tr(note), 'note'))
      if (n.transform) {
        const reset = button(
          'Reset transform',
          () =>
            commit(obj => {
              delete obj.transform
            }),
          'reset',
          'bordered',
        )
        reset.id = 'resetTransform'
        reset.disabled = api.playing
        transform.append(reset)
      }
    }
    if (n.kind !== 'player' && n.kind !== 'group') {
      const dims = section(host, 'Size in metres')
      dims.append(
        vector([
          ['width', 'Width'],
          ['height', 'Height'],
          ['depth', 'Depth'],
        ]),
      )
    }
    if (!art && n.kind !== 'group' && n.kind !== 'decor')
      box.append(handle('color', 'Colour', { type: 'color' }))
    if (n.kind === 'pad') box.append(handle('force', 'Force', { min: 1, max: 40 }))
    if (n.kind === 'door' || n.kind === 'switch')
      box.append(handle('channel', 'Channel', { step: 1, min: 0, max: 15 }))
    if (n.kind !== 'player') {
      const move = section(host, 'Motion')
      const keepZ = l.mode === '2d' && hasDepthMotion(n)
      if (keepZ) {
        move.append(
          element(
            'p',
            n.track
              ? 'Depth keys are saved. The game follows the X and Y coordinates.'
              : 'This object moves along Z. Its motion is paused in 2D.',
            'note',
          ),
        )
        const resume = button('Switch to 3D to edit', () => api.setView('3d'), null, 'bordered')
        resume.id = 'editDepth'
        resume.disabled = api.playing
        move.append(resume)
      } else {
        const path = button(
          n.track ? 'Edit keyframes' : 'Animate with keys',
          api.animate,
          'curve',
          'bordered',
        )
        path.disabled = api.playing
        path.id = 'animateKey'
        move.append(path)
        if (n.track) {
          move.append(
            element(
              'p',
              n.track.keys.length +
                ' keys · ' +
                (n.track.keys.at(-1).frame / 120).toFixed(2) +
                ' s',
              'note',
            ),
          )
        } else
          move.append(
            handle('axis', 'Axis', {
              choices: [
                ['none', 'Static'],
                ['x', 'X'],
                ['y', 'Y'],
                ...(l.mode === '3d' ? [['z', 'Z']] : []),
              ],
            }),
          )
        if (n.axis !== 'none') {
          move.append(
            handle('travel', 'Range · m', { min: 0, max: 48 }),
            handle('duration', 'Cycle · s', { min: 0.5, max: 180 }),
            handle('phase', 'Phase · 0 to 1', { min: 0, max: 1, step: 0.05 }),
          )
        }
      }
      const row = section(host)
      row.classList.add('actions')
      row.setAttribute('role', 'group')
      row.setAttribute('aria-label', 'Object actions')
      for (const [text, fn, glyph, cls] of [
        ['Duplicate', api.duplicate, 'clone'],
        ['Keep group', api.keepGroup, 'save'],
        ['Delete', api.remove, 'delete', 'danger'],
      ]) {
        const b = button(tr(text), fn, glyph, cls)
        b.disabled = api.playing
        b.id = 'act-' + glyph
        row.append(b)
      }
    }
    const play = section(host, 'Player physics')
    play.append(
      global('speed', 'Run · m/s', { min: 0.25, max: 36 }),
      global('jump', 'Jump · m/s', { min: 1, max: 40 }),
      global('gravity', 'Gravity · m/s²', { min: 1, max: 80 }),
      global('fall', 'Reset below'),
    )
    const scene = section(host, 'Scene')
    scene.append(
      global('theme', 'Light', {
        choices: [
          ['morning', 'Morning'],
          ['dusk', 'Sunset'],
          ['midnight', 'Night'],
        ],
      }),
      global('camera', 'View width', { min: 4, max: 160 }),
      field('mode', 'View', l.mode, v => api.setView(v), {
        choices: [
          ['3d', '3D'],
          ['2d', '2D'],
        ],
      }),
    )
    if (l.projection === 'xy') {
      const depth = element(
        'p',
        '2D preserves depth motion and tilt. Switch to 3D to use them again.',
        'note',
      )
      depth.id = 'preserved-depth'
      scene.append(depth)
    }
    soundFields(section(host, 'Event sounds'), l, Object.entries(effectNames), field, change =>
      commit((_, level) => change(level)),
    )
    appearancePanel(api, host, { section, field, element, button })
    const health = section(host, 'During play')
    const text = element('p', null, 'note')
    text.id = 'runtime'
    health.append(text)
    if (api.playing)
      first.append(element('p', 'Stop play to edit objects. Script changes can run live.', 'note'))
    host.scrollTop = scroll
  }
  function rules(edit = -1) {
    const host = $('rules')
    const existing = Number.isInteger(edit) ? doc.level.actions[edit] : null
    const counters = {
      lights: 'Lights',
      score: 'Score',
      jumps: 'Jumps',
      falls: 'Falls',
      tick: 'Tick',
    }
    const relation = {
      '>=': 'At least',
      '==': 'Exactly',
      '<=': 'At most',
      '!=': 'Not equal to',
      '>': 'More than',
      '<': 'Less than',
    }
    const defaultValues = { lights: 1, score: 100, jumps: 1, falls: 0, tick: 120 }
    const choices = obj => Object.entries(obj).map(([k, v]) => [k, tr(v)])
    host.replaceChildren()
    const list = section(host, 'Event rules')
    list.append(
      element(
        'p',
        'Actions run in order. Win checks use the counters after the event script.',
        'note',
      ),
    )
    const name = id => doc.level.nodes.find(v => v.id === id)?.name
    doc.level.actions.forEach((v, i) => {
      const box = element('div', null, 'action')
      box.dataset.rule = String(i)
      const filters = (v.conditions ?? []).map(
        c => tr(counters[c.field]) + ' ' + c.test + ' ' + c.value,
      )
      const title = tr(effectNames[v.when]) + (v.source ? ' · ' + name(v.source) : '')
      box.append(element('strong', title))
      if (filters.length)
        box.append(
          element('p', filters.join(v.match === 'any' ? ' or ' : ' and '), 'conditionsText'),
        )
      box.append(
        element(
          'p',
          tr(actions[v.do]) + (v.do === 'win' ? '' : ' ' + (v.target ? name(v.target) : v.value)),
        ),
      )
      const commands = element('div', null, 'ruleCommands')
      const action = (label, key, run) => {
        const btn = button(label, run, null, key === 'remove' ? 'danger' : 'bordered')
        btn.dataset.command = key
        btn.setAttribute('aria-label', label + ' · ' + (i + 1) + ' · ' + title)
        btn.disabled = api.playing
        commands.append(btn)
        return btn
      }
      action('Edit', 'edit', () => rules(i))
      if (doc.level.actions.length > 1) {
        for (const [label, k, dir] of [
          ['Earlier', 'up', -1],
          ['Later', 'down', 1],
        ]) {
          const to = i + dir
          const b = action(label, k, () =>
            commit((_, l) => {
              const [current] = l.actions.splice(i, 1)
              l.actions.splice(to, 0, current)
            }),
          )
          if (to < 0 || to >= doc.level.actions.length) b.disabled = true
        }
      }
      action('Remove', 'remove', () => commit((_, l) => l.actions.splice(i, 1)))
      box.append(commands)
      list.append(box)
    })
    const form = section(host, existing ? 'Edit rule' : 'New rule')
    form.id = 'ruleEditor'
    const rule = existing
      ? structuredClone(existing)
      : { when: 'COLLECTED', source: '', do: 'award', value: 50 }
    rule.conditions ??= []
    rule.match ??= 'all'
    const source = element('div'),
      target = element('div'),
      criteria = element('div', null, 'ruleChecks')
    const add = button(
      existing ? 'Apply changes' : 'Add rule',
      () =>
        commit((_, level) => {
          const next = structuredClone({ ...rule, source: rule.source || null })
          if (existing) level.actions.splice(edit, 1, next)
          else level.actions.push(next)
        }),
      existing ? null : 'plus',
      'bordered',
    )
    add.id = 'addRule'
    const chooseSource = (keep = false) => {
      if (!keep) rule.source = ''
      const kinds = new Set(sourceKinds[rule.when])
      if (rule.when === 'FINISHED')
        for (const win of doc.level.actions)
          if (win.do === 'win') for (const k of sourceKinds[win.when]) kinds.add(k)
      const rows = [
        ['', 'Any'],
        ...doc.level.nodes
          .filter(n => kinds.has(n.kind) || n.id === rule.source)
          .map(n => [n.id, n.name]),
      ]
      source.replaceChildren(
        field(
          'from',
          'Object',
          rule.source ?? '',
          v => {
            rule.source = v
          },
          { choices: rows },
        ),
      )
    }
    function showCriteria(focus) {
      criteria.replaceChildren()
      if (rule.conditions.length > 1)
        criteria.append(
          field(
            'match',
            'Require',
            rule.match,
            v => {
              rule.match = v
            },
            {
              choices: [
                ['all', 'All conditions'],
                ['any', 'Any condition'],
              ],
            },
          ),
        )
      rule.conditions.forEach((check, i) => {
        const box = element('div', null, 'ruleCheck')
        const key = 'check-' + i + '-'
        const bar = element('div', null, 'ruleTools')
        const remove = button(
          'Remove',
          () => {
            rule.conditions.splice(i, 1)
            showCriteria('addCondition')
          },
          null,
          'danger',
        )
        remove.setAttribute('aria-label', 'Remove condition ' + (i + 1))
        remove.disabled = api.playing
        bar.append(element('b', 'Condition ' + (i + 1)), remove)
        box.append(
          bar,
          field(
            key + 'field',
            'Counter',
            check.field,
            v => {
              if (defaultValues[check.field] === check.value) check.value = defaultValues[v]
              check.field = v
              if (v !== 'score' && check.value < 0) check.value = 0
              showCriteria('prop-' + key + 'field')
            },
            { choices: choices(counters) },
          ),
          field(
            key + 'test',
            'Compare',
            check.test,
            v => {
              check.test = v
            },
            { choices: choices(relation) },
          ),
          field(
            key + 'value',
            'Amount',
            check.value,
            v => {
              const min = check.field === 'score' ? -100000000 : 0
              if (!Number.isInteger(v) || v < min || v > 100000000)
                throw Error('Use a whole number from ' + min + ' to 100000000.')
              check.value = v
            },
            { min: check.field === 'score' ? -100000000 : 0, max: 100000000, step: 1 },
          ),
        )
        criteria.append(box)
      })
      if (rule.conditions.length < 4) {
        const option = button(
          'Add condition',
          () => {
            const counter = Object.keys(counters).find(
              k => !rule.conditions.some(c => c.field === k),
            )
            rule.conditions.push({
              field: counter,
              test: counter === 'falls' ? '==' : '>=',
              value: defaultValues[counter],
            })
            showCriteria('prop-check-' + (rule.conditions.length - 1) + '-field')
          },
          'plus',
          'bordered',
        )
        option.id = 'addCondition'
        option.disabled = api.playing
        criteria.append(option)
      }
      if (focus) $(focus)?.focus()
    }
    function chooseTarget(keep = false) {
      const object = rule.do === 'enable' || rule.do === 'disable'
      const rows = object
        ? doc.level.nodes
            .filter(n => ['door', 'hazard', 'wall', 'floor', 'pad'].includes(n.kind))
            .map(n => [n.id, n.name])
        : []
      if (!keep) {
        rule.target = object ? rows[0]?.[0] : null
        rule.value = rule.do === 'award' ? 50 : rule.do === 'open' || rule.do === 'win' ? 0 : 12
      }
      const bad = rule.do === 'win' && rule.when === 'FINISHED'
      add.disabled = api.playing || bad || (object && !rows.length)
      if (bad || rule.do === 'win') {
        target.replaceChildren(
          element(
            'p',
            bad
              ? 'Choose an event before the finish.'
              : 'Finish once at the end of this tick. A goal reached in the same tick takes priority.',
            'note',
          ),
        )
      } else if (object)
        target.replaceChildren(
          rows.length
            ? field(
                'target',
                'Target',
                rule.target ?? '',
                v => {
                  rule.target = v
                },
                { choices: rows },
              )
            : element('p', 'Add a solid object, spike or spring first.', 'note'),
        )
      else
        target.replaceChildren(
          field(
            'amount',
            rule.do === 'open' ? 'Channel' : 'Value',
            rule.value,
            v => {
              rule.value = v
            },
            {
              min: rule.do === 'award' ? -10000 : 0,
              max: rule.do === 'award' ? 10000 : rule.do === 'open' ? 15 : 60,
              step: rule.do === 'award' || rule.do === 'open' ? 1 : 0.25,
            },
          ),
        )
    }
    form.append(
      field(
        'when',
        'When',
        rule.when,
        v => {
          rule.when = v
          chooseSource()
          chooseTarget(true)
        },
        { choices: events.slice(1).map(k => [k, tr(effectNames[k])]) },
      ),
      source,
      criteria,
      field(
        'do',
        'Then',
        rule.do,
        v => {
          rule.do = v
          chooseTarget()
        },
        { choices: choices(actions) },
      ),
      target,
    )
    const toolbar = element('div', null, 'ruleCommands')
    toolbar.append(add)
    if (existing) toolbar.append(button('Cancel', () => rules(), null, 'bordered'))
    form.append(toolbar)
    chooseSource(true)
    chooseTarget(true)
    showCriteria()
    const code = section(host, 'Generated Veyra')
    const pre = element('pre')
    pre.tabIndex = 0
    pre.innerHTML = veyraCode(actionSource(doc.level))
    code.append(pre)
    if (existing) {
      form.scrollIntoView({ block: 'start' })
      $('prop-when').focus({ preventScroll: true })
    }
  }
  function tree() {
    const list = $('objects')
    const top = list.scrollTop
    list.replaceChildren()
    const filter = $('filter').value.toLowerCase().trim()
    const children = new Map()
    for (const obj of doc.level.nodes) {
      if (!children.has(obj.parent)) children.set(obj.parent, [])
      children.get(obj.parent).push(obj)
    }
    let count = 0
    const draw = (id, depth) => {
      for (const n of children.get(id) ?? []) {
        if (
          !filter ||
          [n.kind, n.name, n.id, tr(labels[n.kind])].join(' ').toLowerCase().includes(filter)
        ) {
          count++
          const b = button('', () => api.select(n.id, true))
          const file = doc.level.assets?.find(asset => asset.id === n.asset)
          b.append(
            icon(file ? (file.kind === 'glb' ? 'model' : 'art') : n.kind),
            element('span', n.name),
          )
          b.dataset.node = n.id
          b.dataset.kind = n.kind
          b.setAttribute('aria-pressed', String(n.id === doc.id))
          b.title = n.name + ' · ' + n.id
          b.classList.toggle('active', n.id === doc.id)
          b.style.setProperty('--depth', filter ? 0 : depth)
          if (n.kind !== 'group') b.style.setProperty('--node', n.color)
          b.ondblclick = () => api.focus(n.id)
          list.append(b)
        }
        draw(n.id, depth + 1)
      }
    }
    draw(null, 0)
    if (!count) list.append(element('p', 'No matches', 'muted'))
    list.scrollTop = top
    const total = doc.level.nodes.length
    // Four digits twice do not fit beside the two buttons.
    $('count').textContent = count === total && total > 999 ? total : count + ' / ' + total
  }
  return { tree, rules, inspect }
}
