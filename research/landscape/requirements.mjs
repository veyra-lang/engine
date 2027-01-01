// Sorting reflects the user's brief. Unknown cells are kept separate from
// documented exclusions and this table never assigns a global engine score.
const presets = [
  ['Игра в браузере', 'web webgl webgpu offline touch pad locale'],
  ['Большая 3D-сцена', 'd3 pbr shadow instance lod occlusion stream terrain gpu'],
  ['Мобильная 2D-игра', 'android ios d2 atlas flip touch layout locale'],
  ['Сетевая игра', 'multi server auth rollback match replay'],
  ['Редактор без кода', 'visual edit inspector undo uiEdit prefab version'],
  ['Нативный ПК', 'win mac linux native pad steam'],
  ['Кинематограф', 'pbr gi dof blur retarget ik animEdit film'],
]
export function coverage(items, metrics, requirements) {
  const requested = metrics.filter(m => requirements.has(m.id))
  return items
    .map((item, i) => {
      const score = { i, name: item.name, yes: [], partial: [], unknown: [], no: [] }
      for (const m of requested) {
        const state = item.cells[m.id]?.state ?? '?'
        score[{ '+': 'yes', '*': 'yes', '~': 'partial', '?': 'unknown', '-': 'no' }[state]].push(m)
      }
      return score
    })
    .sort(
      (a, b) =>
        b.yes.length - a.yes.length ||
        b.partial.length - a.partial.length ||
        a.name.localeCompare(b.name, 'ru'),
    )
}
export function buildSelection(items, metrics, labels, set) {
  const encode = s => '"' + s.replaceAll('"', '""') + '"'
  const selected = metrics.filter(m => set.has(m.id))
  const rows = [
    ['Проект', 'Есть', 'С условиями', 'Нет', 'Нет данных', ...selected.map(m => m.title)],
  ]
  for (const s of coverage(items, metrics, set))
    rows.push([
      s.name,
      s.yes.length,
      s.partial.length,
      s.no.length,
      s.unknown.length,
      ...selected.map(m => labels[items[s.i].cells[m.id]?.state ?? '?']),
    ])
  return '\ufeff' + rows.map(r => r.map(v => encode(String(v))).join(',')).join('\r\n') + '\r\n'
}
export function shortlist({ items, metrics, labels, by, esc, show, dialog, cell, sig, filter }) {
  const chosen = new Set()
  let expanded = false,
    initial = true
  const groups = ['yes', 'partial', 'no', 'unknown']
  const names = ['Есть', 'С условиями', 'Нет', 'Нет данных']
  function selectBrief(keys) {
    chosen.clear()
    for (const id of keys) if (metrics.some(m => m.id === id)) chosen.add(id)
    render()
  }
  function edit() {
    show(
      '<div class="over">Подбор по требованиям</div><h2 id="heading">Что нужно для игры</h2>' +
        '<label>Найти возможность<input type="search" id="findNeed" placeholder="Например, освещение"></label>' +
        '<div class="needList">' +
        metrics
          .map(
            m =>
              '<label><input type="checkbox" value="' +
              m.id +
              '" ' +
              (chosen.has(m.id) ? 'checked' : '') +
              '><span>' +
              esc(m.title) +
              '<small>' +
              esc(m.section) +
              '</small></span></label>',
          )
          .join('') +
        '</div>' +
        '<div class="links"><button id="applyNeed" class="primary">Применить</button><button id="pickFound">Добавить найденные</button><button id="clearNeed">Снять все</button></div>',
    )
    const list = [...dialog.querySelectorAll('.needList input')]
    const count = () => {
      const n = list.filter(b => b.checked).length
      by('applyNeed').textContent = 'Применить · ' + n
      by('applyNeed').disabled = !n
    }
    by('findNeed').oninput = e => {
      const text = e.target.value.trim().toLowerCase()
      list.forEach((b, i) => {
        b.parentElement.hidden = !Object.values(metrics[i]).join(' ').toLowerCase().includes(text)
      })
    }
    by('pickFound').onclick = () => {
      list.forEach(b => {
        if (!b.parentElement.hidden) b.checked = true
      })
      count()
    }
    by('clearNeed').onclick = () => {
      list.forEach(b => (b.checked = false))
      count()
    }
    list.forEach(b => (b.onchange = count))
    by('applyNeed').onclick = () => {
      selectBrief(list.filter(b => b.checked).map(b => b.value))
      dialog.close()
    }
    count()
    by('findNeed').focus()
  }
  function explain(s) {
    show(
      '<div class="over">По выбранным требованиям</div><h2 id="heading">' +
        esc(s.name) +
        '</h2>' +
        groups
          .map((key, i) =>
            s[key].length
              ? '<h3>' +
                names[i] +
                ' · ' +
                s[key].length +
                '</h3>' +
                s[key]
                  .map(
                    m =>
                      '<div class="mini"><button data-cell="' +
                      s.i +
                      ' ' +
                      m.id +
                      '">' +
                      sig(cell(s.i, m.id).state) +
                      ' ' +
                      esc(m.title) +
                      ' →</button></div>',
                  )
                  .join('')
              : '',
          )
          .join('') +
        '<div class="links"><button class="primary" id="compareNeed">В матрицу</button></div>',
    )
    by('compareNeed').onclick = () => {
      dialog.close()
      filter([s.i])
    }
  }
  function render() {
    by('checkTotal').textContent = chosen.size
    by('briefs').innerHTML = presets
      .map(
        ([name, ids], i) =>
          '<button data-brief="' +
          i +
          '" aria-pressed="' +
          (ids.split(' ').length === chosen.size && ids.split(' ').every(k => chosen.has(k))) +
          '">' +
          esc(name) +
          '</button>',
      )
      .join('')
    by('must').innerHTML = metrics
      .filter(m => chosen.has(m.id))
      .map(
        m =>
          '<button data-omit="' +
          m.id +
          '" aria-label="Убрать ' +
          esc(m.title) +
          '" ' +
          (chosen.size === 1 ? 'disabled' : '') +
          '>' +
          esc(m.title) +
          ' ×</button>',
      )
      .join('')
    const rows = coverage(items, metrics, chosen)
    const visible = expanded ? rows : rows.slice(0, 6)
    if (!visible.some(s => s.i === 0)) visible.unshift(rows.find(s => s.i === 0))
    by('matches').innerHTML =
      '<p>Полностью подтверждено для ' +
      rows.filter(s => s.yes.length === chosen.size).length +
      ' из ' +
      items.length +
      ' проектов. Системы упорядочены по числу подтверждений, затем по числу условных возможностей. Строка Veyra всегда видна. Выберите название, чтобы разобрать условия и пробелы.</p>' +
      '<div class="table-wrap"><table><thead><tr><th>Проект</th>' +
      names.map(n => '<th>' + n + '</th>').join('') +
      '</tr></thead><tbody>' +
      visible
        .map(
          s =>
            '<tr><th><button data-why="' +
            s.i +
            '">' +
            esc(s.name) +
            ' ↗</button></th>' +
            groups.map(k => '<td class="need-' + k + '">' + s[k].length + '</td>').join('') +
            '</tr>',
        )
        .join('') +
      '</tbody></table></div>' +
      '<button id="moreNeed">' +
      (expanded ? 'Свернуть список' : 'Все проекты · ' + items.length) +
      '</button>'
    by('moreNeed').onclick = () => {
      expanded = !expanded
      render()
    }
    for (const b of by('matches').querySelectorAll('[data-why]'))
      b.onclick = () => explain(rows.find(s => s.i === +b.dataset.why))
    for (const b of by('briefs').querySelectorAll('[data-brief]'))
      b.onclick = () => selectBrief(presets[+b.dataset.brief][1].split(' '))
    for (const b of by('must').querySelectorAll('[data-omit]'))
      b.onclick = () => {
        if (chosen.size > 1) {
          chosen.delete(b.dataset.omit)
          render()
        }
      }
    by('showNeed').onclick = () =>
      filter(
        rows
          .filter(s => s.i)
          .slice(0, 5)
          .map(s => s.i),
      )
    if (!initial && by('scope').value === 'selected') filter(null)
  }
  by('checkEdit').onclick = edit
  by('csvNeed').onclick = () => {
    const url = URL.createObjectURL(
      new Blob([buildSelection(items, metrics, labels, chosen)], {
        type: 'text/csv;charset=utf-8',
      }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'veyra-selection.csv'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  selectBrief(presets[0][1].split(' '))
  initial = false
  return chosen
}
