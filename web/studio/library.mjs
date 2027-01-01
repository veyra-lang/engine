// A revision belongs to a single project, never to the last tab opened.
// A stale writer gets another ID in the same transaction. The first tab's
// work remains available even when both were opened with the same link.
const stores = ['shelf', 'projects', 'pending']
const ident = /^[0-9a-f]{32}$/
function key() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
function attach() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('veyra-studio', 1)
    req.onupgradeneeded = () => {
      for (const name of stores) req.result.createObjectStore(name)
    }
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(Error('Close other editor windows and reload.'))
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}
function access(db, mode, body) {
  return new Promise((resolve, reject) => {
    if (!db) throw Error('Local project storage is unavailable.')
    const tx = db.transaction(stores, mode)
    let result, failure
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(failure || tx.error || Error('The project could not be saved.'))
    const objects = Object.fromEntries(stores.map(s => [s, tx.objectStore(s)]))
    const stop = error => {
      failure = error
      tx.abort()
    }
    try {
      body(
        objects,
        v => {
          result = v
        },
        stop,
      )
    } catch (error) {
      stop(error)
    }
  })
}
async function load(db, id) {
  if (!ident.test(id)) throw Error('The saved project address is invalid.')
  const record = await access(db, 'readonly', ({ shelf, projects, pending }, done) => {
    const value = {}
    for (const [name, store] of Object.entries({ info: shelf, data: projects, draft: pending })) {
      const req = store.get(id)
      req.onsuccess = () => {
        value[name] = req.result
      }
    }
    done(value)
  })
  if (!record.info || record.data === undefined)
    throw Error('This project is not saved in this browser.')
  return record
}

