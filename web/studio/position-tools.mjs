import {
  toolInput,
  applyPositionTool,
  extensionLimits,
  pointFields,
} from '../../packages/engine/extensions/index.mjs'
import { positionExamples } from './position-examples.mjs'

const pageSize = 16
export function positionTools({
  items,
  selection,
  dimensions,
  workerSource,
  commit,
  limit,
  board,
}) {
  const initial = items()
  const dialog = document.createElement('dialog')
  dialog.id = 'positionPanel'
  dialog.setAttribute('aria-labelledby', 'positionHeading')
  dialog.innerHTML = `
 <header>
   <div><small>Studio extensions</small><h2 id="positionHeading">Position tools</h2></div>
   <button id="positionClose" aria-label="Close tools">×</button>
 </header>
 <div class="toolBody">
   <div class="toolSource">
     <label>Tool<select id="positionExample"></select></label>
     <div class="toolParams">
       <label>Reference object<select id="positionObject"></select></label>
       <label><span id="positionArg">Amount</span><input type="number" id="positionAmount" step="any" required></label>
     </div>
     <div class="toolMeta">
       <label for="positionCode">Veyra source</label>
       <button id="positionLoad">Open .vey</button>
       <input type="file" id="positionFile" accept=".vey,text/plain" hidden>
       <button id="positionSave">Save .vey</button>
     </div>
     <textarea id="positionCode" aria-label="Position tool source" autocapitalize="off" autocomplete="off" spellcheck="false" wrap="off"></textarea>
     <details><summary>Write a tool</summary>
       <p>The editor supplies one row per object, in project order. The group number is shared by objects of the same kind or tag. Parent is the index of the parent, or −1 for a root.</p>
       <pre id="positionSchema"></pre>
       <p>Read local coordinates. Write only x, y or z. The editor ignores changes to the group and parent. Use x and y on a 2D board. Save a .vey file to keep your tool after closing. A tool runs only on Preview and gets a fresh numeric copy each time.</p>
     </details>
   </div>
   <div class="toolReview">
     <h3>Changes</h3>
     <p id="positionSummary" role="status" aria-atomic="true"></p>
     <table hidden id="positionMoves">
       <thead><tr><th>Object</th><th>Before</th><th>After</th></tr></thead>
       <tbody id="positionList"></tbody>
     </table>
     <div class="toolPages" hidden id="positionPages">
       <button id="positionPrevious">Previous</button>
       <span id="positionPage"></span>
       <button id="positionNext">Next</button>
     </div>
   </div>
 </div>
 <footer>
   <button id="positionCancel">Cancel</button>
   <button id="positionPreview">Preview</button>
   <button id="positionApply" disabled>Apply</button>
 </footer>`
  document.body.appendChild(dialog)
  const get = id => dialog.querySelector('#position' + id)
  const example = get('Example'),
    reference = get('Object'),
    amount = get('Amount'),
    editor = get('Code')
  const summary = get('Summary'),
    changes = get('Moves'),
    pages = get('Pages'),
    submit = get('Apply'),
    preview = get('Preview')
  const label = item => item.name || item.label || item.id
  const drafts = positionExamples.map(([, source]) => source)
  let prepared = null,
    worker = null,
    token = null,
    timer,
    index = 0,
    page = 0,
    ticket = 0
  get('Schema').textContent = pointFields.replace('[4096]', '[' + initial.length + ']')
  for (const [i, [name]] of positionExamples.entries()) example.add(new Option(name, i))
  for (const row of initial) reference.add(new Option(label(row) + ' · ' + row.id, row.id))
  if (initial.some(item => item.id === selection)) reference.value = selection
  function stop() {
    ticket++
    clearTimeout(timer)
    worker?.terminate()
    worker = null
    if (token) URL.revokeObjectURL(token)
    token = null
    preview.textContent = 'Preview'
    preview.removeAttribute('aria-busy')
  }
  function message(text, failed = false) {
    summary.textContent = text
    summary.classList.toggle('error', failed)
  }
  function clear() {
    stop()
    prepared = null
    submit.disabled = true
    get('List').replaceChildren()
    changes.hidden = pages.hidden = true
    message('Preview the tool to see the proposed coordinates. Apply saves one undoable edit.')
  }
  function choose() {
    clear()
    index = Number(example.value)
    get('Arg').textContent = ['Offset', 'Spacing', 'Grid size', 'Scale'][index] ?? 'Amount'
    editor.value = drafts[index]
    amount.value = String(index === 3 ? 1.25 : index === 1 ? (board ? 90 : 2) : board ? 8 : 0.5)
  }
  function showPage(n) {
    const moves = prepared.result.moves,
      total = moves.length
    const last = Math.ceil(total / pageSize) - 1
    page = Math.max(0, Math.min(n, last))
    const rows = get('List')
    rows.replaceChildren()
    for (const move of moves.slice(page * pageSize, (page + 1) * pageSize)) {
      const row = document.createElement('tr')
      const name = document.createElement('th')
      name.scope = 'row'
      const id = initial[move.index].id
      name.textContent = label(initial[move.index]) + ' · ' + move.axis.toUpperCase()
      name.title = id
      row.append(name)
      for (const value of [move.from, move.to]) {
        const cell = document.createElement('td')
        cell.textContent = String(value)
        row.append(cell)
      }
      rows.append(row)
    }
    changes.hidden = !total
    pages.hidden = total <= pageSize
    get('Page').textContent = page + 1 + ' / ' + (last + 1)
    get('Previous').disabled = page === 0
    get('Next').disabled = page >= last
  }
  function compute() {
    if (worker) {
      clear()
      message('Preview cancelled. Your scene is unchanged.')
      return
    }
    clear()
    try {
      if (!amount.reportValidity()) return
      if (items() !== initial) throw Error('The project changed. Reopen Position tools.')
      const input = toolInput(initial, reference.value, dimensions)
      const { rows, selected } = input
      if (new TextEncoder().encode(editor.value).length > extensionLimits.source)
        throw Error('Choose Veyra code up to 16 KiB.')
      token = URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }))
      const current = new Worker(token)
      worker = current
      preview.textContent = 'Stop'
      preview.setAttribute('aria-busy', 'true')
      message('Checking a copy of the scene…')
      const failed = e => {
        if (current !== worker) return
        clear()
        message(e, true)
      }
      timer = setTimeout(() => failed('Preview took too long. Simplify the tool.'), 10000)
      current.onerror = e => {
        e.preventDefault()
        failed('The preview worker could not start.')
      }
      current.onmessage = ({ data }) => {
        if (current !== worker) return
        if (data.error) {
          failed(data.error)
          return
        }
        try {
          const result = data.preview
          // Validate every row before showing any values or enabling Apply.
          applyPositionTool(items(), input, result, { limit })
          stop()
          prepared = { input, result }
          showPage(0)
          const count = new Set(result.moves.map(m => m.index)).size
          message(
            count
              ? count +
                  (count === 1 ? ' object' : ' objects') +
                  ' · ' +
                  result.moves.length +
                  (result.moves.length === 1 ? ' coordinate' : ' coordinates')
              : 'No changes. Adjust the amount or choose a different object.',
          )
          submit.disabled = !count
          if (matchMedia('(max-width: 720px)').matches)
            get('Summary').scrollIntoView({ block: 'nearest' })
        } catch (error) {
          clear()
          message(error.message, true)
        }
      }
      current.postMessage({
        op: 'position',
        source: editor.value,
        amount: amount.valueAsNumber,
        input: { rows, selected, dimensions },
      })
    } catch (error) {
      clear()
      message(error.message, true)
    }
  }
  function close() {
    stop()
    dialog.close()
  }
  dialog.addEventListener(
    'close',
    () => {
      stop()
      dialog.remove()
    },
    { once: true },
  )
  get('Close').onclick = get('Cancel').onclick = close
  example.onchange = choose
  amount.oninput = reference.onchange = clear
  editor.oninput = () => {
    drafts[index] = editor.value
    clear()
  }
  preview.onclick = compute
  get('Previous').onclick = () => showPage(page - 1)
  get('Next').onclick = () => showPage(page + 1)
  submit.onclick = () => {
    if (!prepared) return
    try {
      if (items() !== initial) throw Error('The project changed. Reopen Position tools.')
      const { input, result } = prepared
      if (!commit(rows => applyPositionTool(rows, input, result, { limit })))
        throw Error('The project did not accept these coordinates. Review the scene limits.')
      close()
    } catch (error) {
      clear()
      message(error.message, true)
    }
  }
  get('Load').onclick = () => get('File').click()
  get('File').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    clear()
    const serial = ticket
    try {
      if (file.size > extensionLimits.source) throw Error('Choose a file up to 16 KiB.')
      const source = await file.text()
      if (!dialog.open || ticket !== serial) return
      const i = drafts.length
      if (i >= 16) throw Error('Close Position tools before opening another file.')
      drafts.push(source)
      example.add(new Option(file.name, i))
      example.value = String(i)
      choose()
      message('Source opened. Review it, then preview changes.')
    } catch (error) {
      if (ticket === serial) message(error.message, true)
    }
  }
  get('Save').onclick = () => {
    const blob = new Blob([editor.value], { type: 'text/plain' })
    const a = document.createElement('a'),
      url = URL.createObjectURL(blob)
    a.download = 'arrange.vey'
    a.href = url
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  choose()
  dialog.showModal()
}