export async function library(kind, onSave = () => {}) {
  if (!['stage', 'game'].includes(kind)) throw TypeError('Unknown editor.')
  const db = await attach().catch(() => null)
  const create = info => ({
    id: info?.id ?? null,
    revision: info?.revision ?? 0,
    previous: null,
    hasChange: false,
    busy: false,
    update: null,
    waiting: new Set(),
  })
  let current = create(),
    generation = 0
  const send = (slot, state, other = {}) => {
    if (current === slot) onSave({ state, id: slot.id, ...other })
  }
  async function commit(slot) {
    slot.busy = true
    send(slot, 'saving')
    let branched = false
    let failure
    while (slot.update) {
      const { project, draft } = slot.update
      slot.update = null
      try {
        const result = await access(db, 'readwrite', ({ shelf, projects, pending }, done, stop) => {
          const read = shelf.get(slot.id ?? '')
          read.onsuccess = () => {
            try {
              const copy = slot.id !== null && read.result?.revision !== slot.revision
              const id = copy || !slot.id ? key() : slot.id
              const model = project.format === 'veyra.scene-project.1' ? project.level : project
              const name = model.name
              const info = {
                id,
                kind,
                name,
                time: Date.now(),
                revision: copy ? 1 : slot.revision + 1,
                count: model.nodes?.length ?? model.objects?.length ?? 0,
                draft: typeof draft === 'string',
                ...(slot.id === id && read.result?.versions
                  ? {
                      versions: read.result.versions,
                      versionStamp: read.result.versionStamp,
                    }
                  : {}),
              }
              if (slot.id !== id || project !== slot.previous) projects.put(project, id)
              if (info.draft) pending.put(draft, id)
              else pending.delete(id)
              if (slot.id === id) shelf.put(info, id)
              else shelf.add(info, id)
              done({ copy, id, revision: info.revision })
            } catch (error) {
              stop(error)
            }
          }
        })
        slot.id = result.id
        slot.revision = result.revision
        slot.previous = project
        branched ||= result.copy
        failure = null
      } catch (error) {
        failure = error
      }
    }
    slot.busy = false
    slot.hasChange = !!failure
    if (failure) send(slot, 'failed', { error: failure })
    else send(slot, 'saved', { branched })
    for (const resolve of slot.waiting) resolve(!failure)
    slot.waiting.clear()
  }
  function flush(signal) {
    const slot = current
    if (!slot.busy) return Promise.resolve(!slot.hasChange)
    if (signal?.aborted) return Promise.resolve(false)
    return new Promise(resolve => {
      const finish = ok => {
        signal?.removeEventListener('abort', cancel)
        resolve(ok)
      }
      const cancel = () => {
        slot.waiting.delete(finish)
        finish(false)
      }
      signal?.addEventListener('abort', cancel, { once: true })
      slot.waiting.add(finish)
    })
  }
  async function list() {
    if (!db) return []
    return access(db, 'readonly', ({ shelf }, done) => {
      const req = shelf.getAll()
      req.onsuccess = () =>
        done(
          req.result
            .filter(r => ident.test(r?.id) && r.kind === kind)
            .sort((a, b) => b.time - a.time),
        )
    })
  }
  // Versions are explicit, immutable checkpoints. Keep their keys distinct
  // from the string keys of current projects without upgrading the database.
  async function changeVersion(operation, value) {
    const slot = current
    if (!slot.id || !(await flush()) || current !== slot || slot.busy)
      throw Error('Save the current project first.')
    const id = slot.id
    return access(db, 'readwrite', ({ shelf, projects, pending }, done, stop) => {
      const read = shelf.get(id)
      read.onsuccess = () => {
        const info = read.result
        if (current !== slot || slot.busy || info?.kind !== kind || info.revision !== slot.revision)
          return stop(Error('This project changed. Reopen it before managing versions.'))
        const versions = info.versions ?? []
        const save = next => {
          shelf.put({ ...info, versions: next, versionStamp: key() }, id)
          done(next)
        }
        try {
          if (operation === 'save') {
            if (typeof value !== 'string' || value.length > 64)
              throw Error('Use up to 64 characters for the name.')
            if (versions.length >= 12)
              throw Error('Remove a saved version before keeping another one.')
            if (versions.some(v => v.revision === info.revision))
              throw Error('This version is already saved.')
            const version = {
              key: key(),
              name: value.trim() || 'Version ' + info.revision,
              time: Date.now(),
              revision: info.revision,
              count: info.count,
              draft: info.draft,
            }
            const data = projects.get(id)
            const draft = pending.get(id)
            // Requests finish in the transaction's queuing order.
            draft.onsuccess = () => {
              try {
                if (!data.result || current !== slot || slot.busy)
                  throw Error('Project changed before the version was saved.')
                projects.add({ data: data.result, draft: draft.result }, [
                  'version',
                  id,
                  version.key,
                ])
                save([version, ...versions])
              } catch (error) {
                stop(error)
              }
            }
            return
          }
          const version = versions.find(v => v.key === value)
          if (!version) throw Error('This version is no longer available.')
          const path = ['version', id, version.key]
          if (operation === 'remove') {
            projects.delete(path)
            save(versions.filter(v => v.key !== value))
            return
          }
          const load = projects.get(path)
          load.onsuccess = () => {
            try {
              const entry = load.result
              if (!entry?.data) throw Error('This version could not be opened.')
              if (current !== slot || slot.busy)
                throw Error('Project changed while opening the version.')
              const copy = key()
              const meta = {
                kind,
                id: copy,
                revision: 1,
                time: Date.now(),
                count: version.count,
                name: (entry.data.level ?? entry.data).name,
                draft: typeof entry.draft === 'string',
              }
              shelf.add(meta, copy)
              projects.add(entry.data, copy)
              if (meta.draft) pending.add(entry.draft, copy)
              done({ info: meta, data: entry.data, draft: entry.draft })
            } catch (error) {
              stop(error)
            }
          }
        } catch (error) {
          stop(error)
        }
      }
    })
  }
  return {
    saveVersion: (name = '') => changeVersion('save', name),
    openVersion: id => changeVersion('open', id),
    removeVersion: id => changeVersion('remove', id),
    get available() {
      return !!db
    },
    get id() {
      return current.id
    },
    get generation() {
      return generation
    },
    get saving() {
      return current.busy
    },
    get unsaved() {
      return current.hasChange || current.busy
    },
    activate(info) {
      if (info && (!ident.test(info.id) || info.kind !== kind))
        throw Error('This file needs a different editor.')
      current = create(info)
      generation++
    },
    save(project, draft = null) {
      generation++
      current.hasChange = true
      current.update = { project, draft }
      if (!current.busy) commit(current)
    },
    flush,
    list,
    async open(id) {
      if (!id) {
        id = (await list())[0]?.id
        if (!id) return null
      }
      const record = await load(db, id)
      if (record.info.kind !== kind) throw Error('Select this project in the other editor.')
      return record
    },
    async remove(info) {
      if (info.id === current.id) throw Error('A project is still open.')
      return access(db, 'readwrite', ({ shelf, pending, projects }, done, stop) => {
        const req = shelf.get(info.id)
        req.onsuccess = () => {
          if (
            req.result?.kind !== kind ||
            req.result.revision !== info.revision ||
            req.result.versionStamp !== info.versionStamp
          )
            return stop(Error('The project changed. Open the list again.'))
          shelf.delete(info.id)
          projects.delete(info.id)
          for (const version of req.result.versions ?? [])
            projects.delete(['version', info.id, version.key])
          pending.delete(info.id)
          done(true)
        }
      })
    },
  }
}

export function projectLink(id) {
  if (!ident.test(id)) return
  try {
    history.replaceState(null, '', '#draft/' + id)
  } catch {}
}

export function projectMenu(container, { shelf, tr, open, clone, issue, name }) {
  const element = (tag, label) => {
    const el = document.createElement(tag)
    if (label) el.textContent = label
    return el
  }
  const action = (title, fn) => {
    const b = element('button', title)
    b.type = 'button'
    b.addEventListener('click', async () => {
      if (b.dataset.busy) return
      b.dataset.busy = '1'
      try {
        await fn(b)
      } catch (e) {
        issue(e)
      } finally {
        delete b.dataset.busy
      }
    })
    return b
  }
  if (!shelf.available) {
    container.append(
      element('p', 'Local storage is unavailable. Download your file before closing this tab.'),
    )
    return
  }
  const list = element('div')
  list.className = 'local-projects'
  list.id = 'localProjects'
  const title = element('h3', 'On this device')
  const copy = action('Save a copy', async () => clone(name))
  copy.id = 'duplicateProject'
  copy.className = 'bordered'
  const head = element('div')
  head.className = 'row'
  head.append(title, copy)
  container.append(head, list)
  const history = element('details')
  history.id = 'versionHistory'
  const summary = element('summary')
  const entries = element('div')
  history.append(summary, entries)
  history.hidden = true
  container.append(history)
  function versionPanel(info) {
    const versions = info?.versions ?? []
    history.hidden = !info
    if (!info) return
    summary.textContent = 'Saved versions · ' + versions.length
    const label = element('input')
    label.maxLength = 64
    label.placeholder = 'Version name (optional)'
    label.setAttribute('aria-label', 'Version name')
    label.id = 'versionName'
    const save = action('Save version', async button => {
      const generation = shelf.generation
      const updated = await shelf.saveVersion(label.value)
      if (button.isConnected && shelf.generation === generation) {
        versionPanel({ ...info, versions: updated })
        summary.focus()
      }
    })
    save.id = 'saveVersion'
    save.disabled = versions.length >= 12 || versions.some(v => v.revision === info.revision)
    const edit = element('div')
    edit.className = 'version-edit'
    edit.append(label, save)
    const hint =
      versions.length === 12
        ? 'All 12 slots are full. Remove a version to free a slot.'
        : save.disabled
          ? 'This revision is saved. Edit the project to save another version.'
          : 'Keep up to 12 versions of this project in this browser. Each opens as a new copy.'
    entries.replaceChildren(element('p', hint), edit)
    for (const v of versions) {
      const row = element('div')
      row.className = 'version-row'
      const title = element('strong', v.name)
      const time = new Date(v.time).toLocaleString('en', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
      const details = element(
        'small',
        time + ' · revision ' + v.revision + (v.draft ? ' · code draft' : ''),
      )
      const restore = action('Open as copy', async button => {
        const generation = shelf.generation
        const record = await shelf.openVersion(v.key)
        if (button.isConnected && button.closest('dialog[open]') && generation === shelf.generation)
          await open(record)
      })
      restore.dataset.version = v.key
      restore.setAttribute('aria-label', 'Open ' + v.name + ' as a copy')
      const remove = action('Remove', async button => {
        if (!button.dataset.confirm) {
          button.dataset.confirm = 'yes'
          button.classList.add('danger')
          button.textContent = 'Remove version?'
          button.onblur = () => {
            delete button.dataset.confirm
            button.classList.remove('danger')
            button.textContent = 'Remove'
          }
          return
        }
        const generation = shelf.generation
        const updated = await shelf.removeVersion(v.key)
        if (button.isConnected && generation === shelf.generation) {
          versionPanel({ ...info, versions: updated })
          summary.focus()
        }
      })
      remove.dataset.removeVersion = v.key
      remove.setAttribute('aria-label', 'Remove version ' + v.name)
      const actions = element('div')
      actions.className = 'version-actions'
      actions.append(restore, remove)
      row.append(title, details, actions)
      entries.append(row)
    }
  }
  async function paint() {
    await shelf.flush()
    const items = await shelf.list()
    if (!list.isConnected) return
    list.replaceChildren()
    versionPanel(items.find(row => row.id === shelf.id))
    if (!items.length)
      list.append(
        element('p', 'The first edit starts a local draft. Templates open as separate projects.'),
      )
    for (const item of items) {
      const row = element('div')
      row.className = 'project-record'
      const current = shelf.id === item.id
      const select = action('', async button => {
        const generation = shelf.generation
        const data = await shelf.open(item.id)
        if (
          !button.isConnected ||
          !button.closest('dialog[open]') ||
          generation !== shelf.generation
        )
          return
        await open(data)
      })
      select.className = 'project-open'
      select.dataset.local = item.id
      if (current) select.disabled = true
      const time = new Date(item.time).toLocaleString('en', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
      select.append(
        element('strong', tr(item.name)),
        element(
          'small',
          time +
            ' · ' +
            item.id.slice(0, 6) +
            ' · ' +
            item.count +
            ' objects' +
            (item.draft ? ' · code draft' : '') +
            (current ? ' · open' : ''),
        ),
      )
      row.append(select)
      if (!current) {
        const remove = action('Remove', async b => {
          if (!b.dataset.again) {
            b.dataset.again = 'yes'
            b.textContent = item.versions?.length ? 'Delete with versions?' : 'Delete locally?'
            b.classList.add('danger')
            b.onblur = () => {
              b.dataset.again = ''
              b.classList.remove('danger')
              b.textContent = 'Remove'
            }
            return
          }
          await shelf.remove(item)
          await paint()
        })
        remove.setAttribute('aria-label', 'Remove local copy of ' + item.name)
        row.append(remove)
      }
      list.append(row)
    }
  }
  paint().catch(issue)
}

// A working copy can include unfinished source. Keep that text outside
// the executable project. Only the editor offers to apply the draft.
export function workingCopy(data, draft) {
  const limit = data?.format === 'veyra.game.1' ? 196608 : 32768
  if (
    !['veyra.game.1', 'veyra.scene.1', 'veyra.scene-project.1'].includes(data?.format) ||
    typeof draft !== 'string' ||
    draft.length > limit
  )
    throw Error('Invalid Studio working copy.')
  return { format: 'veyra.workspace.1', data, draft }
}
export function unpackCopy(input) {
  if (input?.format !== 'veyra.workspace.1') return { data: input, draft: null }
  return workingCopy(input.data, input.draft)
}
